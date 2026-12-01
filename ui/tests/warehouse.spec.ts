import { expect, test } from "@playwright/test";
import {
  ApiHelper, credentials, fillLoadForm, loginViaUi, uniquePallet,
} from "./helpers";

let tech: ApiHelper;
let auditor: ApiHelper;
let created: string[] = [];

test.beforeAll(async () => {
  tech = await ApiHelper.forRole("technician");
  auditor = await ApiHelper.forRole("auditor");
});

test.afterEach(async () => {
  for (const code of created) await tech.unload(code); // 409 if already empty is fine
  created = [];
});

test.afterAll(async () => {
  await tech.dispose();
  await auditor.dispose();
});

test.describe("authentication and navigation", () => {
  test("rejects wrong credentials and shows an error", async ({ page }) => {
    await page.goto("/login");
    await page.getByTestId("login-username").fill(credentials("technician").username);
    await page.getByTestId("login-password").fill("definitely-wrong-password");
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("login-error")).toContainText("Invalid username or password");
  });

  test("unauthenticated visitors are redirected to login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  for (const [role, tabs, hidden] of [
    ["technician", ["Map", "Shuttle"], ["Dashboard", "Users"]],
    ["auditor", ["Map", "Shuttle", "Dashboard"], ["Users"]],
    ["admin", ["Map", "Shuttle", "Dashboard", "Users"], []],
  ] as const) {
    test(`${role} sees only permitted navigation`, async ({ page }) => {
      await loginViaUi(page, credentials(role));
      const nav = page.getByRole("tablist", { name: "Main navigation" });
      for (const tab of tabs) await expect(nav.getByRole("tab", { name: tab })).toBeVisible();
      for (const tab of hidden) await expect(nav.getByRole("tab", { name: tab })).toHaveCount(0);
    });
  }
});

test.describe("warehouse map", () => {
  test("shows 25 labelled cells, a legend and a distinct transfer point", async ({ page }) => {
    await loginViaUi(page, credentials("auditor"));
    await expect(page.locator('[data-testid^="cell-"]')).toHaveCount(25);
    await expect(page.getByTestId("legend")).toContainText("Free storage");
    await expect(page.getByTestId("legend")).toContainText("Occupied storage");
    const a1 = page.getByTestId("cell-A1");
    await expect(a1).toHaveAttribute("data-state", "transfer");
    await expect(a1).toContainText("Transfer");
    await expect(page.getByTestId("cell-E5")).toContainText(/Free|Occupied/); // text, not colour only
  });
});

test.describe("technician stock operations", () => {
  test("load via dialog then unload; map and counts follow", async ({ page }) => {
    const location = await tech.freeLocation();
    const data = uniquePallet(location, 42);
    created.push(location);
    await loginViaUi(page, credentials("technician"));
    const before = Number(((await page.getByTestId("summary-occupied").textContent()) ?? "").replace(/\D/g, ""));

    await page.getByTestId("open-load").click();
    await fillLoadForm(page, data);
    await page.getByTestId("load-submit").click();

    await expect(page.getByTestId("toast")).toContainText(`loaded to ${location}`);
    const cell = page.getByTestId(`cell-${location}`);
    await expect(cell).toHaveAttribute("data-state", "occupied");
    await expect(page.getByTestId("summary-occupied")).toHaveText(`Occupied: ${before + 1}`);

    await cell.click();
    const details = page.getByTestId("pallet-details");
    await expect(details).toContainText(data.pallet_number);
    await expect(details).toContainText(data.barcode);
    await expect(details).toContainText(data.product_name);
    await expect(details).toContainText("42");

    await page.getByTestId("unload-button").click();
    await page.getByTestId("unload-confirm").click();
    await expect(page.getByTestId("toast")).toContainText("removed from stock");
    await expect(cell).toHaveAttribute("data-state", "free");
    await expect(page.getByTestId("summary-occupied")).toHaveText(`Occupied: ${before}`);
  });

  test("clicking a free cell opens Load with the location preselected", async ({ page }) => {
    const location = await tech.freeLocation();
    await loginViaUi(page, credentials("technician"));
    await page.getByTestId(`cell-${location}`).click();
    await expect(page.getByTestId("load-location")).toHaveValue(location);
  });

  test("duplicate pallet number is rejected with a field error and no state change", async ({ page }) => {
    const [first, second] = [await tech.freeLocation(0), await tech.freeLocation(1)];
    const existing = uniquePallet(first);
    expect((await tech.load(existing)).status).toBe(201);
    created.push(first);

    await loginViaUi(page, credentials("technician"));
    await page.getByTestId("open-load").click();
    await fillLoadForm(page, { ...uniquePallet(second), pallet_number: existing.pallet_number });
    await page.getByTestId("load-submit").click();

    await expect(page.getByTestId("load-error")).toContainText("already in the warehouse");
    await expect(page.getByText("A pallet with this number is already in the warehouse.").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId(`cell-${second}`)).toHaveAttribute("data-state", "free");
  });

  test("invalid quantity is rejected by the server and shown on the field", async ({ page }) => {
    const location = await tech.freeLocation();
    await loginViaUi(page, credentials("technician"));
    await page.getByTestId("open-load").click();
    await fillLoadForm(page, { ...uniquePallet(location), quantity: 0 });
    await page.getByTestId("load-submit").click();
    await expect(page.getByText(/Quantity must be between 1 and/)).toBeVisible();
  });

  test("a location taken by another session gives a clear conflict message", async ({ page }) => {
    const location = await tech.freeLocation();
    await loginViaUi(page, credentials("technician"));
    await page.getByTestId("open-load").click();
    await fillLoadForm(page, uniquePallet(location));
    // Another session takes the location after the form was opened.
    expect((await tech.load(uniquePallet(location))).status).toBe(201);
    created.push(location);
    await page.getByTestId("load-submit").click();
    await expect(page.getByTestId("load-error")).toContainText("already occupied");
  });
});

