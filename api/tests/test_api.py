"""API tests for permissions, load/unload rules and history."""
from typing import Dict

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.factories import UserFactory
from accounts.models import Role
from warehouse.models import Pallet, Shuttle

PASSWORD = "Test-pass-12345"


def load_payload(**overrides: object) -> Dict[str, object]:
    payload: Dict[str, object] = {
        "pallet_number": "PAL-9001", "barcode": "BC-9001",
        "product_name": "Widgets", "quantity": 10, "location": "B2",
    }
    payload.update(overrides)
    return payload


class ApiTestCase(TestCase):
    def setUp(self) -> None:
        Shuttle.objects.create(identifier="SHUTTLE-01", battery_percent=80)
        self.users = {
            role: UserFactory.create(f"u_{role}", PASSWORD, role)
            for role in (Role.ADMIN, Role.AUDITOR, Role.TECHNICIAN)
        }

    def client_for(self, role: str) -> APIClient:
        client = APIClient()
        response = client.post("/api/auth/login/", {
            "username": f"u_{role}", "password": PASSWORD}, format="json")
        client.credentials(HTTP_AUTHORIZATION=f"Token {response.data['token']}")
        return client


class AuthAndPermissionTests(ApiTestCase):
    def test_login_rejects_bad_password(self) -> None:
        response = APIClient().post("/api/auth/login/", {
            "username": "u_admin", "password": "nope"}, format="json")
        self.assertEqual(response.status_code, 401)

    def test_anonymous_cannot_read_map(self) -> None:
        self.assertEqual(APIClient().get("/api/map/").status_code, 401)

    def test_all_roles_view_map_and_shuttle(self) -> None:
        for role in self.users:
            client = self.client_for(role)
            self.assertEqual(client.get("/api/map/").status_code, 200)
            self.assertEqual(client.get("/api/shuttle/").status_code, 200)

    def test_auditor_cannot_load_or_unload(self) -> None:
        client = self.client_for(Role.AUDITOR)
        self.assertEqual(client.post("/api/pallets/load/", load_payload(),
                                     format="json").status_code, 403)
        self.assertEqual(client.post("/api/locations/B2/unload/").status_code,
                         403)

    def test_technician_cannot_use_dashboard_or_users(self) -> None:
        client = self.client_for(Role.TECHNICIAN)
        self.assertEqual(client.get("/api/dashboard/").status_code, 403)
        self.assertEqual(client.get("/api/users/").status_code, 403)

    def test_auditor_and_admin_can_use_dashboard(self) -> None:
        for role in (Role.AUDITOR, Role.ADMIN):
            self.assertEqual(
                self.client_for(role).get("/api/dashboard/").status_code, 200)

    def test_admin_user_lifecycle(self) -> None:
        admin = self.client_for(Role.ADMIN)
        created = admin.post("/api/users/", {
            "username": "new_tech", "password": "Another-pass-123",
            "role": "technician"}, format="json")
        self.assertEqual(created.status_code, 201)
        uid = created.data["id"]
        self.assertEqual(admin.post("/api/users/", {
            "username": "x", "password": "Another-pass-123",
            "role": "admin"}, format="json").status_code, 400)
        self.assertEqual(admin.patch(f"/api/users/{uid}/", {
            "role": "auditor"}, format="json").data["role"], "auditor")
        self.assertEqual(admin.delete(f"/api/users/{uid}/").status_code, 204)
        login = APIClient().post("/api/auth/login/", {
            "username": "new_tech", "password": "Another-pass-123"},
            format="json")
        self.assertEqual(login.status_code, 401)

    def test_admin_cannot_remove_self(self) -> None:
        admin = self.client_for(Role.ADMIN)
        uid = self.users[Role.ADMIN].pk
        self.assertEqual(admin.delete(f"/api/users/{uid}/").status_code, 403)


