import BatteryIcon from "@mui/icons-material/BatteryChargingFull";
import { Alert, Card, CardContent, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import { api } from "../api/client";
import { POLL_INTERVAL_MS } from "../config";
import { formatDateTime } from "../format";
import { usePolling } from "../hooks/usePolling";

const COLORS = { idle: "success", moving: "info", charging: "warning", offline: "error" } as const;

export default function ShuttlePage() {
  const { data, error } = usePolling(() => api.getShuttle(), POLL_INTERVAL_MS * 3);
  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h2">Shuttle status</Typography>
      {error && <Alert severity="error" role="alert">{error}</Alert>}
      {data && (
        <Card sx={{ maxWidth: 420 }} data-testid="shuttle-card">
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="overline" color="text.secondary">Identifier</Typography>
              <Typography variant="h6" data-testid="shuttle-id">{data.identifier}</Typography>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography>Status</Typography>
                <Chip label={data.status} color={COLORS[data.status]} data-testid="shuttle-status" sx={{ textTransform: "capitalize" }} />
              </Stack>
              <Stack spacing={0.5}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <BatteryIcon fontSize="small" />
                  <Typography data-testid="shuttle-battery">Battery {data.battery_percent}%</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={data.battery_percent}
                  color={data.battery_percent < 20 ? "error" : "success"} aria-label="Battery level" />
              </Stack>
              <Typography variant="caption" color="text.secondary">Updated {formatDateTime(data.updated_at)}</Typography>
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
