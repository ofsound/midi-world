import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import path from "node:path";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    alias: {
      "@juce": path.resolve(directory, "../JUCE/modules/juce_gui_extra/native/javascript"),
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    cors: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      onwarn(warning, warn) {
        const isJuceInteropEval = warning.code === "EVAL" &&
          warning.id?.includes("juce_gui_extra/native/javascript/check_native_interop.js");
        if (!isJuceInteropEval) warn(warning);
      },
    },
  },
});
