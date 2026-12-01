"""Business logic: load/unload operations, history and dashboard data."""
import re
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from django.db import IntegrityError, transaction
from django.db.models import Count, Sum
from django.utils import timezone

from accounts.models import User

from .exceptions import (DuplicatePallet, LocationEmpty, LocationOccupied,
                         ShuttleUnavailable, ValidationFailed)
from .grid import WarehouseGrid
from .models import OccupancySnapshot, OperationLog, Pallet, Shuttle

CODE_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._\-]{2,}$")
MAX_QUANTITY = 100_000
HISTORY_DAYS = 7


@dataclass(frozen=True)
class LoadRequest:
    """Validated input for a load operation."""

    pallet_number: str
    barcode: str
    product_name: str
    quantity: int
    location: str


class OccupancyHistory:
    """Daily occupancy: end-of-day value, with today computed live."""

    @staticmethod
    def occupied_now() -> int:
        return Pallet.objects.filter(status=Pallet.Status.IN_STOCK).count()

    @classmethod
    def record_today(cls) -> None:
        """Store the current count as today's (latest) value."""
        OccupancySnapshot.objects.update_or_create(
            date=timezone.now().date(),
            defaults={"occupied": cls.occupied_now(),
                      "capacity": WarehouseGrid.capacity()},
        )

    @classmethod
    def last_days(cls, days: int = HISTORY_DAYS) -> List[Dict[str, Any]]:
        """Return ``days`` entries ending today.

        Missing days carry forward the previous end-of-day value (stock
        does not change without an operation, which would write a snapshot).
        """
        today = timezone.now().date()
        start = today - timedelta(days=days - 1)
        stored = {s.date: s for s in
                  OccupancySnapshot.objects.filter(date__gte=start,
                                                   date__lte=today)}
        previous = (OccupancySnapshot.objects.filter(date__lt=start)
                    .order_by("-date").first())
        carry: Optional[int] = previous.occupied if previous else None
        capacity = WarehouseGrid.capacity()
        result: List[Dict[str, Any]] = []
        for offset in range(days):
            day: date = start + timedelta(days=offset)
            if day == today:
                occupied = cls.occupied_now()
            elif day in stored:
                occupied = stored[day].occupied
            else:
                occupied = carry if carry is not None else 0
            carry = occupied
            result.append({"date": day.isoformat(), "occupied": occupied,
                           "free": capacity - occupied,
                           "capacity": capacity})
        return result


class ShuttleService:
    @staticmethod
    def ensure_available() -> Shuttle:
        shuttle = Shuttle.objects.first()
        if shuttle is not None and shuttle.status == Shuttle.Status.OFFLINE:
            raise ShuttleUnavailable(
                f"Shuttle {shuttle.identifier} is offline; try again later."
            )
        return shuttle


