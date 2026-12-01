import {
  Alert, Box, Card, CardContent, Grid, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Typography,
} from "@mui/material";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api } from "../api/client";
import { POLL_INTERVAL_MS } from "../config";
import { formatDateTime, formatDay } from "../format";
import { usePolling } from "../hooks/usePolling";

function Stat({ label, value, testId }: { label: string; value: string | number; testId: string }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="overline" color="text.secondary">{label}</Typography>
        <Typography variant="h4" data-testid={testId}>{value}</Typography>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const { data, error } = usePolling(() => api.getDashboard(), POLL_INTERVAL_MS * 2);
  const history = (data?.history ?? []).map((h) => ({ ...h, day: formatDay(h.date) }));

  return (
    <Stack spacing={3}>
      <Typography variant="h5" component="h2">Auditor dashboard</Typography>
      {error && <Alert severity="error" role="alert">{error}</Alert>}
      {data && (
        <>
          <Grid container spacing={2}>
            <Grid item xs={6} md={3}><Stat label="Occupied" value={data.occupied} testId="stat-occupied" /></Grid>
            <Grid item xs={6} md={3}><Stat label="Free" value={data.free} testId="stat-free" /></Grid>
            <Grid item xs={6} md={3}><Stat label="Utilisation" value={`${data.utilisation_percent}%`} testId="stat-utilisation" /></Grid>
            <Grid item xs={6} md={3}><Stat label="Units in stock" value={data.total_units} testId="stat-units" /></Grid>
          </Grid>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" component="h3">Occupancy, last 7 days</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Each bar is the number of occupied and free storage locations at the end of that
              (UTC) day. Today is live. Capacity is {data.capacity}.
            </Typography>
            <Box sx={{ width: "100%", height: 280 }} data-testid="history-chart">
              <ResponsiveContainer>
                <BarChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" />
                  <YAxis allowDecimals={false} domain={[0, data.capacity]} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="occupied" name="Occupied" stackId="a" fill="#c62828" />
                  <Bar dataKey="free" name="Free" stackId="a" fill="#2e7d32" />
                </BarChart>
              </ResponsiveContainer>
            </Box>
            <TableContainer>
              <Table size="small" aria-label="Occupancy history table" data-testid="history-table">
                <TableHead>
                  <TableRow><TableCell>Date</TableCell><TableCell align="right">Occupied</TableCell><TableCell align="right">Free</TableCell></TableRow>
                </TableHead>
                <TableBody>
                  {data.history.map((h) => (
                    <TableRow key={h.date}>
                      <TableCell>{h.date}</TableCell>
                      <TableCell align="right">{h.occupied}</TableCell>
                      <TableCell align="right">{h.free}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" component="h3" gutterBottom>Stock by product</Typography>
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow><TableCell>Product</TableCell><TableCell align="right">Pallets</TableCell><TableCell align="right">Units</TableCell></TableRow></TableHead>
                <TableBody>
                  {data.by_product.map((p) => (
                    <TableRow key={p.product_name}><TableCell>{p.product_name}</TableCell><TableCell align="right">{p.pallets}</TableCell><TableCell align="right">{p.units}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" component="h3" gutterBottom>Pallets in warehouse</Typography>
            <TableContainer>
              <Table size="small" data-testid="pallet-table">
                <TableHead>
                  <TableRow>
                    <TableCell>Location</TableCell><TableCell>Pallet</TableCell><TableCell>Barcode</TableCell>
                    <TableCell>Product</TableCell><TableCell align="right">Qty</TableCell><TableCell>Loaded</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[...data.pallets].sort((a, b) => (a.location ?? "").localeCompare(b.location ?? "")).map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>{p.location}</TableCell><TableCell>{p.pallet_number}</TableCell>
                      <TableCell>{p.barcode}</TableCell><TableCell>{p.product_name}</TableCell>
                      <TableCell align="right">{p.quantity}</TableCell><TableCell>{formatDateTime(p.loaded_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" component="h3" gutterBottom>Recent operations</Typography>
            <TableContainer>
              <Table size="small" data-testid="operations-table">
                <TableHead>
                  <TableRow><TableCell>When</TableCell><TableCell>Action</TableCell><TableCell>Location</TableCell><TableCell>Pallet</TableCell><TableCell>By</TableCell></TableRow>
                </TableHead>
                <TableBody>
                  {data.recent_operations.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell>{formatDateTime(o.created_at)}</TableCell>
                      <TableCell sx={{ textTransform: "capitalize" }}>{o.action}</TableCell>
                      <TableCell>{o.location}</TableCell><TableCell>{o.pallet_number}</TableCell><TableCell>{o.performed_by ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </>
      )}
    </Stack>
  );
}
