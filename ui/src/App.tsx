import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import RoleRoute from "./components/RoleRoute";
import DashboardPage from "./pages/DashboardPage";
import LoginPage from "./pages/LoginPage";
import MapPage from "./pages/MapPage";
import ShuttlePage from "./pages/ShuttlePage";
import UsersPage from "./pages/UsersPage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RoleRoute />}>
        <Route element={<Layout />}>
          <Route index element={<MapPage />} />
          <Route path="shuttle" element={<ShuttlePage />} />
          <Route element={<RoleRoute roles={["admin", "auditor"]} />}>
            <Route path="dashboard" element={<DashboardPage />} />
          </Route>
          <Route element={<RoleRoute roles={["admin"]} />}>
            <Route path="users" element={<UsersPage />} />
          </Route>
          <Route path="*" element={<MapPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
