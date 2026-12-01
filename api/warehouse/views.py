"""HTTP endpoints for the warehouse."""
from django.db import connection
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanOperateStock, CanViewDashboard

from .exceptions import DomainError
from .grid import WarehouseGrid
from .models import OperationLog, Pallet, Shuttle
from .serializers import (OperationSerializer, PalletSerializer,
                          ShuttleSerializer, build_map)
from .services import DashboardService, OccupancyHistory, WarehouseService


class HealthView(APIView):
    """Unauthenticated readiness probe (checks the database)."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    def get(self, request: Request) -> Response:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return Response({"status": "ok"})


def _stock() -> list:
    return list(Pallet.objects.filter(status=Pallet.Status.IN_STOCK)
                .select_related("loaded_by", "unloaded_by"))


def _snapshot(pallets: list) -> dict:
    capacity = WarehouseGrid.capacity()
    return {"occupied": len(pallets), "free": capacity - len(pallets),
            "capacity": capacity}


class MapView(APIView):
    """Whole floor state; polled by the UI. Readable by every role."""

    def get(self, request: Request) -> Response:
        pallets = _stock()
        return Response({"cells": build_map(pallets),
                         "summary": _snapshot(pallets)})


class PalletLoadView(APIView):
    permission_classes = [CanOperateStock]

    def post(self, request: Request) -> Response:
        pallet = WarehouseService.load(request.user, request.data)
        pallets = _stock()
        return Response(
            {"message": (f"Pallet {pallet.pallet_number} loaded to "
                         f"{pallet.location}."),
             "pallet": PalletSerializer(pallet).data,
             "summary": _snapshot(pallets)},
            status=status.HTTP_201_CREATED)


class LocationUnloadView(APIView):
    permission_classes = [CanOperateStock]

    def post(self, request: Request, code: str) -> Response:
        location = WarehouseGrid.normalize(code)
        pallet = WarehouseService.unload(request.user, location)
        return Response({
            "message": (f"Pallet {pallet.pallet_number} unloaded from "
                         f"{location} to A1 and removed from stock."),
            "pallet": PalletSerializer(pallet).data,
            "released_location": location,
            "summary": _snapshot(_stock()),
        })


class ShuttleView(APIView):
    def get(self, request: Request) -> Response:
        shuttle = Shuttle.objects.first()
        if shuttle is None:
            return Response({"detail": "No shuttle configured.",
                             "code": "not_found"},
                            status=status.HTTP_404_NOT_FOUND)
        return Response(ShuttleSerializer(shuttle).data)


class DashboardView(APIView):
    permission_classes = [CanViewDashboard]

    def get(self, request: Request) -> Response:
        data = DashboardService.build()
        pallets = _stock()
        data["pallets"] = PalletSerializer(
            sorted(pallets, key=lambda p: p.loaded_at), many=True).data
        recent = (OperationLog.objects.select_related("pallet", "performed_by")
                  [:15])
        data["recent_operations"] = OperationSerializer(recent, many=True).data
        return Response(data)
