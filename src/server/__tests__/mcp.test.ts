import { describe, expect, it } from 'vitest';
import { handle } from '../routes';
import type { Req, Res } from '../http';

let n = 0;
const post = (payload: unknown, headers: Record<string, string> = {}) =>
  handle({
    method: 'POST',
    path: '/mcp',
    query: new URLSearchParams(),
    headers,
    body: payload,
    ip: '127.0.0.1',
  } as Req);
const rpc = async (method: string, params?: unknown) => {
  const r = await post({ jsonrpc: '2.0', id: ++n, method, params });
  expect(r.status).toBe(200);
  return (r as Extract<Res, { json: unknown }>).json as {
    result?: Record<string, unknown>;
    error?: { code: number; message: string };
  };
};
const tool = async (name: string, args: unknown = {}) => {
  const r = (await rpc('tools/call', { name, arguments: args })).result as {
    isError?: boolean;
    content: { text: string }[];
    structuredContent?: Record<string, unknown>;
  };
  return r;
};

describe('MCP /v1/mcp', () => {
  it('initializes, negotiates the protocol version and lists tools with JSON Schemas', async () => {
    const init = (
      await rpc('initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 't', version: '1' },
      })
    ).result!;
    expect(init.protocolVersion).toBe('2025-06-18');
    expect((init.serverInfo as { name: string }).name).toBe('landplan-studio');
    expect((await rpc('initialize', { protocolVersion: '1999-01-01' })).result!.protocolVersion).toBe(
      '2025-11-25',
    );
    const tools = (await rpc('tools/list')).result!.tools as {
      name: string;
      inputSchema: { type: string; $schema?: string };
    }[];
    expect(tools.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        'generate_layout',
        'optimize_layout',
        'import_parcel',
        'list_rules',
        'get_plot_schedule',
        'export_layout',
        'create_project',
        'save_scenario',
      ]),
    );
    for (const t of tools) {
      expect(t.inputSchema.type).toBe('object');
      expect(t.inputSchema.$schema).toBeUndefined();
    }
  });
  it('notifications get 202 with no body; unknown methods and bad messages are JSON-RPC errors', async () => {
    expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
    expect((await rpc('nope')).error?.code).toBe(-32601);
    const bad = (await post({ id: 1, method: 'ping' })) as Extract<Res, { json: unknown }>;
    expect((bad.json as { error: { code: number } }).error.code).toBe(-32600);
    const batch = (await post([
      { jsonrpc: '2.0', id: 'a', method: 'ping' },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
    ])) as Extract<Res, { json: unknown }>;
    expect(batch.json).toEqual([{ jsonrpc: '2.0', id: 'a', result: {} }]);
  });
  it('generate_layout matches /v1/layouts/generate and carries provenance and rule-cited issues', async () => {
    const r = await tool('generate_layout', { params: { site: { acres: 12 } } });
    expect(r.isError).toBeFalsy();
    const s = r.structuredContent as {
      kpis: { plots: number };
      checks: { counts: Record<string, number>; issues: { ruleIds: string[] }[] };
      provenance: { inputHash: string; rulesVersion: string; via: string };
    };
    const api = (await handle({
      method: 'POST',
      path: '/layouts/generate',
      query: new URLSearchParams(),
      headers: {},
      body: { params: { site: { acres: 12 } } },
      ip: '127.0.0.1',
    })) as Extract<Res, { json: unknown }>;
    const direct = api.json as { kpis: { plots: number }; inputHash: string };
    expect(s.kpis).toEqual(direct.kpis);
    expect(s.provenance.inputHash).toBe(direct.inputHash);
    expect(s.provenance.via).toBe('mcp');
    expect(Object.values(s.checks.counts).reduce((a, b) => a + b, 0)).toBeGreaterThan(5);
    for (const i of s.checks.issues) expect(i.ruleIds.length).toBeGreaterThan(0);
    expect(JSON.parse(r.content[0].text)).toEqual(r.structuredContent);
    const full = (await tool('generate_layout', { params: { site: { acres: 12 } }, detail: 'full' }))
      .structuredContent as { features: { features: unknown[] } };
    expect(full.features.features.length).toBeGreaterThan(s.kpis.plots);
  });
  it('bad arguments and API problems come back as tool errors, not protocol errors', async () => {
    const a = await tool('generate_layout', { engine: 'v9' });
    expect(a.isError).toBe(true);
    expect(a.content[0].text).toContain('engine');
    const b = await tool('generate_layout', { params: { site: { acres: 500 } } });
    expect(b.isError).toBe(true);
    expect(JSON.parse(b.content[0].text).status).toBe(413);
    expect((await rpc('tools/call', { name: 'missing' })).error?.code).toBe(-32602);
  });
  it('list_rules filters by authority and text', async () => {
    const all = (await tool('list_rules')).structuredContent as { count: number };
    const roads = (await tool('list_rules', { authority: 'DTCP', category: 'Roads' })).structuredContent as {
      count: number;
      rules: { id: string; category: string }[];
    };
    expect(roads.count).toBeGreaterThan(0);
    expect(roads.count).toBeLessThan(all.count);
    expect(roads.rules.every((r) => r.category === 'Roads')).toBe(true);
    expect(
      ((await tool('list_rules', { query: 'GO Ms 105' })).structuredContent as { count: number }).count,
    ).toBeGreaterThan(0);
    expect((await tool('list_rules', { authority: 'XYZ' })).isError).toBe(true);
  });
  it('import_parcel, plot schedule and exports', async () => {
    const p = (
      await tool('import_parcel', {
        kind: 'bearings',
        rows: [
          { bearing: 90, distance: 200 },
          { bearing: 0, distance: 150 },
          { bearing: 270, distance: 200 },
          { bearing: 180, distance: 150 },
        ],
      })
    ).structuredContent as { polygon: unknown[] };
    expect(p.polygon.length).toBeGreaterThanOrEqual(4);
    const sch = (await tool('get_plot_schedule', { params: { site: { acres: 9 } }, limit: 5 }))
      .structuredContent as {
      count: number;
      returned: number;
      truncated: boolean;
      plots: { plot: number; areaM2: number; facing: string }[];
    };
    expect(sch.returned).toBe(5);
    expect(sch.truncated).toBe(true);
    expect(sch.plots[0].areaM2).toBeGreaterThan(50);
    expect(typeof sch.plots[0].facing).toBe('string');
    const svg = await tool('export_layout', { format: 'svg', params: { site: { acres: 9 } } });
    expect(svg.content[0].text.startsWith('<svg') || svg.content[0].text.startsWith('<?xml')).toBe(true);
    expect((await tool('export_layout', { format: 'dxf' })).isError).toBe(true);
  });
  it('optimize_layout returns ranked layouts with their params', async () => {
    const r = (
      await tool('optimize_layout', {
        params: { site: { acres: 10 } },
        maxCandidates: 60,
        budgetMs: 3000,
        top: 2,
      })
    ).structuredContent as {
      evaluated: number;
      top: { rank: number; kpis: { plots: number }; params: unknown }[];
    };
    expect(r.evaluated).toBeGreaterThan(0);
    expect(r.top.length).toBeGreaterThan(0);
    expect(r.top.length).toBeLessThanOrEqual(2);
    expect(r.top[0].params).toBeTruthy();
  }, 30000);
  it('projects: create, save scenario, read, delete', async () => {
    const p = (
      await tool('create_project', {
        name: 'MCP test',
        type: 'villas',
        scenario: { name: 'Base', params: { site: { acres: 8 } } },
      })
    ).structuredContent as { id: string; activeScenario: string };
    const s = (
      await tool('save_scenario', {
        projectId: p.id,
        name: 'Alt',
        params: { site: { acres: 9 } },
        makeActive: true,
      })
    ).structuredContent as { id: string; created: boolean };
    expect(s.created).toBe(true);
    const got = (await tool('get_project', { projectId: p.id, includeParams: true })).structuredContent as {
      type: string;
      activeScenario: string;
      scenarios: { params: { site: { projectType: string } } }[];
    };
    expect(got.activeScenario).toBe(s.id);
    expect(got.scenarios).toHaveLength(2);
    expect(got.scenarios.every((x) => x.params.site.projectType === 'villas')).toBe(true);
    expect(
      ((await tool('get_plot_schedule', { scenarioId: s.id })).structuredContent as { count: number }).count,
    ).toBeGreaterThan(10);
    expect((await tool('delete_project', { projectId: p.id })).isError).toBeFalsy();
    expect((await tool('get_project', { projectId: p.id })).isError).toBe(true);
  });
  it('resources: params schema and rules', async () => {
    const list = (await rpc('resources/list')).result!.resources as { uri: string }[];
    expect(list.map((r) => r.uri)).toContain('landplan://schema/params');
    const c = (
      (await rpc('resources/read', { uri: 'landplan://schema/params' })).result!.contents as {
        text: string;
      }[]
    )[0];
    expect(JSON.parse(c.text).properties.site).toBeTruthy();
    expect((await rpc('resources/read', { uri: 'landplan://nope' })).error?.code).toBe(-32002);
  });
  it('API keys apply to /mcp; GET is 405', async () => {
    process.env.API_KEYS = 'k1';
    try {
      expect((await post({ jsonrpc: '2.0', id: 1, method: 'ping' })).status).toBe(401);
      expect(
        (
          await post(
            { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_projects' } },
            { 'x-api-key': 'k1' },
          )
        ).status,
      ).toBe(200);
    } finally {
      delete process.env.API_KEYS;
    }
    expect(
      (
        await handle({
          method: 'GET',
          path: '/mcp',
          query: new URLSearchParams(),
          headers: {},
          body: undefined,
          ip: '1',
        })
      ).status,
    ).toBe(405);
  });
});
