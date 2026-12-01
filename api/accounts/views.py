"""Auth endpoints and admin-only user management."""
from typing import Any

from django.contrib.auth import authenticate
from django.db import transaction
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Role, User
from .permissions import IsAdminRole
from .serializers import (LoginSerializer, UserCreateSerializer,
                          UserSerializer, UserUpdateSerializer)


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            username=serializer.validated_data["username"],
            password=serializer.validated_data["password"],
        )
        if user is None or not user.is_active:
            return Response(
                {"detail": "Invalid username or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        token, _ = Token.objects.get_or_create(user=user)
        return Response({"token": token.key, "user": UserSerializer(user).data})


class LogoutView(APIView):
    def post(self, request: Request) -> Response:
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    def get(self, request: Request) -> Response:
        return Response(UserSerializer(request.user).data)


class UserListCreateView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request: Request) -> Response:
        users = User.objects.order_by("username")
        return Response(UserSerializer(users, many=True).data)

    def post(self, request: Request) -> Response:
        serializer = UserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class UserDetailView(APIView):
    """PATCH changes role/password/active flag; DELETE revokes access."""

    permission_classes = [IsAdminRole]

    @staticmethod
    def _guard_target(target: User, request: Request) -> None:
        if target.pk == request.user.pk:
            raise PermissionDenied("You cannot change your own account here.")
        if target.role == Role.ADMIN:
            raise PermissionDenied("Admin accounts cannot be modified here.")

    def patch(self, request: Request, pk: int, **kwargs: Any) -> Response:
        target = User.objects.filter(pk=pk).first()
        if target is None:
            return Response({"detail": "User not found."},
                            status=status.HTTP_404_NOT_FOUND)
        self._guard_target(target, request)
        serializer = UserUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            if "role" in data:
                target.role = data["role"]
            if "is_active" in data:
                target.is_active = data["is_active"]
            if "password" in data:
                target.set_password(data["password"])
            target.save()
            if not target.is_active or "password" in data:
                Token.objects.filter(user=target).delete()
        return Response(UserSerializer(target).data)

    def delete(self, request: Request, pk: int, **kwargs: Any) -> Response:
        """Soft-remove: deactivate and revoke tokens (keeps audit history)."""
        target = User.objects.filter(pk=pk).first()
        if target is None:
            return Response({"detail": "User not found."},
                            status=status.HTTP_404_NOT_FOUND)
        self._guard_target(target, request)
        with transaction.atomic():
            target.is_active = False
            target.save()
            Token.objects.filter(user=target).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
