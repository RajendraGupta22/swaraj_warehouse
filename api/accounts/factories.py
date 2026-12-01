"""Factory for creating accounts so every path applies the same rules."""
from typing import Optional

from .models import Role, User


class UserFactory:
    """Creates or updates users with a given role."""

    @staticmethod
    def create(username: str, password: str, role: str,
               email: str = "") -> User:
        user = User(username=username, role=role, email=email)
        user.set_password(password)
        user.save()
        return user

    @staticmethod
    def upsert(username: str, password: str, role: str) -> User:
        """Create or refresh a user (used for idempotent demo seeding)."""
        user: Optional[User] = User.objects.filter(username=username).first()
        if user is None:
            return UserFactory.create(username, password, role)
        user.role = Role(role).value
        user.is_active = True
        user.set_password(password)
        user.save()
        return user
