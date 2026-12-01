"""Serializers for authentication and user administration."""
from typing import Any, Dict

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import Role, User

ASSIGNABLE_ROLES = [Role.AUDITOR.value, Role.TECHNICIAN.value]


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "role", "is_active", "date_joined"]
        read_only_fields = fields


class UserCreateSerializer(serializers.ModelSerializer):
    role = serializers.ChoiceField(choices=ASSIGNABLE_ROLES)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = ["id", "username", "password", "role"]

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def create(self, validated_data: Dict[str, Any]) -> User:
        from .factories import UserFactory

        return UserFactory.create(
            validated_data["username"],
            validated_data["password"],
            validated_data["role"],
        )


class UserUpdateSerializer(serializers.Serializer):
    """Partial update: role, password reset or re-activation."""

    role = serializers.ChoiceField(choices=ASSIGNABLE_ROLES, required=False)
    password = serializers.CharField(
        write_only=True, required=False, trim_whitespace=False
    )
    is_active = serializers.BooleanField(required=False)

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value
