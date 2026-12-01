export type Role = "admin" | "auditor" | "technician";

export interface User {
  id: number;
  username: string;
  role: Role;
  is_active: boolean;
  date_joined: string;
}

export interface Pallet {
  id: number;
  pallet_number: string;
  barcode: string;
  product_name: string;
  quantity: number;
  location: string | null;
  status: "in_stock" | "unloaded";
  loaded_at: string;
  loaded_by: string | null;
  unloaded_at: string | null;
  unloaded_by: string | null;
}

export type CellState = "free" | "occupied" | "transfer";

export interface Cell {
  code: string;
  kind: "storage" | "transfer";
  state: CellState;
  pallet: Pallet | null;
}

export interface Summary {
  occupied: number;
  free: number;
  capacity: number;
}

export interface MapResponse {
  cells: Cell[];
  summary: Summary;
}

export interface Shuttle {
  identifier: string;
  status: "idle" | "moving" | "charging" | "offline";
  battery_percent: number;
  updated_at: string;
}

export interface HistoryPoint {
  date: string;
  occupied: number;
  free: number;
  capacity: number;
}

export interface ProductRow {
  product_name: string;
  pallets: number;
  units: number;
}

export interface Operation {
  id: number;
  action: "load" | "unload";
  location: string;
  pallet_number: string;
  product_name: string;
  quantity: number;
  performed_by: string | null;
  created_at: string;
}

export interface Dashboard {
  capacity: number;
  occupied: number;
  free: number;
  utilisation_percent: number;
  total_units: number;
  history: HistoryPoint[];
  by_product: ProductRow[];
  pallets: Pallet[];
  recent_operations: Operation[];
  generated_at: string;
}

export interface LoadInput {
  pallet_number: string;
  barcode: string;
  product_name: string;
  quantity: string;
  location: string;
}

export interface OperationResult {
  message: string;
  pallet: Pallet;
  summary: Summary;
}
