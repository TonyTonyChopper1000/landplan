# Decisions and assumptions

The v1 HTML file was not available in the repository, so the engine was ported from the written spec (§3).

## Parity
- **Fixtures**: generated from `src/engine/__tests__/v1reference.ts`, an independent single-function
  re-implementation of §3 that shares no code with `src/engine`. The parity suite (5 presets × 3 parameter
  sets) checks that the production engine and the reference agree exactly on grid choice, plot count,
  areas (1e-6 m²), widths, corner/irregular flags, numbering and mortgage flags. If the original v1 file
  turns up, regenerate fixtures from it by deleting `fixtures/` and adapting `v1reference.ts`.
- **Preset unit coordinates** (`parcel.ts`) are reconstructions; replace them with the v1 values if known.
- **v1 plot mix**: 150×2, 167×1, 200×3, 240×2, 267×1, 300×2, 400×1 (120 sq yd present but off).
- **Width cycle** continues across rows and blocks (one global cursor) in generation order.
- **Open-space distance** uses the centroid of the clipped block.
- Road bands are inclusive (≤600, ≤1000) in both modes; this is a reporting fix, it never changes geometry.

## Rule-aware mode
- Turned on by "Apply GO 105 standards" or the Site → Engine switch. Drawing any constraint also uses the
  robust (clipper) geometry path because buffers create holes; v1 open-space/corner logic still applies in parity.
- **Open-space split**: parks are whole blocks (road-bounded, so OS-ADJ holds); the utility strip is carved
  from the road end of the last park block (abuts road + park, never plots); SI is carved from the road end
  of the most central plotted block (abuts plots, which is allowed; never park/utilities).
- **Corner** (rule-aware): a row-end plot whose end faces a spine road that exists inside the inset parcel.
- **Splays**: a right-isosceles triangle with legs from RD-TABLE by the wider road ROW (12 → 3 m, 18 → 4.5 m,
  24 → 6 m), cut at every block corner where a road junction exists.
- **Road hierarchy**: if any frontage (or spine) run > 600 m, that whole road family is regenerated at 18 m.
- **Master-plan give-up**: half the (MP − existing) approach shortfall × length of the south-most parcel edge,
  plus the declared road-affected strip. Deducted from net layout area for the open-space test; not cut geometrically.
- **Massing setbacks**: front from SB-FRONT; rear 1 / 1.5 / 2 m and sides 0 / 1 / 1.5 m by the same size bands are
  assumptions (flagged "verify").
- **Buffers**: HT green belt = tower base / 2 + 3 m safety each side of the line; heritage 100 m disc excluded,
  100–200 m raises a warning. HT belts never count toward open space (HT-GREEN).
- **Approach road** between 9 m and 18 m passes with a widening + road-impact-fee note (100% of DC, 50% if
  existing ≥15 m vs MP 18 m).

## Finance
- Land cost and fees at month 0; development cost spread over min(24, release months).
- Non-mortgaged plots sell from month 1 at the velocity; mortgaged plots join the queue after release.
- Price escalation compounds monthly from the annual rate. NPV uses the monthly equivalent of the discount rate.

## Stack deviations
- **XLSX**: the npm `xlsx` (SheetJS) build has unpatched advisories and the SheetJS CDN is blocked here, so
  `write-excel-file` is used for XLSX export.
- shadcn/ui CLI was not used (no network registry); accessible primitives are Radix Slider plus hand-built,
  token-styled components in `src/components/ui`.
- Remaining `npm audit` items are dev-only tooling (vite/vitest/typescript-eslint transitive ranges).

