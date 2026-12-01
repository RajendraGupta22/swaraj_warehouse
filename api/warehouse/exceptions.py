"""Domain errors and the API error envelope."""
from typing import Any, Dict, Optional

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler


class DomainError(Exception):
    """Business-rule violation mapped to an HTTP status and a stable code."""

    status_code: int = status.HTTP_400_BAD_REQUEST
    code: str = "invalid_request"

    def __init__(self, message: str, field: Optional[str] = None,
                 errors: Optional[Dict[str, str]] = None) -> None:
        super().__init__(message)
        self.message = message
        if errors is None and field:
            errors = {field: message}
        self.errors = errors or {}


class ValidationFailed(DomainError):
    code = "validation_error"


class LocationOccupied(DomainError):
    status_code = status.HTTP_409_CONFLICT
    code = "location_occupied"


class LocationEmpty(DomainError):
    status_code = status.HTTP_409_CONFLICT
    code = "location_empty"


class DuplicatePallet(DomainError):
    status_code = status.HTTP_409_CONFLICT
    code = "duplicate_pallet"


class ShuttleUnavailable(DomainError):
    status_code = status.HTTP_409_CONFLICT
    code = "shuttle_unavailable"


def api_exception_handler(exc: Exception, context: Any) -> Optional[Response]:
    """Return ``{"detail", "code", "errors"?}`` for every error."""
    if isinstance(exc, DomainError):
        body: dict = {"detail": exc.message, "code": exc.code}
        if exc.errors:
            body["errors"] = {k: [v] for k, v in exc.errors.items()}
        return Response(body, status=exc.status_code)
    response = exception_handler(exc, context)
    if response is not None and isinstance(response.data, dict):
        response.data.setdefault("code", "error")
        if "detail" not in response.data:
            response.data = {
                "detail": "Please correct the highlighted fields.",
                "code": "validation_error",
                "errors": dict(response.data),
            }
    return response
