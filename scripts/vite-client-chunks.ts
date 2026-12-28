import type { Plugin } from "vite";

const MODULE = "virtual:alo-client-chunks";

/**
 * How Alo's code is divided into browser files:
 * - All icons share one file. Split up, every page fetched about 60 files of 200 bytes each,
 *   which together weighed twice as much as one file with every icon Alo uses.
 * - The server learns which files each browser file needs, so a page can ask for all of them at
 *   once (src/lib/start-script.ts). TanStack Start lists only a page's own file and its direct
 *   imports; the rest would be found one after another. Empty in the browser and in dev.
 */
export function clientChunks(): Plugin {
  const imports: Record<string, string[]> = {};
  return {
    name: "alo-client-chunks",
    // One instance for the browser and the server build; the browser build runs first.
    sharedDuringBuild: true,
    configEnvironment(name) {
      if (name !== "client") return;
      const icons = {
        name: "icons",
        test: /node_modules[\\/]lucide-react[\\/]/,
        // React belongs to the start, not to the icons.
        includeDependenciesRecursively: false,
      };
      return { build: { rolldownOptions: { output: { codeSplitting: { groups: [icons] } } } } };
    },
    resolveId: (id) => (id === MODULE ? `\0${MODULE}` : undefined),
    load(id) {
      if (id !== `\0${MODULE}`) return;
      return `export default ${JSON.stringify(this.environment.name === "client" ? {} : imports)}`;
    },
    // Not earlier: Vite still removes script files that only stood for a stylesheet.
    writeBundle(_options, bundle) {
      if (this.environment.name !== "client") return;
      const { base } = this.environment.config;
      for (const file of Object.values(bundle))
        if (file.type === "chunk")
          imports[base + file.fileName] = file.imports
            .filter((name) => bundle[name]?.type === "chunk")
            .map((name) => base + name);
    },
  };
}
