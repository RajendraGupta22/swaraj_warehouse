"""Write today's occupancy snapshot (schedule daily at end of day)."""
from typing import Any

from django.core.management.base import BaseCommand

from warehouse.services import OccupancyHistory


class Command(BaseCommand):
    help = "Record the current occupied count as today's snapshot."

    def handle(self, *args: Any, **options: Any) -> None:
        OccupancyHistory.record_today()
        self.stdout.write("Snapshot recorded.")
