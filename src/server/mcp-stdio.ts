// MCP over stdio: `npm run mcp`. Runs the engine in-process, or forwards to a deployed API when
// LANDPLAN_API_URL is set (e.g. https://your-app.vercel.app/v1), so saved projects are the web app's.
// Env: LANDPLAN_API_URL, LANDPLAN_API_KEY (sent as x-api-key), and the API's own DATABASE_URL / API_KEYS.
import './mcp-console';
import { createInterface } from 'node:readline';
import { handleRpcPayload, type ApiCall } from './mcp';
import { inProcess } from './routes';

const key = process.env.LANDPLAN_API_KEY;
const base = process.env.LANDPLAN_API_URL?.replace(/\/+$/, '');

const remote: ApiCall = async (method, path, body, query) => {
  const url = `${base}${path}${query ? `?${new URLSearchParams(query)}` : ''}`;
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json', ...(key ? { 'x-api-key': key } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const contentType = res.headers.get('content-type') ?? '';
  const text = await res.text();
  return /json/.test(contentType) && text
    ? { status: res.status, json: JSON.parse(text), contentType }
    : { status: res.status, text, contentType };
};

const call: ApiCall = base ? remote : inProcess({ headers: key ? { 'x-api-key': key } : {}, ip: 'stdio' });
const write = (o: object) => process.stdout.write(`${JSON.stringify(o)}\n`);

let pending = 0;
let closed = false;
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg: unknown;
  try {
    msg = JSON.parse(line);
  } catch {
    write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  pending++;
  void handleRpcPayload(call, msg)
    .then((out) => out && write(out))
    .catch((e) => console.error(e))
    .finally(() => {
      pending--;
      if (closed && !pending) process.exit(0);
    });
});
rl.on('close', () => {
  closed = true;
  if (!pending) process.exit(0);
});
console.error(`LandPlan MCP server on stdio (${base ? `forwarding to ${base}` : 'in-process engine'})`);
