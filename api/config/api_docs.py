"""OpenAPI annotations (drf-spectacular) kept apart from the view logic."""
from drf_spectacular.utils import (OpenApiResponse, extend_schema,
                                   extend_schema_view, inline_serializer)
from rest_framework import serializers as s

from accounts import views as acc
from accounts.serializers import (LoginSerializer, UserCreateSerializer,
                                  UserSerializer, UserUpdateSerializer)
from warehouse import views as wh
from warehouse.serializers import PalletSerializer, ShuttleSerializer

Detail = inline_serializer("Detail", {"detail": s.CharField()})
Summary = inline_serializer("Summary", {
    "occupied": s.IntegerField(), "free": s.IntegerField(),
    "capacity": s.IntegerField()})
LoadIn = inline_serializer("PalletLoadRequest", {
    "pallet_number": s.CharField(), "barcode": s.CharField(),
    "product_name": s.CharField(), "quantity": s.IntegerField(),
    "location": s.CharField(help_text="Grid code, e.g. B3")})
MapOut = inline_serializer("WarehouseMap", {
    "cells": s.ListField(child=s.DictField()), "summary": Summary})
LoadOut = inline_serializer("PalletLoadResponse", {
    "message": s.CharField(), "pallet": PalletSerializer(), "summary": Summary})
UnloadOut = inline_serializer("PalletUnloadResponse", {
    "message": s.CharField(), "pallet": PalletSerializer(),
    "released_location": s.CharField(), "summary": Summary})
DashboardOut = inline_serializer("Dashboard", {
    "pallets": PalletSerializer(many=True),
    "recent_operations": s.ListField(child=s.DictField())},
)
LoginOut = inline_serializer("LoginResponse", {
    "token": s.CharField(), "user": UserSerializer()})

extend_schema_view(get=extend_schema(
    tags=["system"], summary="Readiness probe", auth=[],
    responses=inline_serializer("Health", {"status": s.CharField()}),
))(wh.HealthView)
extend_schema_view(post=extend_schema(
    tags=["auth"], summary="Log in and obtain a token", auth=[],
    request=LoginSerializer,
    responses={200: LoginOut, 401: Detail}))(acc.LoginView)
extend_schema_view(post=extend_schema(
    tags=["auth"], summary="Log out (revokes the token)", request=None,
    responses={204: OpenApiResponse(description="Token revoked")}))(acc.LogoutView)
extend_schema_view(get=extend_schema(
    tags=["auth"], summary="Current user", responses=UserSerializer))(acc.MeView)
extend_schema_view(
    get=extend_schema(tags=["users"], summary="List users (admin)",
                      responses=UserSerializer(many=True)),
    post=extend_schema(tags=["users"], summary="Create user (admin)",
                       request=UserCreateSerializer,
                       responses={201: UserSerializer}),
)(acc.UserListCreateView)
extend_schema_view(
    patch=extend_schema(tags=["users"], summary="Update user (admin)",
                        request=UserUpdateSerializer,
                        responses={200: UserSerializer, 404: Detail}),
    delete=extend_schema(tags=["users"], summary="Deactivate user (admin)",
                         responses={204: OpenApiResponse(description="Deactivated"),
                                    404: Detail}),
)(acc.UserDetailView)
extend_schema_view(get=extend_schema(
    tags=["warehouse"], summary="Floor map and occupancy", responses=MapOut,
))(wh.MapView)
extend_schema_view(post=extend_schema(
    tags=["warehouse"], summary="Load a pallet", request=LoadIn,
    responses={201: LoadOut}))(wh.PalletLoadView)
extend_schema_view(post=extend_schema(
    tags=["warehouse"], summary="Unload the pallet at a location",
    request=None, responses={200: UnloadOut}))(wh.LocationUnloadView)
extend_schema_view(get=extend_schema(
    tags=["warehouse"], summary="Shuttle status",
    responses={200: ShuttleSerializer, 404: Detail}))(wh.ShuttleView)
extend_schema_view(get=extend_schema(
    tags=["warehouse"], summary="Dashboard data", responses=DashboardOut,
))(wh.DashboardView)


from drf_spectacular.extensions import OpenApiAuthenticationExtension  # noqa: E402


class TokenAuthScheme(OpenApiAuthenticationExtension):
    """Spell out the required 'Token ' prefix in Swagger's Authorize dialog."""

    target_class = "rest_framework.authentication.TokenAuthentication"
    name = "tokenAuth"

    def get_security_definition(self, auto_schema):
        return {
            "type": "apiKey",
            "in": "header",
            "name": "Authorization",
            "description": ("Enter the FULL header value: `Token <your key>` "
                            "(the word Token, a space, then the key from "
                            "POST /api/auth/login/)."),
        }
