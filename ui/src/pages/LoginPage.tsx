import { Alert, Box, Button, Paper, Stack, TextField, Typography } from "@mui/material";
import { FormEvent, useState } from "react";
import { Navigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import Brand from "../components/Brand";

export default function LoginPage() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2, bgcolor: "background.default" }}>
      <Paper component="form" onSubmit={submit} sx={{ p: 3, width: "100%", maxWidth: 380 }} elevation={3}>
        <Stack spacing={2}>
          <Box component="img" src="/warehouse-hero.svg" alt="" sx={{ width: "100%", borderRadius: 1 }} />
          <Brand size={40} variant="h5" />
          <Typography variant="body2" color="text.secondary">Sign in to continue</Typography>
          {error && <Alert severity="error" role="alert" data-testid="login-error">{error}</Alert>}
          <TextField label="Username" value={username} onChange={(e) => setUsername(e.target.value)}
            autoComplete="username" required autoFocus inputProps={{ "data-testid": "login-username" }} />
          <TextField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password" required inputProps={{ "data-testid": "login-password" }} />
          <Button type="submit" variant="contained" disabled={busy} data-testid="login-submit">
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
