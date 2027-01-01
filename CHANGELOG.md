# Changelog

## Studio, plan drawing and CAD tools redrawn to match the homepage

- The plan reads as a surveyor's drawing: line weights step up from plot to block to boundary, roads have kerbs, a centre line and their width, every boundary edge has its length, and parks are planted and carry their area.
- Plot numbers follow the layout angle and turn to fit narrow plots. Closer in, each plot also shows its area. When most numbers would not fit, each row shows its first and last.
- **CAD tools** turn the sheet to line work on night blue, with named tools, layers and the command line docked around the drawing instead of over it. Instructions are in plain words.
- The Studio and house planner share the homepage's dusk header, tighter headings and larger figures.
- PDF and SVG sheets use the same drawing, and their key now matches the plot colours.
- Fixed: plots were invisible on layouts of more than 600 plots, and mortgaged ones there had no hatch.
- Fixed: choosing another CAD tool while drawing a line added a stray line to the plan.
- Fixed: the CAD layers panel covered the zoom buttons, and pale layer colours vanished on the white plan.
- Fixed: pressing a button on the plan could select the plot behind it.
- Fixed: an edit made just before refreshing or closing the page is now saved as the page leaves.
- Corner plots lose their inner outline. The plot details and the schedule still mark them.
- New browser check: `npm run e2e:cad`.

## Homepage redesign

- A new opening: a lit house at dusk whose reflection in the water is its own line drawing, with a large headline behind it.
- The yield study is now its own section, drawn large on a dark ground. **Plan this site** still carries the shape and area into the wizard.
- The four steps are shown as four stages of one site. New night aerial and evening living room pictures, both from the app.
- Inter is now the only typeface, on the homepage, in the app, in 3D labels and on saved pictures.
- New logo icon, a jaali star divided into plots, in every top bar and the browser tab.
- new footer with grouped links and the name reflected as an outline.
- `scripts/landing/` holds the scene and scripts that draw the pictures.

## New homepage, demo developments removed

- The homepage is rebuilt around a working yield study. Choose what to build, a shape and an area, and the layout engine redraws the plan. **Plan this site** opens the wizard with those values.
- The homepage no longer loads 3D. It uses one still image and drawings made by the engine.
- Removed the invented developments (Kothwalguda Greens, Aranya Villas, Mango Meadows Farms, Skyline Heights), their `/view/demo-*` pages, their screenshots and `scripts/render-shots.mjs`.

## MCP server for AI agents

- New **Model Context Protocol** server so an AI agent can drive the engine: 12 tools (import parcel, generate
  and optimize layouts, list rules, plot schedule, exports, projects and scenarios) and 2 resources (params
  schema, rule library). See [docs/MCP.md](docs/MCP.md).
- Served at `POST /v1/mcp` (Streamable HTTP, stateless) on the existing API function, and over stdio with
  `npm run mcp` (in-process engine, or forwarding to a deployment with `LANDPLAN_API_URL`).
- Tools call the same `/v1` routes in-process, so agent results match the web app and REST API exactly; each
  result carries provenance (engine and rules versions, input hash, seed). API keys apply; no new dependencies.

## House planner: furnishing, new 3D and a guided tour

- Every room comes furnished, with the same pieces in the plan, the drawings, 3D and the walkthrough. 56 pieces and 21 textures made for the planner in Blender.
- **Furnish**: four looks, floor finishes, and a catalogue to add, drag, turn, copy and remove pieces in the plan or in 3D.
- New house model: real openings, frames, curtains, stairs, garden, gate and street, by day or in the evening.
- **Walk** climbs the stairs, so two and three floor houses are one walk. **Take the tour** visits every room and can be saved as a video.
- **You are here** shows your place, direction and view on the floor plan, small or side by side.
- Plans: long narrow bathrooms and stores are split into useful rooms, with dressing rooms and pantries.
- An open slot for your own Blender models (`npm run kit:add`, see `docs/BLENDER.md`).

## Redesign, house planner and Vastu

