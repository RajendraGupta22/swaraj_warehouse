import ErrorIcon from "@mui/icons-material/Cancel";
import CheckIcon from "@mui/icons-material/CheckCircle";
import SwapIcon from "@mui/icons-material/SwapHoriz";
import { Box, ButtonBase, Chip, Stack, Typography } from "@mui/material";
import type { Cell } from "../api/types";

const COLUMNS = ["A", "B", "C", "D", "E"];

const STYLES = {
  free: { bg: "#e8f5e9", border: "#2e7d32", fg: "#1b5e20", label: "Free" },
  occupied: { bg: "#ffebee", border: "#c62828", fg: "#b71c1c", label: "Occupied" },
  transfer: { bg: "#e3f2fd", border: "#1565c0", fg: "#0d47a1", label: "Transfer" },
} as const;

interface Props {
  cells: Cell[];
  onSelect: (cell: Cell) => void;
}

export function Legend() {
  return (
    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" aria-label="Legend" data-testid="legend">
      <Chip icon={<CheckIcon />} label="Free storage" variant="outlined"
        sx={{ borderColor: STYLES.free.border, color: STYLES.free.fg, "& .MuiChip-icon": { color: STYLES.free.border } }} />
      <Chip icon={<ErrorIcon />} label="Occupied storage" variant="outlined"
        sx={{ borderColor: STYLES.occupied.border, color: STYLES.occupied.fg, "& .MuiChip-icon": { color: STYLES.occupied.border } }} />
      <Chip icon={<SwapIcon />} label="A1 transfer point" variant="outlined"
        sx={{ borderColor: STYLES.transfer.border, color: STYLES.transfer.fg, "& .MuiChip-icon": { color: STYLES.transfer.border } }} />
    </Stack>
  );
}

export default function WarehouseMap({ cells, onSelect }: Props) {
  return (
    <Box sx={{ maxWidth: 560, mx: "auto" }}>
      <Box sx={{ display: "grid", gridTemplateColumns: "20px repeat(5, 1fr)", gap: { xs: 0.5, sm: 1 } }}>
        <span />
        {COLUMNS.map((c) => (
          <Typography key={c} align="center" variant="caption" fontWeight={700}>{c}</Typography>
        ))}
        {[1, 2, 3, 4, 5].map((row) => (
          <Box key={row} sx={{ display: "contents" }}>
            <Typography variant="caption" fontWeight={700} sx={{ alignSelf: "center" }}>{row}</Typography>
            {cells.slice((row - 1) * 5, row * 5).map((cell) => {
              const s = STYLES[cell.state];
              const Icon = cell.state === "free" ? CheckIcon : cell.state === "occupied" ? ErrorIcon : SwapIcon;
              const clickable = cell.state !== "transfer";
              return (
                <ButtonBase
                  key={cell.code}
                  data-testid={`cell-${cell.code}`}
                  data-state={cell.state}
                  disabled={!clickable}
                  onClick={() => onSelect(cell)}
                  aria-label={`${cell.code} ${s.label}${cell.pallet ? ` pallet ${cell.pallet.pallet_number}` : ""}`}
                  sx={{
                    aspectRatio: "1 / 1", flexDirection: "column", borderRadius: 1.5,
                    border: `2px ${cell.state === "transfer" ? "dashed" : "solid"} ${s.border}`,
                    bgcolor: s.bg, color: s.fg, p: 0.25, overflow: "hidden", minWidth: 0,
                    "&.Mui-disabled": { opacity: 1, color: s.fg },
                  }}
                >
                  <Typography fontWeight={700} sx={{ fontSize: { xs: 13, sm: 18 }, lineHeight: 1.1 }}>
                    {cell.code}
                  </Typography>
                  <Icon sx={{ fontSize: { xs: 14, sm: 20 } }} />
                  <Typography sx={{ fontSize: { xs: 9, sm: 12 }, lineHeight: 1.1 }}>{s.label}</Typography>
                  {cell.pallet && (
                    <Typography noWrap sx={{ fontSize: { xs: 8, sm: 11 }, maxWidth: "100%" }}>
                      {cell.pallet.pallet_number}
                    </Typography>
                  )}
                </ButtonBase>
              );
            })}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
