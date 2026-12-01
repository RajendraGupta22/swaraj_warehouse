import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 3000);

// The evaluator may supply VITE_API_BASE_URL or REACT_APP_API_BASE_URL;
// both prefixes are exposed to the client (see src/config.ts).
export default defineConfig({
  plugins: [react()],
  envPrefix: ["VITE_", "REACT_APP_"],
  server: { host, port, strictPort: true },
  preview: { host, port, strictPort: true },
});
