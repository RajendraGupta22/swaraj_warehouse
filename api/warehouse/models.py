"""Persistent warehouse state."""
from django.conf import settings
from django.db import models
from django.db.models import Q


class Shuttle(models.Model):
    """The single shuttle; values are read-only in this application."""

    class Status(models.TextChoices):
        IDLE = "idle", "Idle"
        MOVING = "moving", "Moving"
        CHARGING = "charging", "Charging"
        OFFLINE = "offline", "Offline"

    identifier = models.CharField(max_length=32, unique=True)
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.IDLE
    )
    battery_percent = models.PositiveSmallIntegerField(default=100)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return self.identifier


class Pallet(models.Model):
    """A pallet; kept after unloading so history stays auditable."""

    class Status(models.TextChoices):
        IN_STOCK = "in_stock", "In stock"
        UNLOADED = "unloaded", "Unloaded"

    pallet_number = models.CharField(max_length=32)
    barcode = models.CharField(max_length=64)
    product_name = models.CharField(max_length=120)
    quantity = models.PositiveIntegerField()
    location = models.CharField(max_length=3, null=True, blank=True)
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.IN_STOCK
    )
    loaded_at = models.DateTimeField()
    loaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL,
        related_name="+",
    )
    unloaded_at = models.DateTimeField(null=True, blank=True)
    unloaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )

    class Meta:
        constraints = [
            # DB-level guarantees keep concurrent requests safe.
            models.UniqueConstraint(
                fields=["location"], name="uniq_location_in_stock",
                condition=Q(status="in_stock"),
            ),
            models.UniqueConstraint(
                fields=["pallet_number"], name="uniq_pallet_number_in_stock",
                condition=Q(status="in_stock"),
            ),
            models.UniqueConstraint(
                fields=["barcode"], name="uniq_barcode_in_stock",
                condition=Q(status="in_stock"),
            ),
            models.CheckConstraint(
                check=Q(quantity__gte=1), name="pallet_quantity_positive"
            ),
        ]
        ordering = ["location"]

    def __str__(self) -> str:
        return f"{self.pallet_number}@{self.location}"


class OperationLog(models.Model):
    """Append-only record of load/unload operations."""

    class Action(models.TextChoices):
        LOAD = "load", "Load"
        UNLOAD = "unload", "Unload"

    action = models.CharField(max_length=10, choices=Action.choices)
    pallet = models.ForeignKey(
        Pallet, on_delete=models.CASCADE, related_name="operations"
    )
    location = models.CharField(max_length=3)
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class OccupancySnapshot(models.Model):
    """End-of-day (UTC) occupied count; today's row is updated live."""

    date = models.DateField(unique=True)
    occupied = models.PositiveSmallIntegerField()
    capacity = models.PositiveSmallIntegerField(default=24)

    class Meta:
        ordering = ["date"]

    @property
    def free(self) -> int:
        return self.capacity - self.occupied
