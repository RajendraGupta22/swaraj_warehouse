import LogoutIcon from "@mui/icons-material/Logout";
import {
  AppBar, Box, Button, Chip, Container, Tab, Tabs, Toolbar,
} from "@mui/material";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Brand from "./Brand";

interface NavItem {
  label: string;
  to: string;
  visible: boolean;
}

export default function Layout() {
  const { user, logout, hasRole } = useAuth();
  const { pathname } = useLocation();
  const items: NavItem[] = [
    { label: "Map", to: "/", visible: true },
    { label: "Shuttle", to: "/shuttle", visible: true },
    { label: "Dashboard", to: "/dashboard", visible: hasRole("admin", "auditor") },
    { label: "Users", to: "/users", visible: hasRole("admin") },
  ];
  const visible = items.filter((item) => item.visible);
  const current = visible.find((i) => i.to === pathname)?.to ?? false;

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <AppBar position="static" color="primary" elevation={1}>
        <Toolbar sx={{ gap: 1, flexWrap: "wrap" }}>
          <Box sx={{ flexGrow: 1 }}>
            <Brand />
          </Box>
          <Chip
            label={`${user?.username} · ${user?.role}`}
            size="small"
            data-testid="current-user"
            sx={{ bgcolor: "rgba(255,255,255,0.18)", color: "inherit" }}
          />
          <Button color="inherit" startIcon={<LogoutIcon />} onClick={() => void logout()}>
            Log out
          </Button>
        </Toolbar>
        <Tabs
          value={current}
          variant="scrollable"
          scrollButtons="auto"
          textColor="inherit"
          indicatorColor="secondary"
          aria-label="Main navigation"
        >
          {visible.map((item) => (
            <Tab key={item.to} value={item.to} label={item.label} component={Link} to={item.to} />
          ))}
        </Tabs>
      </AppBar>
      <Container maxWidth="lg" sx={{ py: { xs: 2, sm: 3 }, px: { xs: 1.5, sm: 3 } }}>
        <Outlet />
      </Container>
    </Box>
  );
}
