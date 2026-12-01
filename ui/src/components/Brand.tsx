import { Box, Typography } from "@mui/material";

export const BRAND_NAME = "SwaRaj Warehouse";

interface Props {
  size?: number;
  variant?: "h5" | "h6";
  /** Render the text as the page's h1. */
  asHeading?: boolean;
}

/** Logo mark plus the brand name. The image is decorative; the text names it. */
export default function Brand({ size = 32, variant = "h6", asHeading = true }: Props) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
      <Box component="img" src="/logo.svg" alt="" width={size} height={size} sx={{ display: "block" }} />
      <Typography variant={variant} component={asHeading ? "h1" : "span"} sx={{ fontWeight: 700 }}>
        {BRAND_NAME}
      </Typography>
    </Box>
  );
}
