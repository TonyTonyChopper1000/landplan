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
- **Source**: read from the official GO texts (28 Nov 2026): GO Ms 168 (2012) rule 7(1)(a)(x)–(xii),
  Table IV (AP CRDA copy of the undivided-AP GO that Telangana applies), and AP Building Rules 2017
  (GO Ms 119) rule 66(1)–(2), Table-18 (CRDA and AMRUT copies). The two tables are identical:
  ≤21 m: 7 m / 12 m road · 21–24: 8 / 12 · 24–27: 9 / 18 · 27–30: 10 / 18 · 30–35: 11 / 24 ·
  35–40: 12 / 24 · 40–45: 13 / 24 · 45–50: 14 / 30 · 50–55: 16 / 30 · above 55 m: 0.5 m more for every
  5 m of height. The open space between two blocks equals the all-round setback (TG (xii), AP 66(2)).
  High rise = 18 m and above (TG rule 2(f); AP incl. stilt floor).
- **Interpretation**: "for every 5m" is applied per 5 m or part (rounded up, the cautious reading). The
  table gives no road width above 55 m, so 30 m continues. Tower height = (floors + 1) × floor height.
- **Status**: Telangana in force (official). AP stays *verify*: G.O.Ms.No.4 (2025) amended the AP rules
  and its text could not be fetched (host error), so Table-18 may have changed.
- **Defaults**: new apartment projects take setback and gap from the table for their height (40 floors →
  23 m) and a 30 m approach road; user values override; the Towers panel offers "Use the rule".
- Not modelled yet: the 10% organised open space (tot lot) over and above setbacks, the 2 m green strip,
  setback transfer up to 30 m, tower-and-podium and stepped forms.
