import { APIRequestContext, expect, Page, request } from "@playwright/test";

export type RoleName = "admin" | "auditor" | "technician";

export interface Credentials {
  username: string;
  password: string;
}

export const API_BASE_URL: string = (process.env.API_BASE_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, "");

/** Demo credentials come from the EVAL_* variables, never from the repo. */
export function credentials(role: RoleName): Credentials {
  const prefix = `EVAL_${role.toUpperCase()}`;
  const password = process.env[`${prefix}_PASSWORD`];
  if (!password) throw new Error(`${prefix}_PASSWORD is not set`);
  return { username: process.env[`${prefix}_USERNAME`] ?? `demo_${role}`, password };
}

interface MapCell { code: string; state: string }

/** Thin API client used to prepare and clean up data outside the UI. */
export class ApiHelper {
  private constructor(private readonly ctx: APIRequestContext, private readonly token: string) {}

  static async forRole(role: RoleName): Promise<ApiHelper> {
    const ctx = await request.newContext({ baseURL: API_BASE_URL });
    const res = await ctx.post("/api/auth/login/", { data: credentials(role) });
    expect(res.ok(), `API login for ${role}`).toBeTruthy();
    const { token } = (await res.json()) as { token: string };
    return new ApiHelper(ctx, token);
  }

  private get headers(): Record<string, string> {
    return { Authorization: `Token ${this.token}` };
  }

  async freeLocations(): Promise<string[]> {
    const res = await this.ctx.get("/api/map/", { headers: this.headers });
    const body = (await res.json()) as { cells: MapCell[] };
    return body.cells.filter((c) => c.state === "free").map((c) => c.code);
  }

  async freeLocation(index = 0): Promise<string> {
    const free = await this.freeLocations();
    expect(free.length, "need free locations").toBeGreaterThan(index);
    return free[free.length - 1 - index];
  }

  async load(body: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
    const res = await this.ctx.post("/api/pallets/load/", { headers: this.headers, data: body });
    return { status: res.status(), body: (await res.json()) as Record<string, unknown> };
  }

  async unload(code: string): Promise<number> {
    const res = await this.ctx.post(`/api/locations/${code}/unload/`, { headers: this.headers });
    return res.status();
  }

  async get(path: string): Promise<{ status: number; body: any }> {
    const res = await this.ctx.get(path, { headers: this.headers });
    return { status: res.status(), body: await res.json().catch(() => ({})) };
  }

  async post(path: string, data: unknown = {}): Promise<number> {
    return (await this.ctx.post(path, { headers: this.headers, data })).status();
  }

  async dispose(): Promise<void> {
    await this.ctx.dispose();
  }
}

let counter = 0;
const runId = Date.now().toString(36);

/** Unique pallet identifiers so repeated runs never collide. */
export function uniquePallet(location: string, quantity = 5) {
  counter += 1;
  const tag = `${runId}${counter}`.toUpperCase();
  return {
    pallet_number: `T-${tag}`,
    barcode: `TB-${tag}`,
    product_name: `Test Product ${tag}`,
    quantity,
    location,
  };
}

export async function loginViaUi(page: Page, who: Credentials): Promise<void> {
  await page.goto("/login");
  await page.getByTestId("login-username").fill(who.username);
  await page.getByTestId("login-password").fill(who.password);
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("current-user")).toBeVisible();
}

export async function fillLoadForm(page: Page, data: ReturnType<typeof uniquePallet>): Promise<void> {
  await page.getByTestId("load-pallet_number").fill(data.pallet_number);
  await page.getByTestId("load-barcode").fill(data.barcode);
  await page.getByTestId("load-product_name").fill(data.product_name);
  await page.getByTestId("load-quantity").fill(String(data.quantity));
  await page.getByTestId("load-location").selectOption(data.location);
}
