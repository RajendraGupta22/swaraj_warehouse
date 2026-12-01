"""Create or update the demo accounts from EVAL_* environment variables."""
import os
from typing import Any, Dict, List, Tuple

from django.core.management.base import BaseCommand

from accounts.factories import UserFactory
from accounts.models import Role

# (role, default username, env prefix)
DEMO_USERS: List[Tuple[str, str, str]] = [
    (Role.ADMIN, "demo_admin", "EVAL_ADMIN"),
    (Role.AUDITOR, "demo_auditor", "EVAL_AUDITOR"),
    (Role.TECHNICIAN, "demo_technician", "EVAL_TECHNICIAN"),
]


class Command(BaseCommand):
    help = "Idempotently create demo users (credentials come from env vars)."

    def handle(self, *args: Any, **options: Dict[str, Any]) -> None:
        for role, default_name, prefix in DEMO_USERS:
            username = os.environ.get(f"{prefix}_USERNAME", default_name)
            password = os.environ.get(f"{prefix}_PASSWORD", "")
            if not password:
                self.stderr.write(
                    f"Skipping {username}: {prefix}_PASSWORD is not set."
                )
                continue
            UserFactory.upsert(username, password, role.value)
            self.stdout.write(f"Demo {role.value} ready: {username}")