## Backend (Vercel)
- **Target**: Vercel instead of the AWS stack in `docs/PROMPT_BACKEND.md` (user's choice). The build
  writes Vercel Build Output (`.vercel/output`): the static app plus one Node 22 function for `/v1/*`.
- **No monorepo split**: `src/engine`, `src/rules` and `src/schemas` are already isomorphic and are
  imported by both the web app and `src/server`, so one package keeps the build simple.
- **Router**: a small framework-free router (`src/server/routes.ts`) instead of Fastify; it runs
  unchanged under Vercel, the local dev server and Vitest.
- **Storage**: plain SQL migrations + the `postgres` driver instead of Drizzle. Without `DATABASE_URL`
  the API uses per-instance memory; optimize jobs then run inside the request and return the result inline.
- **Jobs**: no queue. `?stream=1` streams SSE from the request; with a database, the 202 flow keeps
  running via Vercel `waitUntil` and stores progress/results in `runs`. Cancel aborts work on the same
  instance and marks the job cancelled.
- **engine v2** in the API = rule-aware mode starting from the GO 105 standards preset (splays,
  9/1 split, 50 m² / 6 m, 15 % mortgage), DP packing and serpentine numbering, unless the caller overrides.
- **DP packing**: like v1, the last plot in a row may overhang by up to 40 % of the smallest width and is
  kept if ≥ 60 % survives clipping; otherwise the DP maximises filled frontage, then closeness to the
  weighted mix. One best pattern per row (no k-best list).
- **Search**: the full v1 grid seeds Nelder–Mead so v2 never scores below v1; the open-space placement is
  swept exhaustively (instead of simulated annealing). Default cap 1,500 candidates.
- **Master-plan give-up** is cut geometrically in rule-aware mode (strip of half the shortfall to
  max(18 m, MP width) along the approach edge). Parity mode keeps the numeric deduction only.
- **Benchmark**: the HMDA LP 000091 boundary is not digitised yet; the harness uses an equal-area
  rectangle and flags the result as approximate.

## State rule packs
- **Roles, not ids**: every Telangana rule id doubles as a *role*. A check calls
  `ruleForRole(role, authority)` and gets the rule from the authority's own state pack, so adding a
  state never changes Telangana results (the parity fixtures are untouched).
- **No borrowing**: if a state pack has no rule for a role, the check is reported *not checked* with a
  note naming the state. Silently applying another state's threshold would be wrong in a way users
  could not see.
- **Partial packs are labelled**: `STATES[id].coverage` drives the "(partial rules)" tag in pickers and
  the note on the Regulations page. Every rule in a partial pack is `status: 'verify'`.
- **Andhra Pradesh**: written from secondary summaries of G.O.Ms.No.275 (2017) and G.O.Ms.No.178 (2020)
  because the official GO PDFs could not be downloaded from the build environment. Only corroborated
  values were entered; minimum plot, the road-width table, mortgage share, buffers and setbacks are
  deliberately absent until checked against the GO text.
- **Geometry**: the road table, constraint buffers and massing setbacks still come from the Telangana
  rules for every state. Moving them per pack is the next step once a pack has those values.
- **Adding a state**: add `src/rules/packs/<state>.ts` with `Seed[]` (each with `state`, `role`,
  `lastVerified`), register its id in `STATES` and spread it into `RULES` in `regulations.ts`, add its
  authorities to `PROFILES` in `profiles.ts`, and extend the "state rule packs" tests.

## Project types end to end
- **Save first, then generate**: the wizard's Generate button writes the project (type + every wizard
  detail) to Neon or this browser first, rebuilds the parameters from that saved record, runs the grid
  search, then saves the layout and summary back onto the same project. A failed search leaves a saved
  project that can be opened; Retry updates it instead of creating a duplicate.
- **Type in params**: `params.site.projectType` ('plots' | 'villas' | 'farm') travels with every
  scenario, share link and API call. The API forces every scenario of a project to the project's type;
  projects saved before this field are tagged from their stored type when opened.
- **One source of truth**: floors and the clubhouse come from the layout parameters everywhere (engine,
  massing, render, Overview). Autosave writes them back into the saved details so the database agrees.
  The clubhouse is drawn on the layout's social-infrastructure parcel, so turning that parcel off
  removes it.
- **Type-aware standards**: Apply GO 105 keeps a villa community's clubhouse parcel (10% + its SI share)
  and a farm project's larger minimum plot.
- **Massing by type**: villas are solid; open plots show see-through "future homes"; farm plots show
  plantation and no buildings. The sun path uses the site's real location when it has one.

## High-rise setbacks (gated apartments)
- **Rule**: role `HR-SETBACK` per state: setback all round and minimum abutting road by tower height.
  Telangana: GO Ms 168 (2012) Table IV, bands entered to 30 m (≤21: 7 m / 12 m road, ≤24: 8 / 12,
  ≤27: 9 / 18, ≤30: 10 / 18). Andhra Pradesh: GO Ms 119 (2017) Table-18, same bands plus 30–35 m:
  11 m / 24 m road; AP also has `HR-GAP` (open space between blocks = the setback for the height).
- **Sources**: secondary extracts that agree with each other; the official PDFs could not be fetched
  from the build environment. All rules are `verify`. AP's Table-18 was replaced by GO Ms 4 (2025),
  whose values were not legible, so the 2017 bands may be out of date.
- **No guessing**: bands above the last verified row are not entered. A taller tower (e.g. 40 floors ≈
  123 m) gets "not checked" with a note, never an interpolated number. Telangana's inter-block distance
  is not checked for the same reason.
- **Height** for the table = (floors + 1) × floor height (a ground / stilt storey under the flats).
- Fixes for setback and gap also re-size the blocks so the towers keep fitting.

## House furniture, 3D and tour
- One list of furniture (`furnitureOf`) feeds the drawing, the exports, 3D, walking and the tour, so they cannot disagree. Only rooms arranged by hand are saved; the rest follow the rules.
- The kit is generated by script (`scripts/blender`) rather than downloaded, so sizes are known, all pieces share one material set that follows the chosen look, and there is no asset licence to track.
- The tour is worked out from the plan as a fixed list of frames. That is what makes it possible to scrub, test for walking through walls, and record.
- Video is recorded in the browser at the speed it plays, as MP4 where the browser can and WebM otherwise. Nothing is uploaded.
- 3D quality is chosen from the device. `localStorage['landplan:3d-quality']` = `high` or `low` overrides it.