test.describe("cross-session updates", () => {
  test("a change from another session appears within five seconds", async ({ browser }) => {
    const location = await tech.freeLocation();
    const viewer = await browser.newContext();
    const page = await viewer.newPage();
    await loginViaUi(page, credentials("auditor"));
    await expect(page.getByTestId(`cell-${location}`)).toHaveAttribute("data-state", "free");

    created.push(location);
    expect((await tech.load(uniquePallet(location))).status).toBe(201);
    await expect(page.getByTestId(`cell-${location}`)).toHaveAttribute("data-state", "occupied", { timeout: 5_000 });

    await tech.unload(location);
    await expect(page.getByTestId(`cell-${location}`)).toHaveAttribute("data-state", "free", { timeout: 5_000 });
    await viewer.close();
  });
});

test.describe("role restrictions", () => {
  test("auditor has no load/unload controls and the API refuses them", async ({ page }) => {
    const location = await tech.freeLocation();
    const data = uniquePallet(location);
    expect((await tech.load(data)).status).toBe(201);
    created.push(location);

    await loginViaUi(page, credentials("auditor"));
    await expect(page.getByTestId("open-load")).toHaveCount(0);
    await page.getByTestId(`cell-${location}`).click();
    await expect(page.getByTestId("pallet-details")).toContainText(data.pallet_number);
    await expect(page.getByTestId("unload-button")).toHaveCount(0);

    expect((await auditor.load(uniquePallet(await tech.freeLocation(1)))).status).toBe(403);
    expect(await auditor.unload(location)).toBe(403);
  });

  test("technician cannot open dashboard or users, and the API returns 403", async ({ page }) => {
    await loginViaUi(page, credentials("technician"));
    await page.goto("/dashboard");
    await expect(page.getByTestId("not-authorised")).toBeVisible();
    await page.goto("/users");
    await expect(page.getByTestId("not-authorised")).toBeVisible();
    expect((await tech.get("/api/dashboard/")).status).toBe(403);
    expect((await tech.get("/api/users/")).status).toBe(403);
  });

  test("auditor cannot use user administration", async ({ page }) => {
    await loginViaUi(page, credentials("auditor"));
    await page.goto("/users");
    await expect(page.getByTestId("not-authorised")).toBeVisible();
    expect((await auditor.get("/api/users/")).status).toBe(403);
  });
});

