"""User model with a single role per account."""
from typing import Any

from django.contrib.auth.models import AbstractUser
from django.db import models


class Role(models.TextChoices):
    """Roles supported by the system."""

    ADMIN = "admin", "Admin"
    AUDITOR = "auditor", "Auditor"
    TECHNICIAN = "technician", "Technician"


class User(AbstractUser):
    """Custom user; ``role`` drives every backend permission check."""

    role = models.CharField(
        max_length=20, choices=Role.choices, default=Role.TECHNICIAN
    )

    def save(self, *args: Any, **kwargs: Any) -> None:
        # Keep Django's staff flag aligned with the role for admin users.
        self.is_staff = self.role == Role.ADMIN
        super().save(*args, **kwargs)

    @property
    def is_admin_role(self) -> bool:
        return self.role == Role.ADMIN
