"""Warehouse routes (mounted at /api/)."""
from django.urls import path

from .views import (DashboardView, LocationUnloadView, MapView,
                    PalletLoadView, ShuttleView)

urlpatterns = [
    path("map/", MapView.as_view(), name="map"),
    path("pallets/load/", PalletLoadView.as_view(), name="pallet-load"),
    path("locations/<str:code>/unload/", LocationUnloadView.as_view(),
         name="location-unload"),
    path("shuttle/", ShuttleView.as_view(), name="shuttle"),
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
]
