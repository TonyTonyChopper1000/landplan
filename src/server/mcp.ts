// Model Context Protocol server: the same engine the web app and /v1 use, exposed as tools an AI agent
// can call. Every tool goes through the /v1 route handler (same validation, auth, caching and maths), so an
// agent and a person get identical numbers. Transports: Streamable HTTP at POST /v1/mcp (stateless,
// JSON responses) and stdio (`npm run mcp`, see src/server/mcp-stdio.ts).
import { z } from 'zod';
import { RULES, RULES_VERSION } from '../rules/regulations';
import { ParamsInputSchema } from '../schemas';

export const MCP_SERVER_INFO = { name: 'landplan-studio', title: 'LandPlan Studio', version: '2.0.0' };
export const MCP_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

/** A call into the /v1 API: in-process (route handler) or over HTTP (remote deployment). */
export type ApiCall = (
  method: string,
  path: string,
  body?: unknown,
  query?: Record<string, string>,
) => Promise<ApiResponse>;
export type ApiResponse = { status: number; json?: unknown; text?: string; contentType?: string };

type JsonRpcId = string | number | null;
type JsonRpcMessage = { jsonrpc?: string; id?: JsonRpcId; method?: string; params?: Record<string, unknown> };
type ToolResult = {
  content: { type: 'text'; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

const INSTRUCTIONS = [
  'LandPlan Studio generates plotted-layout and gated-community yield studies for Telangana (HMDA, DTCP, municipalities under GO Ms 105) and Andhra Pradesh.',
  'Typical flow: import_parcel (optional) -> generate_layout or optimize_layout -> get_plot_schedule / export_layout -> save to a project with create_project or save_scenario.',
  '`params` is any subset of the engine parameters; it is deep-merged onto the GO 105 defaults. Common keys: site.acres, site.preset (rect|tri|trap|L|irr), site.authority (HMDA|DTCP|MUNICIPAL|...), site.projectType (plots|villas|farm|apartments), site.polygon, plots.sizes, plots.depthFt, roads.frontage, open.total, money.baseRate. Read the landplan://schema/params resource for the full schema.',
  'Every result carries a provenance block (engine and rules versions, input hash, seed). Results are yield studies only, not submission drawings: rules change by GO, so cite rule ids and ask the user to verify them.',
].join(' ');

const Engine = z
  .enum(['v1', 'v2'])
  .default('v2')
  .describe('v2 = rule-aware engine starting from the GO 105 preset (default); v1 = parity mode');
const Params = ParamsInputSchema.default({}).describe(
  'Any subset of the engine parameters, deep-merged onto the defaults. See resource landplan://schema/params.',
);

const TOOLS = {
  get_server_info: {
    title: 'Server info',
    description:
      'Engine version, rules version and storage mode (memory or postgres) of this LandPlan server.',
    input: z.object({}),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  list_rules: {
    title: 'List regulation rules',
    description:
      'The rule library the checks are run against: id, title, GO / clause reference, value, status (in-force, verify, conflict) and source. Filter by authority, category or a text query. Use the ids to explain why a check passed or failed.',
    input: z.object({
      authority: z
        .string()
        .optional()
        .describe(
          'HMDA, DTCP, MUNICIPAL, CUSTOM, or another authority id; returns only rules that apply to it',
        ),
      category: z.string().optional().describe('e.g. Roads, Open space, Plots, Utilities & SI'),
      query: z.string().optional().describe('Case-insensitive text match on id, title, reference or summary'),
    }),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  import_parcel: {
    title: 'Import a parcel boundary',
    description:
      'Clean and reconcile a land boundary from GeoJSON, KML, DXF, a bearings-and-distances traverse, or bearings CSV. Returns the polygon in local metres (pass it as params.site.polygon with params.site.source = "import"), its area, misclosure and the difference from the record (title) area.',
    input: z.object({
      kind: z.enum(['geojson', 'kml', 'dxf', 'bearings', 'bearings-csv']),
      data: z.unknown().optional().describe('GeoJSON object (kind = geojson)'),
      text: z.string().optional().describe('KML or DXF text (kind = kml | dxf)'),
      rows: z
        .array(z.object({ bearing: z.number().min(0).max(360), distance: z.number().positive() }))
        .optional()
        .describe('Traverse legs in degrees and metres (kind = bearings)'),
      csv: z.string().optional().describe('"bearing,distance" lines (kind = bearings-csv)'),
      recordAcres: z.number().min(0).optional().describe('Record area from title documents: acres part'),
      recordGuntas: z.number().min(0).optional().describe('Record area: guntas part (40 guntas = 1 acre)'),
      tolerancePct: z.number().min(0).max(100).optional(),
    }),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  generate_layout: {
    title: 'Generate a layout',
    description:
      'Generate one layout (roads, blocks, plots, open space, utilities, social infrastructure) and check it against the cited rules. Returns KPIs (plot count, saleable %, revenue, margin, IRR, NPV), the area statement, road runs, and every check that did not pass, with rule ids. detail = "full" adds GeoJSON features and the cash flow.',
    input: z.object({
      params: Params,
      engine: Engine,
      optimizeGrid: z
        .boolean()
        .default(false)
        .describe('Search grid angle and offsets for the best yield first (slower)'),
      seed: z.number().int().min(0).default(1),
      crs: z
        .enum(['local', 'wgs84'])
        .default('local')
        .describe('Coordinate system for detail = "full" geometry'),
      detail: z.enum(['summary', 'full']).default('summary'),
    }),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  optimize_layout: {
    title: 'Optimize a layout',
    description:
      "Search many layouts for the best trade-off of saleable area, plot count and rule compliance. Returns up to 5 diverse top layouts (summaries, with the params that produced each) and how many candidates were evaluated. Pass a top layout's params to generate_layout or save_scenario to keep it.",
    input: z.object({
      params: Params,
      engine: Engine,
      seed: z.number().int().min(0).default(1),
      budgetMs: z
        .number()
        .int()
        .min(200)
        .max(55000)
        .default(8000)
        .describe('Search time budget in milliseconds'),
      maxCandidates: z.number().int().min(10).max(5000).default(1500),
      weights: z.object({ alpha: z.number(), beta: z.number(), gamma: z.number() }).partial().default({}),
      top: z.number().int().min(1).max(5).default(3).describe('How many top layouts to return'),
    }),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  get_plot_schedule: {
    title: 'Plot schedule',
    description:
      'Plot-by-plot schedule (number, nominal and actual size, dimensions, facing, corner, irregular, mortgaged, price) for params or a saved scenario.',
    input: z.object({
      params: ParamsInputSchema.optional().describe('Engine params (omit when scenarioId is given)'),
      scenarioId: z.string().optional().describe('A saved scenario id'),
      limit: z.number().int().min(1).max(5000).default(500).describe('Maximum rows returned'),
    }),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  export_layout: {
    title: 'Export a layout',
    description:
      'Export the layout for params or a saved scenario as SVG (plan drawing), DXF (CAD), GeoJSON (WGS84) or CSV (plot schedule). Returns the file text.',
    input: z.object({
      format: z.enum(['svg', 'dxf', 'geojson', 'csv']),
      params: ParamsInputSchema.optional(),
      scenarioId: z.string().optional(),
    }),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  list_projects: {
    title: 'List projects',
    description: 'Saved projects (id, name, type, active scenario, summary).',
    input: z.object({}),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  get_project: {
    title: 'Get a project',
    description:
      "A project with its scenarios. includeParams = true also returns each scenario's full params.",
    input: z.object({ projectId: z.string(), includeParams: z.boolean().default(false) }),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  create_project: {
    title: 'Create a project',
    description:
      'Create a project, optionally with its first scenario. The project appears in the LandPlan web app.',
    input: z.object({
      name: z.string().min(1).max(200),
      type: z.enum(['plots', 'villas', 'farm', 'apartments']).default('plots'),
      details: z
        .record(z.string(), z.unknown())
        .default({})
        .describe('Free-form metadata, e.g. { location, surveyNos, client }'),
      scenario: z
        .object({ name: z.string().max(200).default('Base case'), params: ParamsInputSchema.default({}) })
        .optional(),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  save_scenario: {
    title: 'Save a scenario',
    description:
      "Add a scenario to a project, or update one when scenarioId is given. params replaces the scenario's params (deep-merged onto the defaults).",
    input: z.object({
      projectId: z.string(),
      scenarioId: z
        .string()
        .regex(/^[\w-]{1,64}$/)
        .optional(),
      name: z.string().max(200).optional(),
      params: ParamsInputSchema.optional(),
      makeActive: z.boolean().default(false).describe("Also make it the project's active scenario"),
    }),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  delete_project: {
    title: 'Delete a project',
    description: 'Permanently delete a project and all its scenarios. Confirm with the user first.',
    input: z.object({ projectId: z.string() }),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
} satisfies Record<
  string,
  { title: string; description: string; input: z.ZodObject; annotations: Record<string, boolean> }
>;

type ToolName = keyof typeof TOOLS;

const inputSchema = (s: z.ZodType) => {
  const { $schema: _drop, ...rest } = z.toJSONSchema(s, { unrepresentable: 'any', io: 'input' }) as Record<
    string,
    unknown
  >;
  void _drop;
  return rest;
};

let toolList: object[] | null = null;
export function listTools(): object[] {
  toolList ??= Object.entries(TOOLS).map(([name, t]) => ({
    name,
    title: t.title,
    description: t.description,
    inputSchema: inputSchema(t.input),
    annotations: { title: t.title, ...t.annotations },
  }));
  return toolList;
}

const RESOURCES = [
  {
    uri: 'landplan://schema/params',
    name: 'params-schema',
    title: 'Engine params JSON Schema',
    description: 'Every engine parameter, its type and limits.',
    mimeType: 'application/schema+json',
  },
  {
    uri: 'landplan://rules',
    name: 'rules',
    title: 'Rule library',
    description: `Regulation rules, version ${RULES_VERSION}.`,
    mimeType: 'application/json',
  },
];

/** Raised for a failed API call; reported to the agent as a tool error, not a protocol error. */
class ToolError extends Error {
  constructor(public problem: unknown) {
    super(
      typeof problem === 'object' && problem && 'detail' in problem
        ? String((problem as { detail?: unknown }).detail ?? (problem as { title?: unknown }).title)
        : String(problem),
    );
  }
}

const ok = (r: ApiResponse) => {
  if (r.status >= 400) throw new ToolError(r.json ?? { status: r.status, detail: r.text });
  return r;
};

type Check = {
  id: string;
  ruleId: string;
  ruleIds: string[];
  status: string;
  measured: string;
  required: string;
  message: string;
  title?: string;
  verify?: boolean;
};
type LayoutResult = {
  engineVersion: string;
  mode: string;
  seed: number;
  inputHash: string;
  kpis: Record<string, unknown>;
  areaStatement: unknown[];
  roadRuns: unknown[];
  checks: Check[];
  diagnostics: { warnings: string[] };
  params?: { grid?: unknown; site?: { acres?: number; authority?: string; projectType?: string } };
  features?: unknown;
  finance?: unknown;
  crs?: unknown;
  evaluation?: unknown;
};

const provenance = (r: LayoutResult, tool: string) => ({
  tool,
  via: 'mcp',
  engineVersion: r.engineVersion,
  rulesVersion: RULES_VERSION,
  mode: r.mode,
  seed: r.seed,
  inputHash: r.inputHash,
});

function checkSummary(checks: Check[]) {
  const counts: Record<string, number> = {};
  for (const c of checks) counts[c.status] = (counts[c.status] ?? 0) + 1;
  const issues = checks
    .filter((c) => c.status !== 'pass' && c.status !== 'na')
    .map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      ruleIds: c.ruleIds,
      measured: c.measured,
      required: c.required,
      message: c.message,
      verify: c.verify || undefined,
    }));
  return { counts, issues };
}

function summarize(r: LayoutResult, tool: string, detail: 'summary' | 'full' = 'summary') {
  const base = {
    site: {
      acres: r.params?.site?.acres,
      authority: r.params?.site?.authority,
      projectType: r.params?.site?.projectType,
    },
    kpis: r.kpis,
    areaStatement: r.areaStatement,
    roadRuns: r.roadRuns,
    checks: checkSummary(r.checks),
    grid: r.params?.grid,
    warnings: r.diagnostics?.warnings ?? [],
    ...(r.evaluation ? { evaluation: r.evaluation } : {}),
    provenance: provenance(r, tool),
    note: 'Yield study only, not a submission drawing.',
  };
  return detail === 'full'
    ? {
        ...base,
        checks: { ...base.checks, all: r.checks },
        crs: r.crs,
        features: r.features,
        finance: r.finance,
        params: r.params,
      }
    : base;
}

function parseCsv(text: string) {
  const lines = text.split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  const [head, ...rows] = lines;
  const keys = head.split(',').map((k) =>
    k
      .trim()
      .replace(/\s+(\w)/g, (_m, c: string) => c.toUpperCase())
      .replace(/^\w/, (c) => c.toLowerCase()),
  );
  return rows.map((row) => {
    const cells = row.split(',');
    const o: Record<string, string | number | boolean> = {};
    keys.forEach((k, i) => {
      const v = cells[i] ?? '';
      o[k] =
        v === 'Y'
          ? true
          : v === ''
            ? false
            : Number.isFinite(Number(v)) && !/^(N|E|S|W|NE|NW|SE|SW)$/.test(v)
              ? Number(v)
              : v;
    });
    return o;
  });
}

const needSource = (a: { params?: unknown; scenarioId?: string }) => {
  if (!a.params && !a.scenarioId)
    throw new ToolError({ title: 'Missing input', detail: 'Give params or scenarioId.' });
};

async function runTool(
  call: ApiCall,
  name: ToolName,
  a: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  switch (name) {
    case 'get_server_info':
      return { ...((ok(await call('GET', '/health')).json as object) ?? {}), server: MCP_SERVER_INFO };
    case 'list_rules': {
      const q = a as z.infer<(typeof TOOLS)['list_rules']['input']>;
      let rules = RULES as unknown as {
        id: string;
        title: string;
        category: string;
        reference: string;
        valueLabel?: string;
        status: string;
        summary: string;
        sourceUrl?: string;
        sourceType?: string;
        authorities: string[];
      }[];
      if (q.authority) {
        const prof = ok(await call('GET', `/rules/profiles/${encodeURIComponent(q.authority)}`)).json as {
          rules: string[];
        };
        const ids = new Set(prof.rules);
        rules = rules.filter((r) => ids.has(r.id));
      }
      if (q.category) rules = rules.filter((r) => r.category.toLowerCase() === q.category!.toLowerCase());
      if (q.query) {
        const s = q.query.toLowerCase();
        rules = rules.filter((r) =>
          [r.id, r.title, r.reference, r.summary].some((x) => x?.toLowerCase().includes(s)),
        );
      }
      return {
        version: RULES_VERSION,
        count: rules.length,
        rules: rules.map((r) => ({
          id: r.id,
          title: r.title,
          category: r.category,
          reference: r.reference,
          value: r.valueLabel,
          status: r.status,
          summary: r.summary,
          source: r.sourceUrl,
          sourceType: r.sourceType,
          authorities: r.authorities,
        })),
      };
    }
    case 'import_parcel': {
      const body = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined));
      return {
        ...((ok(await call('POST', '/parcels/import', body)).json as object) ?? {}),
        next: 'Pass polygon as params.site.polygon with params.site.source = "import".',
      };
    }
    case 'generate_layout': {
      const q = a as z.infer<(typeof TOOLS)['generate_layout']['input']>;
      const r = ok(
        await call(
          'POST',
          '/layouts/generate',
          { params: q.params, engine: q.engine, optimizeGrid: q.optimizeGrid, seed: q.seed },
          q.crs === 'wgs84' ? { crs: 'wgs84' } : undefined,
        ),
      );
      return summarize(r.json as LayoutResult, name, q.detail);
    }
    case 'optimize_layout': {
      const q = a as z.infer<(typeof TOOLS)['optimize_layout']['input']>;
      const { top, ...body } = q;
      const r = ok(await call('POST', '/layouts/optimize', body, { wait: '1' })).json as {
        jobId: string;
        status: string;
        error?: string;
        result: { evaluated: number; elapsedMs?: number; cancelled: boolean; top: LayoutResult[] } | null;
      };
      if (!r.result)
        throw new ToolError({
          title: 'Optimization failed',
          detail: r.error ?? `Job ${r.jobId} ended with status ${r.status}.`,
        });
      return {
        jobId: r.jobId,
        evaluated: r.result.evaluated,
        elapsedMs: r.result.elapsedMs,
        cancelled: r.result.cancelled,
        top: r.result.top
          .slice(0, top)
          .map((t, i) => ({ rank: i + 1, ...summarize(t, name), params: t.params })),
      };
    }
    case 'get_plot_schedule': {
      const q = a as z.infer<(typeof TOOLS)['get_plot_schedule']['input']>;
      needSource(q);
      const r = ok(
        await call('POST', '/exports', { format: 'csv', params: q.params, scenarioId: q.scenarioId }),
      );
      const plots = parseCsv(r.text ?? '');
      return {
        count: plots.length,
        returned: Math.min(plots.length, q.limit),
        truncated: plots.length > q.limit,
        plots: plots.slice(0, q.limit),
        units: { area: 'm2 and sq yd', dimensions: 'm', price: 'INR' },
        rulesVersion: RULES_VERSION,
      };
    }
    case 'export_layout': {
      const q = a as z.infer<(typeof TOOLS)['export_layout']['input']>;
      needSource(q);
      const r = ok(
        await call('POST', '/exports', { format: q.format, params: q.params, scenarioId: q.scenarioId }),
      );
      return {
        format: q.format,
        mimeType: r.contentType,
        bytes: (r.text ?? '').length,
        content: r.text ?? '',
      };
    }
    case 'list_projects':
      return { projects: ok(await call('GET', '/projects')).json };
    case 'get_project': {
      const q = a as z.infer<(typeof TOOLS)['get_project']['input']>;
      return ok(
        await call(
          'GET',
          `/projects/${encodeURIComponent(q.projectId)}`,
          undefined,
          q.includeParams ? { include: 'params' } : undefined,
        ),
      ).json as Record<string, unknown>;
    }
    case 'create_project':
      return ok(await call('POST', '/projects', a)).json as Record<string, unknown>;
    case 'save_scenario': {
      const q = a as z.infer<(typeof TOOLS)['save_scenario']['input']>;
      const pid = encodeURIComponent(q.projectId);
      const body = { name: q.name, params: q.params };
      const sc = q.scenarioId
        ? ok(await call('PUT', `/projects/${pid}/scenarios/${encodeURIComponent(q.scenarioId)}`, body))
        : ok(await call('POST', `/projects/${pid}/scenarios`, body));
      const saved = sc.json as { id: string; params?: unknown };
      if (q.makeActive) ok(await call('PATCH', `/projects/${pid}`, { activeScenario: saved.id }));
      const { params: _p, ...rest } = saved;
      void _p;
      return { ...rest, created: sc.status === 201, active: q.makeActive };
    }
    case 'delete_project': {
      const q = a as z.infer<(typeof TOOLS)['delete_project']['input']>;
      ok(await call('DELETE', `/projects/${encodeURIComponent(q.projectId)}`));
      return { deleted: q.projectId };
    }
  }
}

export async function callTool(call: ApiCall, name: string, args: unknown): Promise<ToolResult> {
  const tool = TOOLS[name as ToolName];
  if (!tool) throw new RpcError(-32602, `Unknown tool: ${name}`);
  const parsed = tool.input.safeParse(args ?? {});
  if (!parsed.success) {
    const errors = parsed.error.issues.map(
      (i) => `${i.path.map(String).join('.') || '(input)'}: ${i.message}`,
    );
    return {
      isError: true,
      content: [{ type: 'text', text: `Invalid arguments for ${name}:\n${errors.join('\n')}` }],
    };
  }
  try {
    const out = await runTool(call, name as ToolName, parsed.data as Record<string, unknown>);
    // Exports return the file itself as the text content; everything else returns JSON.
    if (name === 'export_layout') {
      const { content, ...meta } = out as { content: string };
      return { content: [{ type: 'text', text: content }], structuredContent: meta };
    }
    return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
  } catch (e) {
    const problem =
      e instanceof ToolError
        ? e.problem
        : { title: 'Internal error', detail: e instanceof Error ? e.message : String(e) };
    return { isError: true, content: [{ type: 'text', text: JSON.stringify(problem) }] };
  }
}

class RpcError extends Error {
  constructor(
    public code: number,
    message: string,
  ) {
    super(message);
  }
}

async function readResource(call: ApiCall, uri: string) {
  if (uri === 'landplan://schema/params') {
    const doc = ok(await call('GET', '/openapi.json')).json as {
      components: { schemas: { Params: unknown } };
    };
    return { uri, mimeType: 'application/schema+json', text: JSON.stringify(doc.components.schemas.Params) };
  }
  if (uri === 'landplan://rules')
    return { uri, mimeType: 'application/json', text: JSON.stringify(ok(await call('GET', '/rules')).json) };
  throw new RpcError(-32002, `Resource not found: ${uri}`);
}

/**
 * Handle one JSON-RPC message. Returns the response, or null for a notification (no id).
 * Tools only: no sampling, no subscriptions, no sessions, so the server is stateless.
 */
export async function handleRpc(call: ApiCall, msg: unknown): Promise<object | null> {
  const m = (msg ?? {}) as JsonRpcMessage;
  const isRequest = m.id !== undefined && m.id !== null;
  if (m.jsonrpc !== '2.0' || typeof m.method !== 'string')
    return isRequest || m.id === null
      ? { jsonrpc: '2.0', id: m.id ?? null, error: { code: -32600, message: 'Invalid Request' } }
      : null;
  if (!isRequest) return null; // notifications/initialized, notifications/cancelled, ...
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result });
  try {
    const p = m.params ?? {};
    switch (m.method) {
      case 'initialize': {
        const asked = String(p.protocolVersion ?? '');
        return reply({
          protocolVersion: MCP_PROTOCOL_VERSIONS.includes(asked) ? asked : MCP_PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: MCP_SERVER_INFO,
          instructions: INSTRUCTIONS,
        });
      }
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({ tools: listTools() });
      case 'tools/call':
        return reply(await callTool(call, String(p.name ?? ''), p.arguments));
      case 'resources/list':
        return reply({ resources: RESOURCES });
      case 'resources/templates/list':
        return reply({ resourceTemplates: [] });
      case 'resources/read':
        return reply({ contents: [await readResource(call, String(p.uri ?? ''))] });
      default:
        throw new RpcError(-32601, `Method not found: ${m.method}`);
    }
  } catch (e) {
    const code = e instanceof RpcError ? e.code : -32603;
    return { jsonrpc: '2.0', id: m.id, error: { code, message: e instanceof Error ? e.message : String(e) } };
  }
}

/** Handle a JSON-RPC message or batch; returns null when nothing needs a reply. */
export async function handleRpcPayload(call: ApiCall, payload: unknown): Promise<object | null> {
  if (Array.isArray(payload)) {
    if (!payload.length)
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } };
    const out = (await Promise.all(payload.map((x) => handleRpc(call, x)))).filter(
      (x): x is object => x !== null,
    );
    return out.length ? out : null;
  }
  return handleRpc(call, payload);
}
