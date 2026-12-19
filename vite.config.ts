import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Two distributions from one source:
//   npm run build              web: modular JS, content-hashed and independently cached assets
//   npm run build:standalone   standalone: one self-contained HTML file (offline/desktop)
export default defineConfig(({ mode }) => {
  const standalone = mode === "standalone";
  return {
    plugins: [react(), tailwindcss(), ...(standalone ? [viteSingleFile()] : [])],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
        // Art is a file URL in the web build and an inlined data URI when standalone.
        "virtual:media": path.resolve(
          __dirname,
          standalone ? "src/art/media.standalone.ts" : "src/art/media.web.ts",
        ),
      },
    },
    build: {
      outDir: standalone ? "dist-standalone" : "dist",
      ...(standalone
        ? {}
        : {
            rollupOptions: {
              output: {
                // Vendor code changes rarely; keeping it in stable chunks means a
                // gameplay update never invalidates three.js or React.
                manualChunks(id: string) {
                  if (id.includes("node_modules/three")) return "three";
                  if (id.includes("node_modules/react") || id.includes("node_modules/scheduler"))
                    return "react";
                  if (id.includes("node_modules")) return "vendor";
                },
              },
            },
          }),
    },
  };
});