class WarehouseService:
    """Load and unload pallets. Each call is one atomic transaction."""

    @staticmethod
    def parse_load(data: Dict[str, Any]) -> LoadRequest:
        errors: Dict[str, str] = {}

        def text(key: str, label: str, max_len: int) -> str:
            value = data.get(key)
            value = value.strip() if isinstance(value, str) else ""
            if not value:
                errors[key] = f"{label} is required."
            elif len(value) > max_len:
                errors[key] = f"{label} must be at most {max_len} characters."
            return value

        number = text("pallet_number", "Pallet number", 32)
        barcode = text("barcode", "Barcode", 64)
        product = text("product_name", "Product name", 120)
        for key, label, value in (("pallet_number", "Pallet number", number),
                                  ("barcode", "Barcode", barcode)):
            if value and key not in errors and not CODE_PATTERN.match(value):
                errors[key] = (f"{label} needs 3+ letters, digits, '.', '_' "
                               "or '-' and no spaces.")
        raw_qty = data.get("quantity")
        quantity = 0
        if isinstance(raw_qty, bool) or raw_qty in (None, ""):
            errors["quantity"] = "Quantity is required."
        else:
            try:
                if isinstance(raw_qty, float) and not raw_qty.is_integer():
                    raise ValueError
                quantity = int(raw_qty)
            except (TypeError, ValueError):
                errors["quantity"] = "Quantity must be a whole number."
            else:
                if not 1 <= quantity <= MAX_QUANTITY:
                    errors["quantity"] = (
                        f"Quantity must be between 1 and {MAX_QUANTITY}.")
        location = WarehouseGrid.normalize(data.get("location"))
        if not location:
            errors["location"] = "Destination location is required."
        elif location == WarehouseGrid.TRANSFER_POINT:
            errors["location"] = ("A1 is the transfer point and cannot "
                                  "store pallets.")
        elif not WarehouseGrid.is_storage(location):
            errors["location"] = "Location must be between B1 and E5 (grid A-E, 1-5)."
        if errors:
            raise ValidationFailed("Please correct the highlighted fields.",
                                   errors=errors)
        return LoadRequest(number, barcode, product, quantity, location)

    @classmethod
    def load(cls, user: User, data: Dict[str, Any]) -> Pallet:
        request = cls.parse_load(data)
        ShuttleService.ensure_available()
        try:
            with transaction.atomic():
                in_stock = Pallet.objects.filter(status=Pallet.Status.IN_STOCK)
                if in_stock.filter(location=request.location).exists():
                    raise LocationOccupied(
                        f"{request.location} is already occupied.", "location")
                if in_stock.filter(pallet_number=request.pallet_number).exists():
                    raise DuplicatePallet(
                        "A pallet with this number is already in the "
                        "warehouse.", "pallet_number")
                if in_stock.filter(barcode=request.barcode).exists():
                    raise DuplicatePallet(
                        "A pallet with this barcode is already in the "
                        "warehouse.", "barcode")
                pallet = Pallet.objects.create(
                    pallet_number=request.pallet_number,
                    barcode=request.barcode,
                    product_name=request.product_name,
                    quantity=request.quantity,
                    location=request.location,
                    loaded_at=timezone.now(),
                    loaded_by=user,
                )
                OperationLog.objects.create(
                    action=OperationLog.Action.LOAD, pallet=pallet,
                    location=request.location, performed_by=user)
                OccupancyHistory.record_today()
        except IntegrityError:
            # A concurrent request won the race; the DB constraints decide.
            raise LocationOccupied(
                f"{request.location} was just taken by another operation.",
                "location")
        return pallet

    @classmethod
    def unload(cls, user: User, raw_location: str) -> Pallet:
        location = WarehouseGrid.normalize(raw_location)
        if location == WarehouseGrid.TRANSFER_POINT:
            raise ValidationFailed(
                "A1 is the transfer point; there is nothing to unload.")
        if not WarehouseGrid.is_storage(location):
            raise ValidationFailed("Unknown storage location.")
        ShuttleService.ensure_available()
        with transaction.atomic():
            pallet = (Pallet.objects.select_for_update()
                      .filter(status=Pallet.Status.IN_STOCK,
                              location=location).first())
            if pallet is None:
                raise LocationEmpty(f"{location} is already empty.")
            pallet.status = Pallet.Status.UNLOADED
            pallet.unloaded_at = timezone.now()
            pallet.unloaded_by = user
            pallet.location = None
            pallet.save()
            OperationLog.objects.create(
                action=OperationLog.Action.UNLOAD, pallet=pallet,
                location=location, performed_by=user)
            OccupancyHistory.record_today()
        return pallet


class DashboardService:
    """Aggregates for the auditor dashboard."""

    @staticmethod
    def build() -> Dict[str, Any]:
        stock = Pallet.objects.filter(status=Pallet.Status.IN_STOCK)
        occupied = stock.count()
        capacity = WarehouseGrid.capacity()
        by_product = (stock.values("product_name")
                      .annotate(pallets=Count("id"),
                                units=Sum("quantity"))
                      .order_by("-units"))
        totals = stock.aggregate(units=Sum("quantity"))
        return {
            "capacity": capacity,
            "occupied": occupied,
            "free": capacity - occupied,
            "utilisation_percent": round(100 * occupied / capacity, 1),
            "total_units": totals["units"] or 0,
            "history": OccupancyHistory.last_days(),
            "by_product": list(by_product),
            "generated_at": timezone.now().isoformat(),
        }
