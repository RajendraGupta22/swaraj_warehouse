import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField,
} from "@mui/material";
import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Cell, LoadInput } from "../api/types";

interface Props {
  open: boolean;
  cells: Cell[];
  initialLocation: string;
  onClose: () => void;
  onDone: (message: string) => void;
}

const EMPTY: LoadInput = { pallet_number: "", barcode: "", product_name: "", quantity: "", location: "" };

export default function LoadDialog({ open, cells, initialLocation, onClose, onDone }: Props) {
  const [form, setForm] = useState<LoadInput>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ ...EMPTY, location: initialLocation });
      setErrors({});
      setFormError(null);
    }
  }, [open, initialLocation]);

  const set = (key: keyof LoadInput) => (e: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    setFormError(null);
    try {
      const result = await api.loadPallet(form);
      onDone(result.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError("Unexpected error.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fieldProps = (key: keyof LoadInput, label: string) => ({
    label,
    value: form[key],
    onChange: set(key),
    error: Boolean(errors[key]),
    helperText: errors[key]?.[0],
    fullWidth: true,
    required: true,
    inputProps: { "data-testid": `load-${key}` },
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="load-title">
      <form onSubmit={submit} noValidate>
        <DialogTitle id="load-title">Load pallet</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {formError && <Alert severity="error" role="alert" data-testid="load-error">{formError}</Alert>}
            <TextField {...fieldProps("pallet_number", "Pallet number")} autoFocus />
            <TextField {...fieldProps("barcode", "Barcode")} />
            <TextField {...fieldProps("product_name", "Item / product name")} />
            <TextField {...fieldProps("quantity", "Quantity")} type="number" inputProps={{ min: 1, step: 1, "data-testid": "load-quantity" }} />
            <TextField
              {...fieldProps("location", "Destination location")}
              select
              SelectProps={{ native: true }}
              InputLabelProps={{ shrink: true }}
            >
              <option value="">Select a location…</option>
              {cells.filter((c) => c.kind === "storage").map((c) => (
                <option key={c.code} value={c.code} disabled={c.state === "occupied"}>
                  {c.code}{c.state === "occupied" ? " (occupied)" : ""}
                </option>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={submitting} data-testid="load-submit">
            {submitting ? "Loading…" : "Load pallet"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
