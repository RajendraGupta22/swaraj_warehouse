"""Seed demo users, shuttle, pallets and occupancy history (idempotent)."""
from datetime import timedelta
from typing import Any, List, Tuple

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from warehouse.grid import WarehouseGrid
from warehouse.models import OccupancySnapshot, Pallet, Shuttle

# (pallet number, barcode, product, quantity, location)
DEMO_PALLETS: List[Tuple[str, str, str, int, str]] = [
    ("PAL-1001", "BC-480001", "Copper Wire 2mm", 120, "B1"),
    ("PAL-1002", "BC-480002", "Copper Wire 2mm", 80, "C1"),
    ("PAL-1003", "BC-480003", "Steel Bolts M8", 2000, "D2"),
    ("PAL-1004", "BC-480004", "Steel Bolts M8", 1500, "E2"),
    ("PAL-1005", "BC-480005", "Packaging Film", 60, "B3"),
    ("PAL-1006", "BC-480006", "LED Panels 60cm", 40, "C3"),
    ("PAL-1007", "BC-480007", "LED Panels 60cm", 40, "D4"),
    ("PAL-1008", "BC-480008", "Pump Housings", 25, "B5"),
    ("PAL-1009", "BC-480009", "Pump Housings", 30, "E5"),
]

# End-of-day occupied counts for the six days before today (oldest first).
# The last value equals the seeded stock (9) so history joins up with today.
HISTORY_OCCUPIED: List[int] = [4, 7, 10, 8, 12, 9]


class Command(BaseCommand):
    help = "Idempotent demo data; never deletes existing data."

    def handle(self, *args: Any, **options: Any) -> None:
        call_command("seed_users")
        with transaction.atomic():
            shuttle, created = Shuttle.objects.get_or_create(
                identifier="SHUTTLE-01",
                defaults={"status": Shuttle.Status.IDLE,
                          "battery_percent": 87},
            )
            if created and not Pallet.objects.exists():
                now = timezone.now()
                for index, (number, barcode, product, qty, loc) in enumerate(
                        DEMO_PALLETS):
                    Pallet.objects.create(
                        pallet_number=number, barcode=barcode,
                        product_name=product, quantity=qty, location=loc,
                        loaded_at=now - timedelta(hours=2 + index * 5),
                    )
            today = timezone.now().date()
            for offset, occupied in enumerate(reversed(HISTORY_OCCUPIED), 1):
                OccupancySnapshot.objects.get_or_create(
                    date=today - timedelta(days=offset),
                    defaults={"occupied": occupied,
                              "capacity": WarehouseGrid.capacity()},
                )
            OccupancySnapshot.objects.get_or_create(
                date=today,
                defaults={"occupied": Pallet.objects.filter(
                    status=Pallet.Status.IN_STOCK).count(),
                    "capacity": WarehouseGrid.capacity()},
            )
        self.stdout.write(self.style.SUCCESS("Demo data ready."))
