import PersonAddIcon from "@mui/icons-material/PersonAdd";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Role, User } from "../api/types";
import { useAuth } from "../auth/AuthContext";

type Assignable = Exclude<Role, "admin">;
const ASSIGNABLE: Assignable[] = ["technician", "auditor"];

function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    const first = Object.values(err.fieldErrors)[0]?.[0];
    return first ?? err.message;
  }
  return "Unexpected error.";
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [resetUser, setResetUser] = useState<User | null>(null);

  const reload = useCallback(async () => {
    try {
      setUsers(await api.listUsers());
    } catch (err) {
      setError(errorText(err));
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const act = async (fn: () => Promise<unknown>, message: string) => {
    setError(null);
    try {
      await fn();
      setNotice(message);
      await reload();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography variant="h5" component="h2">User administration</Typography>
        <Button variant="contained" startIcon={<PersonAddIcon />} onClick={() => setCreateOpen(true)} data-testid="open-create-user">
          Create user
        </Button>
      </Stack>
      {error && <Alert severity="error" role="alert" data-testid="users-error">{error}</Alert>}
      {notice && <Alert severity="success" role="status" onClose={() => setNotice(null)} data-testid="users-notice">{notice}</Alert>}
      <Paper variant="outlined">
        <TableContainer>
          <Table size="small" data-testid="users-table">
            <TableHead>
              <TableRow><TableCell>Username</TableCell><TableCell>Role</TableCell><TableCell>Access</TableCell><TableCell align="right">Actions</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {users.map((u) => {
                const locked = u.role === "admin" || u.id === me?.id;
                return (
                  <TableRow key={u.id} data-testid={`user-row-${u.username}`}>
                    <TableCell>{u.username}</TableCell>
                    <TableCell>
                      {locked ? u.role : (
                        <TextField select size="small" value={u.role} variant="standard"
                          onChange={(e) => void act(() => api.updateUser(u.id, { role: e.target.value as Role }), `Role updated for ${u.username}.`)}
                          inputProps={{ "aria-label": `Role for ${u.username}` }}>
                          {ASSIGNABLE.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
                        </TextField>
                      )}
                    </TableCell>
                    <TableCell>{u.is_active ? "Active" : "Removed"}</TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap" useFlexGap>
                        <Button size="small" disabled={locked} onClick={() => setResetUser(u)}>Reset password</Button>
                        {u.is_active ? (
                          <Button size="small" color="error" disabled={locked}
                            onClick={() => void act(() => api.removeUser(u.id), `Access removed for ${u.username}.`)}>
                            Remove access
                          </Button>
                        ) : (
                          <Button size="small" disabled={locked}
                            onClick={() => void act(() => api.updateUser(u.id, { is_active: true }), `Access restored for ${u.username}.`)}>
                            Restore
                          </Button>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <CreateUserDialog open={createOpen} onClose={() => setCreateOpen(false)}
        onCreated={(name) => { setCreateOpen(false); setNotice(`User ${name} created.`); void reload(); }} />
      <ResetPasswordDialog user={resetUser} onClose={() => setResetUser(null)}
        onDone={(name) => { setResetUser(null); setNotice(`Password reset for ${name}.`); }} />
    </Stack>
  );
}

function CreateUserDialog(props: { open: boolean; onClose: () => void; onCreated: (name: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Assignable>("technician");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (props.open) { setUsername(""); setPassword(""); setRole("technician"); setError(null); }
  }, [props.open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createUser(username.trim(), password, role);
      props.onCreated(created.username);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Dialog open={props.open} onClose={props.onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>Create user</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {error && <Alert severity="error" role="alert" data-testid="create-user-error">{error}</Alert>}
            <TextField label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required inputProps={{ "data-testid": "new-username" }} />
            <TextField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
              helperText="At least 12 characters." inputProps={{ "data-testid": "new-password" }} />
            <TextField select label="Role" value={role} onChange={(e) => setRole(e.target.value as Assignable)}
              SelectProps={{ native: true }} inputProps={{ "data-testid": "new-role" }}>
              {ASSIGNABLE.map((r) => <option key={r} value={r}>{r}</option>)}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={props.onClose}>Cancel</Button>
          <Button type="submit" variant="contained" data-testid="create-user-submit">Create</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function ResetPasswordDialog(props: { user: User | null; onClose: () => void; onDone: (name: string) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setPassword(""); setError(null); }, [props.user]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!props.user) return;
    try {
      await api.updateUser(props.user.id, { password });
      props.onDone(props.user.username);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Dialog open={Boolean(props.user)} onClose={props.onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>Reset password for {props.user?.username}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {error && <Alert severity="error" role="alert">{error}</Alert>}
            <TextField label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              required helperText="At least 12 characters. The user is signed out everywhere." />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={props.onClose}>Cancel</Button>
          <Button type="submit" variant="contained">Reset</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
