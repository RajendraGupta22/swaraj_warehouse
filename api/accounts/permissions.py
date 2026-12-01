"""Role based DRF permissions, built by a small factory."""
from typing import Any, Iterable, Type

from rest_framework.permissions import BasePermission
from rest_framework.request import Request

from .models import Role


class PermissionFactory:
    """Creates permission classes that allow a fixed set of roles."""

    @staticmethod
    def for_roles(name: str, roles: Iterable[str]) -> Type[BasePermission]:
        allowed = frozenset(roles)

        def has_permission(self: Any, request: Request, view: Any) -> bool:
            user = request.user
            return bool(
                user
                and user.is_authenticated
                and user.is_active
                and user.role in allowed
            )

        return type(
            name, (BasePermission,), {"has_permission": has_permission,
                                      "allowed_roles": allowed}
        )


IsAdminRole = PermissionFactory.for_roles("IsAdminRole", [Role.ADMIN])
CanOperateStock = PermissionFactory.for_roles(
    "CanOperateStock", [Role.ADMIN, Role.TECHNICIAN]
)
CanViewDashboard = PermissionFactory.for_roles(
    "CanViewDashboard", [Role.ADMIN, Role.AUDITOR]
)
