"""Read serializers for warehouse data."""
from typing import Any, Dict, List

from rest_framework import serializers

from .grid import WarehouseGrid
from .models import OperationLog, Pallet, Shuttle


class PalletSerializer(serializers.ModelSerializer):
    loaded_by = serializers.SlugRelatedField(slug_field="username",
                                             read_only=True)
    unloaded_by = serializers.SlugRelatedField(slug_field="username",
                                               read_only=True)

    class Meta:
        model = Pallet
        fields = ["id", "pallet_number", "barcode", "product_name",
                  "quantity", "location", "status", "loaded_at", "loaded_by",
                  "unloaded_at", "unloaded_by"]


class ShuttleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shuttle
        fields = ["identifier", "status", "battery_percent", "updated_at"]


class OperationSerializer(serializers.ModelSerializer):
    performed_by = serializers.SlugRelatedField(slug_field="username",
                                                read_only=True)
    pallet_number = serializers.CharField(source="pallet.pallet_number")
    product_name = serializers.CharField(source="pallet.product_name")
    quantity = serializers.IntegerField(source="pallet.quantity")

    class Meta:
        model = OperationLog
        fields = ["id", "action", "location", "pallet_number", "product_name",
                  "quantity", "performed_by", "created_at"]


def build_map(pallets: List[Pallet]) -> List[Dict[str, Any]]:
    """Return all 25 cells with state and (if occupied) pallet details."""
    by_location = {p.location: p for p in pallets}
    cells: List[Dict[str, Any]] = []
    for code in WarehouseGrid.all_codes():
        if code == WarehouseGrid.TRANSFER_POINT:
            cells.append({"code": code, "kind": "transfer",
                          "state": "transfer", "pallet": None})
            continue
        pallet = by_location.get(code)
        cells.append({
            "code": code, "kind": "storage",
            "state": "occupied" if pallet else "free",
            "pallet": PalletSerializer(pallet).data if pallet else None,
        })
    return cells
