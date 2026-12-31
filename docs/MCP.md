# LandPlan Studio MCP server

LandPlan exposes its layout engine to AI agents (Claude, Claude Code, Cursor and any other
[Model Context Protocol](https://modelcontextprotocol.io) client). An agent can import a parcel, generate or
optimize a layout, read the checks and the plot schedule, export drawings, and save scenarios to a project.

Every tool goes through the same `/v1` route handler the web app and REST API use: the same validation, API
keys, cache and maths. An agent and a person get the same numbers for the same inputs, and every result
carries a `provenance` block (engine version, rules version, input hash, seed) so you can trace where a number
came from.

> **Yield study only — not a submission drawing.** Ask the agent to cite rule ids and verify them against the
> current GO.

## Connect

### Deployed app (Streamable HTTP)

The MCP endpoint is `https://<your-app>.vercel.app/v1/mcp`. If the deployment sets `API_KEYS`, send the key in
the `x-api-key` header (or `Authorization: Bearer <key>`).

Claude Code:

```bash
claude mcp add --transport http landplan https://<your-app>.vercel.app/v1/mcp --header "x-api-key: <key>"
```

Other clients: add a remote/HTTP MCP server with that URL and header.

### Local (stdio)

From a checkout, after `npm ci`:

```bash
claude mcp add landplan -- npm --prefix /path/to/landplan run --silent mcp
```

Or in a client's JSON config:

```json
{
  "mcpServers": {
    "landplan": {
      "command": "npm",
      "args": ["--prefix", "/path/to/landplan", "run", "--silent", "mcp"],
      "env": { "LANDPLAN_API_URL": "https://<your-app>.vercel.app/v1", "LANDPLAN_API_KEY": "<key>" }
    }
  }
}
```

| Env | Effect |
| --- | --- |
| *(none)* | Runs the engine in-process. Projects live in memory and are lost when the server exits. |
| `DATABASE_URL` | In-process, with projects in Postgres. |
| `LANDPLAN_API_URL` | Forwards every call to a deployed `/v1` API, so projects are the deployment's. |
| `LANDPLAN_API_KEY` | Sent as `x-api-key` (in-process or forwarded). |

## Tools

| Tool | What it does |
| --- | --- |
| `get_server_info` | Engine and rules versions, storage mode |
| `list_rules` | Rule library, filtered by `authority`, `category` or text `query` |
| `import_parcel` | GeoJSON / KML / DXF / bearings → cleaned polygon, area, misclosure, record-area difference |
| `generate_layout` | One layout: KPIs, area statement, road runs, checks (counts + every non-passing check with rule ids). `detail: "full"` adds GeoJSON and cash flow |
| `optimize_layout` | Search for the best layouts; returns up to 5 ranked summaries with the params that produced each |
| `get_plot_schedule` | Plot-by-plot table for `params` or a saved `scenarioId` |
| `export_layout` | `svg`, `dxf`, `geojson` or `csv` file text |
| `list_projects`, `get_project` | Read saved projects and scenarios |
| `create_project`, `save_scenario` | Create a project (with a first scenario), add or update a scenario |
| `delete_project` | Delete a project and its scenarios (marked destructive) |

`params` is any subset of the engine parameters, deep-merged onto the GO 105 defaults, exactly as in the REST
API. The full schema is the resource `landplan://schema/params`; the rule library is `landplan://rules`.

Tool failures (bad arguments, a site too large for synchronous generation, an unknown project) come back as tool
results with `isError: true` and the RFC 7807 problem, so the agent can read and correct them.

## Example prompts

- "Import this traverse (90° 200 m, 0° 150 m, 270° 200 m, 180° 150 m), record area 7 ac 16 gn, and tell me how
  far the surveyed area is off the record."
- "On a 22-acre DTCP L-shaped site, optimize for plot count, then show the best layout's failing checks and the
  rules behind them."
- "Compare 150 and 200 sq yd mixes on 15 acres and save both as scenarios in a new project called Shadnagar."

## Protocol notes

Tools and resources only; stateless (no sessions, no server-initiated messages), so `GET /v1/mcp` returns 405
and every POST gets a JSON response. Protocol versions `2025-11-25`, `2025-06-18`, `2025-03-26` and
`2024-11-05` are accepted. JSON-RPC batches are accepted for older clients.
