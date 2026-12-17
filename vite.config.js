import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://v2.tauri.app/start/frontend/vite/
// - porta fixa: o Tauri espera o dev server sempre no mesmo endereço
//   (build.devUrl no src-tauri/tauri.conf.json);
// - TAURI_ENV_* liberadas para o front saber a plataforma, se precisar;
// - sem limpar o terminal, para os erros do Rust aparecerem no `tauri dev`.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    hmr: {
      port: 3000,
    },
    watch: {
      // O Rust recompila sozinho; o Vite não precisa vigiar src-tauri.
      ignored: ["**/src-tauri/**"],
    },
  },
});