test.describe("shuttle and dashboard", () => {
  test("shuttle page shows the stored identifier, status and battery", async ({ page }) => {
    const shuttle = (await tech.get("/api/shuttle/")).body;
    await loginViaUi(page, credentials("technician"));
    await page.getByRole("tab", { name: "Shuttle" }).click();
    await expect(page.getByTestId("shuttle-id")).toHaveText(shuttle.identifier);
    await expect(page.getByTestId("shuttle-status")).toHaveText(shuttle.status);
    await expect(page.getByTestId("shuttle-battery")).toContainText(`${shuttle.battery_percent}%`);
  });

  test("auditor dashboard matches the API and includes seven days of history", async ({ page }) => {
    const location = await tech.freeLocation();
    const data = uniquePallet(location, 7);
    expect((await tech.load(data)).status).toBe(201);
    created.push(location);
    const api = (await auditor.get("/api/dashboard/")).body;

    await loginViaUi(page, credentials("auditor"));
    await page.getByRole("tab", { name: "Dashboard" }).click();
    await expect(page.getByTestId("stat-occupied")).toHaveText(String(api.occupied));
    await expect(page.getByTestId("stat-free")).toHaveText(String(api.free));
    expect(api.occupied + api.free).toBe(24);
    await expect(page.getByTestId("history-chart").locator("svg").first()).toBeVisible();
    await expect(page.getByTestId("history-table").locator("tbody tr")).toHaveCount(7);
    await expect(page.getByTestId("pallet-table")).toContainText(data.pallet_number);
    await expect(page.getByTestId("operations-table")).toContainText(data.pallet_number);
  });
});

test.describe("admin user management", () => {
  test("create, reset password, change role and remove access", async ({ page, browser }) => {
    const username = `e2e_${Date.now().toString(36)}`;
    const first = "First-disposable-pass-1";
    const second = "Second-disposable-pass-2";
    await loginViaUi(page, credentials("admin"));
    await page.getByRole("tab", { name: "Users" }).click();

    await page.getByTestId("open-create-user").click();
    await page.getByTestId("new-username").fill(username);
    await page.getByTestId("new-password").fill("short");
    await page.getByTestId("create-user-submit").click();
    await expect(page.getByTestId("create-user-error")).toBeVisible(); // too short

    await page.getByTestId("new-password").fill(first);
    await page.getByTestId("create-user-submit").click();
    const row = page.getByTestId(`user-row-${username}`);
    await expect(row).toContainText("technician");

    const newcomer = await browser.newContext();
    const other = await newcomer.newPage();
    await loginViaUi(other, { username, password: first });
    await expect(other.getByRole("tab", { name: "Dashboard" })).toHaveCount(0);

    await row.getByRole("button", { name: "Reset password" }).click();
    await page.getByLabel("New password").fill(second);
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByTestId("users-notice")).toContainText("Password reset");
    // old session is revoked
    await other.reload();
    await expect(other).toHaveURL(/\/login$/);

    await loginViaUi(other, { username, password: second });
    await expect(other.getByTestId("current-user")).toContainText(username);

    await row.getByRole("combobox", { name: `Role for ${username}` }).click();
    await page.getByRole("option", { name: "auditor" }).click();
    await expect(row).toContainText("auditor");

    await row.getByRole("button", { name: "Remove access" }).click();
    await expect(row).toContainText("Removed");
    await other.reload();
    await expect(other).toHaveURL(/\/login$/);
    await other.getByTestId("login-username").fill(username);
    await other.getByTestId("login-password").fill(second);
    await other.getByTestId("login-submit").click();
    await expect(other.getByTestId("login-error")).toBeVisible();
    await newcomer.close();
  });

  test("admin cannot remove their own account", async ({ page }) => {
    await loginViaUi(page, credentials("admin"));
    await page.getByRole("tab", { name: "Users" }).click();
    const me = page.getByTestId(`user-row-${credentials("admin").username}`);
    await expect(me.getByRole("button", { name: "Remove access" })).toBeDisabled();
  });
});

test.describe("mobile layout", () => {
  test.use({ viewport: { width: 375, height: 700 } });

  test("map fits a phone screen without horizontal scrolling", async ({ page }) => {
    await loginViaUi(page, credentials("technician"));
    await expect(page.getByTestId("cell-E5")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await page.getByTestId("cell-E5").boundingBox();
    expect(box && box.width).toBeGreaterThan(40);
  });
});
