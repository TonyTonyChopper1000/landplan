// Bundle and run the MCP stdio server (`npm run mcp`). Build output goes to stderr only: stdout is JSON-RPC.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const outfile = `${root}node_modules/.tmp/mcp-stdio.mjs`;
await build({ entryPoints: [`${root}src/server/mcp-stdio.ts`], absWorkingDir: root, bundle: true, platform: 'node', target: 'node22', format: 'esm', outfile, tsconfig: `${root}tsconfig.server.json`, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }, logLevel: 'error' });
await import(new URL(`file://${outfile}`).href);
