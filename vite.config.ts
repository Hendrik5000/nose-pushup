// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { clientChunks } from "./scripts/vite-client-chunks";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    // The profile implementation is imported by profile.tsx, not a route itself.
    router: { routeFileIgnorePattern: "^profile-page-impl\\.tsx$" },
  },
  vite: {
    plugins: [mcpPlugin(), clientChunks()],
    optimizeDeps: {
      // The development server finds these late, then reloads every open page. Prepared at the
      // start, nobody loses what they were typing, and no browser test loses its page.
      include: [
        "@tanstack/history",
        "@tanstack/router-core",
        "@tanstack/router-core/isServer",
        "@tanstack/router-core/ssr/client",
        "@tanstack/router-core/ssr/server",
        "h3-v2",
        "seroval",
      ],
    },
    server: {
      port: 5000,
      host: "0.0.0.0",
      allowedHosts: true,
    },
  },
});
