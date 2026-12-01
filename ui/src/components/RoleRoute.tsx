import { Alert, CircularProgress, Box } from "@mui/material";
import { Navigate, Outlet } from "react-router-dom";
import type { Role } from "../api/types";
import { useAuth } from "../auth/AuthContext";

interface Props {
  roles?: Role[];
}

/** Requires login and, optionally, one of the listed roles. */
export default function RoleRoute({ roles }: Props) {
  const { user, loading, hasRole } = useAuth();
  if (loading) {
    return (
      <Box sx={{ display: "grid", placeItems: "center", minHeight: "50vh" }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !hasRole(...roles)) {
    return (
      <Alert severity="error" data-testid="not-authorised" sx={{ m: 2 }}>
        You do not have permission to view this page.
      </Alert>
    );
  }
  return <Outlet />;
}