- New look across the homepage, projects, Studio, reports, viewer and guide, from one colour and type source (`DESIGN.md`). Light by default, dark kept.
- White and sky blue throughout: website, Studio, 3D, charts and printed sheets.
- Homepage: a full-screen sky with a real-time 3D sample you can turn, zoom and pick plots in, with live 3D models further down.
- **House planner**: up to three plans for a site or a chosen plot, editable walls and openings, 3D cutaway and walkthrough, PDF, SVG and DXF drawings. Houses are stored beside the land settings, and buyers see one only when you include it.
- **Vastu**: new projects place parks from the north-east and keep them out of the south-west. Feasibility reports nine Vastu points apart from the rule checks. House plans prefer the usual room directions. Saved projects are unchanged until you choose it.
- Every source the rules cite is listed under Regulations and in the guide.
- Fixed: apartments above ten floors could not be saved online.

## Real land boundary and satellite plan

- New-project wizard: **Land boundary** — keep a standard shape, or trace the corners on satellite imagery,
  jump to pasted coordinates, or import KML / GeoJSON / DXF. The layout is generated on the exact boundary.
- Studio: **Satellite** toggle draws the generated layout (plots by status, roads, open space, boundary) on
  Esri imagery for traced or KML-imported parcels, with hover details and an opacity slider. No new dependencies.

## 3D Render mode and public viewer

- 3D tab: **Massing / Render** toggle. Massing is unchanged (default); **Generate render** builds a detailed,
  project-type-aware scene with a progress bar. Lazy-loaded; the main bundle does not grow.
- Shared scene kit: roads at true width with centre/edge lines, zebra crossings, stop lines, pink paver
  footpaths, kerbs (yellow-black at junctions and the gate), painted road names (editable), street lamps,
  avenue trees, compound wall with pillars, entrance arch with the name board, security cabin, external
  approach road with median and palms; named gardens with fountain, gazebo, kids' play, box cricket, mini
  football, open gym, pavilion, party lawn, jogging track; clubhouse with pool; overhead tank and
  transformer yard; lakes, nalas, green belts and HT towers for buffers. Instanced trees with wind sway.
- Plots: levelled pads with boundary stones and crisp edges, sample homes, "future homes" ghost massing.
  Villas: Hyderabad-contemporary villas from real setbacks and floors (6 palettes, 3 elevations, premium
  corner / east-facing). Farm: plantation rows with drip lines, wire fence on stone posts, plot gates,
  cottages, borewell, farm pond.
- Sales viewer: Morning / Noon / Golden / Night presets that follow the real sun (night = blue hour),
  date/time sliders and sun readout; Aerial / Arrival / Plan / Walk cameras; status colours and legend;
  plot numbers, dimensions and areas on the ground; Find a plot; Refine (status, budget, size, facing,
  frontage, corner); plot card with price and Share this plot; Layers, Info (authority, survey nos., LP number,
  compliance summary), Share (link, deep link, iframe embed), Gallery, Download (PNG 1×/2×/4K, 28 s
  1080p WebM film, PDF brochure), all stamped. Quality presets Mobile / High / Ultra (path-traced).
- Surroundings: Google Photorealistic 3D Tiles when `VITE_GOOGLE_MAPS_KEY` is set and the parcel is
  georeferenced, else Esri satellite, else procedural fields.
- Public viewer at `/view/:projectId` (`?plot=51` deep links) and demos at `/view/demo-plots|villas|farm`.
- New optional project details: LP number, brand colour.
- `scripts/render-shots.mjs` captures every view per project type.

## Pages, project types and Neon sync

- Landing page, projects list, new-project wizard with Generate (live preview), project Overview dashboard.
- Project types: residential plots, gated villa community, farm plots — each with its own defaults and details.
- Projects and scenarios sync to Postgres/Neon through the API (browser storage fallback); automatic schema creation.
- Node 22 runtime for the Vercel function.

## Backend for Vercel + engine v2 stages

- API `/v1` (generate, optimize jobs + SSE, parcels import, rules, projects/scenarios, exports, benchmarks, OpenAPI).
- Postgres storage via `DATABASE_URL`, migrations and rules seed; in-memory fallback.
- Site intake (WGS84 → UTM 44N, DXF, Bowditch traverse, clean-up, reconciliation), area-balance guarantee,
  geometric master-plan give-up, DP plot packing, serpentine numbering, mortgage policies, v2 search.
- Large sites optimize on the server from the web app.

## Frontend fixes

- Undo no-op steps, schedule render loop, mobile overflow; optimizer 5 s → 1.4 s; lazy-loaded heavy tabs.

## Phase 1–8 (frontend)

- Engine port with parity tests, rules library, shell and design system, Studio, Feasibility,
  Regulations, Schedule, Financials, constraints and parcel editor, 3D massing, Compare, exports, assistant.