class StockOperationTests(ApiTestCase):
    def test_load_then_unload(self) -> None:
        tech = self.client_for(Role.TECHNICIAN)
        response = tech.post("/api/pallets/load/", load_payload(),
                             format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["summary"]["occupied"], 1)
        cells = {c["code"]: c for c in tech.get("/api/map/").data["cells"]}
        self.assertEqual(cells["B2"]["state"], "occupied")
        self.assertEqual(cells["A1"]["state"], "transfer")
        unload = tech.post("/api/locations/b2/unload/")
        self.assertEqual(unload.status_code, 200)
        self.assertEqual(unload.data["summary"]["occupied"], 0)
        pallet = Pallet.objects.get()
        self.assertEqual(pallet.status, Pallet.Status.UNLOADED)
        self.assertIsNone(pallet.location)

    def test_occupied_location_conflict(self) -> None:
        tech = self.client_for(Role.TECHNICIAN)
        tech.post("/api/pallets/load/", load_payload(), format="json")
        response = tech.post("/api/pallets/load/", load_payload(
            pallet_number="PAL-9002", barcode="BC-9002"), format="json")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["code"], "location_occupied")

    def test_duplicate_pallet_number_and_barcode(self) -> None:
        tech = self.client_for(Role.TECHNICIAN)
        tech.post("/api/pallets/load/", load_payload(), format="json")
        dup_number = tech.post("/api/pallets/load/", load_payload(
            barcode="BC-OTHER", location="C2"), format="json")
        self.assertEqual(dup_number.status_code, 409)
        dup_barcode = tech.post("/api/pallets/load/", load_payload(
            pallet_number="PAL-OTHER", location="C2"), format="json")
        self.assertEqual(dup_barcode.status_code, 409)
        self.assertEqual(Pallet.objects.count(), 1)

    def test_pallet_number_reusable_after_unload(self) -> None:
        tech = self.client_for(Role.TECHNICIAN)
        tech.post("/api/pallets/load/", load_payload(), format="json")
        tech.post("/api/locations/B2/unload/")
        again = tech.post("/api/pallets/load/", load_payload(location="C3"),
                          format="json")
        self.assertEqual(again.status_code, 201)

    def test_validation_errors(self) -> None:
        tech = self.client_for(Role.TECHNICIAN)
        cases = [
            ({"location": "A1"}, "location"),
            ({"location": "F9"}, "location"),
            ({"location": ""}, "location"),
            ({"quantity": 0}, "quantity"),
            ({"quantity": -4}, "quantity"),
            ({"quantity": "abc"}, "quantity"),
            ({"quantity": 1.5}, "quantity"),
            ({"pallet_number": "  "}, "pallet_number"),
            ({"barcode": "has space"}, "barcode"),
            ({"product_name": ""}, "product_name"),
        ]
        for overrides, field in cases:
            response = tech.post("/api/pallets/load/", load_payload(**overrides),
                                 format="json")
            self.assertEqual(response.status_code, 400, overrides)
            self.assertIn(field, response.data["errors"], overrides)
        self.assertEqual(Pallet.objects.count(), 0)

    def test_unload_empty_and_transfer_point(self) -> None:
        tech = self.client_for(Role.TECHNICIAN)
        self.assertEqual(tech.post("/api/locations/B2/unload/").status_code, 409)
        self.assertEqual(tech.post("/api/locations/A1/unload/").status_code, 400)
        self.assertEqual(tech.post("/api/locations/Z9/unload/").status_code, 400)

    def test_offline_shuttle_blocks_operations(self) -> None:
        Shuttle.objects.update(status=Shuttle.Status.OFFLINE)
        response = self.client_for(Role.TECHNICIAN).post(
            "/api/pallets/load/", load_payload(), format="json")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["code"], "shuttle_unavailable")


class DashboardTests(ApiTestCase):
    def test_history_has_seven_days_ending_today_live(self) -> None:
        tech = self.client_for(Role.TECHNICIAN)
        tech.post("/api/pallets/load/", load_payload(), format="json")
        data = self.client_for(Role.AUDITOR).get("/api/dashboard/").data
        self.assertEqual(len(data["history"]), 7)
        self.assertEqual(data["history"][-1]["occupied"], 1)
        self.assertEqual(data["occupied"] + data["free"], 24)
        for day in data["history"]:
            self.assertEqual(day["occupied"] + day["free"], 24)
        self.assertEqual(len(data["pallets"]), 1)
        self.assertEqual(data["recent_operations"][0]["action"], "load")
