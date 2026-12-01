import { API_BASE_URL } from "../config";
import type {
  Dashboard, LoadInput, MapResponse, OperationResult, Role, Shuttle, User,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const TOKEN_KEY = "wms.token";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export class ApiClient {
  private unauthorizedHandler: (() => void) | null = null;

  get token(): string | null {
    return window.localStorage.getItem(TOKEN_KEY);
  }

  setToken(token: string | null): void {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  }

  onUnauthorized(handler: () => void): void {
    this.unauthorizedHandler = handler;
  }

  private async request<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.token) headers.Authorization = `Token ${this.token}`;
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("Cannot reach the server. Check your connection.", 0, "network");
    }
    if (response.status === 204) return undefined as T;
    let data: Record<string, unknown> = {};
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      /* non-JSON body */
    }
    if (!response.ok) {
      if (response.status === 401 && path !== "/api/auth/login/") {
        this.unauthorizedHandler?.();
      }
      throw new ApiError(
        (data.detail as string) ?? `Request failed (${response.status}).`,
        response.status,
        (data.code as string) ?? "error",
        (data.errors as Record<string, string[]>) ?? {},
      );
    }
    return data as T;
  }

  login(username: string, password: string): Promise<{ token: string; user: User }> {
    return this.request("POST", "/api/auth/login/", { username, password });
  }
  logout(): Promise<void> {
    return this.request("POST", "/api/auth/logout/");
  }
  me(): Promise<User> {
    return this.request("GET", "/api/auth/me/");
  }
  getMap(): Promise<MapResponse> {
    return this.request("GET", "/api/map/");
  }
  loadPallet(input: LoadInput): Promise<OperationResult> {
    return this.request("POST", "/api/pallets/load/", input);
  }
  unload(code: string): Promise<OperationResult> {
    return this.request("POST", `/api/locations/${encodeURIComponent(code)}/unload/`);
  }
  getShuttle(): Promise<Shuttle> {
    return this.request("GET", "/api/shuttle/");
  }
  getDashboard(): Promise<Dashboard> {
    return this.request("GET", "/api/dashboard/");
  }
  listUsers(): Promise<User[]> {
    return this.request("GET", "/api/users/");
  }
  createUser(username: string, password: string, role: Role): Promise<User> {
    return this.request("POST", "/api/users/", { username, password, role });
  }
  updateUser(id: number, changes: Partial<{ role: Role; password: string; is_active: boolean }>): Promise<User> {
    return this.request("PATCH", `/api/users/${id}/`, changes);
  }
  removeUser(id: number): Promise<void> {
    return this.request("DELETE", `/api/users/${id}/`);
  }
}

export const api = new ApiClient();
