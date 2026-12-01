import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody,
  TableCell, TableRow,
} from "@mui/material";
import { useState } from "react";
import { api, ApiError } from "../api/client";
import type { Cell } from "../api/types";
import { formatDateTime } from "../format";

interface Props {
  cell: Cell | null;
  canUnload: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}

/** Pallet details for an occupied location, with a confirmed Unload. */
export default function PalletDialog({ cell, canUnload, onClose, onDone }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pallet = cell?.pallet ?? null;

  const close = () => {
    setConfirming(false);
    setError(null);
    onClose();
  };

  const unload = async () => {
    if (!cell) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.unload(cell.code);
      setConfirming(false);
      onDone(result.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error.");
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const rows: Array<[string, string]> = pallet
    ? [
        ["Pallet number", pallet.pallet_number],
        ["Barcode", pallet.barcode],
        ["Product", pallet.product_name],
        ["Quantity", String(pallet.quantity)],
        ["Location", pallet.location ?? "—"],
        ["Loaded at", formatDateTime(pallet.loaded_at)],
        ["Loaded by", pallet.loaded_by ?? "—"],
      ]
    : [];

  return (
    <Dialog open={Boolean(cell)} onClose={close} fullWidth maxWidth="xs">
      <DialogTitle>Location {cell?.code}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" role="alert" sx={{ mb: 1 }} data-testid="unload-error">{error}</Alert>}
        {confirming && (
          <Alert severity="warning" sx={{ mb: 1 }}>
            Unload pallet {pallet?.pallet_number}? It returns to A1 and leaves warehouse stock.
          </Alert>
        )}
        <Table size="small" aria-label="Pallet details" data-testid="pallet-details">
          <TableBody>
            {rows.map(([label, value]) => (
              <TableRow key={label}>
                <TableCell component="th" scope="row">{label}</TableCell>
                <TableCell>{value}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Close</Button>
        {canUnload && !confirming && (
          <Button color="error" variant="contained" onClick={() => setConfirming(true)} data-testid="unload-button">
            Unload
          </Button>
        )}
        {canUnload && confirming && (
          <Button color="error" variant="contained" disabled={busy} onClick={() => void unload()} data-testid="unload-confirm">
            {busy ? "Unloading…" : "Confirm unload"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
