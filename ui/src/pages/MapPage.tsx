import AddIcon from "@mui/icons-material/Add";
import { Alert, Button, Chip, CircularProgress, Snackbar, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Cell } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import LoadDialog from "../components/LoadDialog";
import PalletDialog from "../components/PalletDialog";
import WarehouseMap, { Legend } from "../components/WarehouseMap";
import { POLL_INTERVAL_MS } from "../config";
import { usePolling } from "../hooks/usePolling";

export default function MapPage() {
  const { hasRole } = useAuth();
  const canOperate = hasRole("admin", "technician");
  const { data, error, loading, refresh } = usePolling(() => api.getMap(), POLL_INTERVAL_MS);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [loadOpen, setLoadOpen] = useState(false);
  const [preset, setPreset] = useState("");
  const [toast, setToast] = useState<{ message: string; severity: "success" | "info" } | null>(null);

  const cells = data?.cells ?? [];
  const selected = cells.find((c) => c.code === selectedCode) ?? null;
  const detailCell: Cell | null = selected && selected.state === "occupied" ? selected : null;

  // If another session unloads the pallet while its details are open.
  useEffect(() => {
    if (selectedCode && selected && selected.state !== "occupied") {
      setSelectedCode(null);
      setToast({ message: `${selectedCode} is no longer occupied.`, severity: "info" });
    }
  }, [selectedCode, selected]);

  const onSelect = (cell: Cell) => {
    if (cell.state === "occupied") setSelectedCode(cell.code);
    else if (cell.state === "free" && canOperate) {
      setPreset(cell.code);
      setLoadOpen(true);
    }
  };

  const done = (message: string) => {
    setLoadOpen(false);
    setSelectedCode(null);
    setToast({ message, severity: "success" });
    void refresh();
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography variant="h5" component="h2">Warehouse map</Typography>
        {canOperate && (
          <Button variant="contained" startIcon={<AddIcon />} data-testid="open-load"
            onClick={() => { setPreset(""); setLoadOpen(true); }}>
            Load pallet
          </Button>
        )}
      </Stack>
      {error && <Alert severity="error" role="alert">{error}</Alert>}
      {loading && !data && <CircularProgress aria-label="Loading map" />}
      {data && (
        <>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap data-testid="summary">
            <Chip label={`Occupied: ${data.summary.occupied}`} color="error" variant="outlined" data-testid="summary-occupied" />
            <Chip label={`Free: ${data.summary.free}`} color="success" variant="outlined" data-testid="summary-free" />
            <Chip label={`Capacity: ${data.summary.capacity}`} variant="outlined" />
          </Stack>
          <Legend />
          <WarehouseMap cells={data.cells} onSelect={onSelect} />
          <Typography variant="caption" color="text.secondary">
            Updates automatically every {POLL_INTERVAL_MS / 1000} seconds.
            {canOperate ? " Tap a free location to load, or an occupied one for details." : " Tap an occupied location for pallet details."}
          </Typography>
        </>
      )}
      <LoadDialog open={loadOpen} cells={cells} initialLocation={preset}
        onClose={() => setLoadOpen(false)} onDone={done} />
      <PalletDialog cell={detailCell} canUnload={canOperate}
        onClose={() => setSelectedCode(null)} onDone={done} />
      <Snackbar open={Boolean(toast)} autoHideDuration={6000} onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? <Alert severity={toast.severity} role="status" data-testid="toast" onClose={() => setToast(null)}>{toast.message}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
