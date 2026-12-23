# Design

LandPlan Studio should read like a surveyor's drawing on good paper: the land and the house are the subject, and the interface stays quiet around them.

## Colour decision

Three palettes were rendered on the same five views: homepage model, selected plot, floor plan, feasibility warning and cash-flow chart.

![The same five views in pine, ink blue and teal](docs/design/palettes.webp)

**Chosen: warm paper and pine** (background `#F7F7F2`, text `#172824`, action `#086451`, selection tint `#E1F1E9`, accent `#AE482C`).

- The main risk was pine being mistaken for parks. Parks use a pale sage fill, and pine is only used on controls. Plot selection is a dark outline with a light halo, so it does not depend on green at all.
- The rust accent marks the site boundary. It stands out from every plot tint and from roads.

Rejected:

- **Porcelain and ink blue.** The blue action sits close to the blue plot band and to water. On the plan it was harder to tell a control from land.
- **Limestone and deep teal.** Close to pine in use, but the teal reads as water next to a lake or a bathroom fill, and the plum accent looks like one of the plot tints.

Rebuild the comparison with `node scripts/palettes.mjs` while `npm run dev` is running.

### Contrast

Text needs 4.5. Large text, controls and graphics need 3. The three light columns are the candidates; Pine and Dark ship.

| Pair                      | Needs | Pine  | Ink blue | Teal  | Dark  |
| ------------------------- | ----- | ----- | -------- | ----- | ----- |
| ink on ground             | 4.5   | 14.31 | 13.96    | 13.24 | 15.87 |
| ink on surface            | 4.5   | 15.38 | 14.87    | 14.05 | 14.38 |
| muted on ground           | 4.5   | 6.16  | 6.02     | 5.93  | 8.51  |
| muted on sunken           | 4.5   | 5.71  | 5.5      | 5.38  | 6.67  |
| on-action on action       | 4.5   | 7.11  | 7.14     | 6.76  | 7.88  |
| on-action on action-hover | 4.5   | 9.81  | 9.54     | 9.39  | 9.5   |
| action-ink on ground      | 4.5   | 6.62  | 6.7      | 6.37  | 10.4  |
| action-ink on tint        | 4.5   | 6.08  | 5.88     | 5.71  | 7.06  |
| ink on tint               | 4.5   | 13.15 | 12.26    | 11.86 | 10.77 |
| pass-ink on surface       | 4.5   | 7.3   | 7.3      | 7.3   | 9.17  |
| fail-ink on surface       | 4.5   | 7.83  | 7.83     | 7.83  | 7.72  |
| warn-ink on surface       | 4.5   | 6.92  | 6.92     | 6.92  | 9.83  |
| warn-ink on ground        | 4.5   | 6.44  | 6.5      | 6.52  | 10.85 |
| conflict on surface       | 3     | 7.16  | 7.16     | 7.16  | 7.25  |
| info on surface           | 3     | 6.64  | 6.64     | 6.64  | 8.14  |
| line-strong on surface    | 3     | 3.5   | 3.49     | 3.59  | 4.27  |
| line-strong on ground     | 3     | 3.26  | 3.28     | 3.38  | 4.71  |
| focus on ground           | 3     | 6.62  | 6.7      | 6.37  | 10.4  |
| select on paper           | 3     | 15.1  | 14.6     | 13.79 | 17.7  |
| accent on surface         | 3     | 5.58  | 6.04     | 6.7   | 7.05  |
| chart-1 on surface        | 3     | 7.11  | 7.14     | 6.76  | 7.81  |
| chart-2 on surface        | 3     | 4.21  | 4.21     | 4.21  | 6.95  |
| chart-3 on surface        | 3     | 4.62  | 4.62     | 4.62  | 7.26  |
| chart-4 on surface        | 3     | 4.4   | 4.4      | 4.4   | 6.87  |
| chart-5 on surface        | 3     | 3.44  | 3.44     | 3.44  | 8.54  |
| chart-axis on surface     | 4.5   | 5.1   | 5.1      | 5.1   | 7.45  |

Checked in greyscale and with simulated deuteranopia, protanopia and tritanopia. The selected plot, mortgaged plots and check states stay readable because each also has an outline, a hatch, an icon or a word.

![Plan and feasibility in greyscale and three colour-vision simulations](docs/design/colour-vision.webp)

## One source

`src/theme/tokens.ts` holds every colour, room fill, 3D material, easing and duration. `npm run theme` writes `src/styles/theme.css`. SVG, charts and the 3D scenes read the same file, and `src/theme/print.ts` holds the fixed colours for exported sheets. A test fails if the CSS and the tokens differ.

Light is the first-visit default. A saved choice is applied before the first paint, on every page.

### Roles

| Role         | Light                    | Dark                 |
| ------------ | ------------------------ | -------------------- |
| fail         | `#b3261e`                | `#e5736a`            |
| fail-ink     | `#9f1f18`                | `#f39a92`            |
| warn         | `#c98a12`                | `#dba63f`            |
| warn-ink     | `#7a5200`                | `#ecc274`            |
| conflict     | `#5b4aa0`                | `#b1a2ec`            |
| info         | `#2b5f93`                | `#8dbbe6`            |
| unknown      | `#68706b`                | `#96a39d`            |
| paper        | `#fdfdfb`                | `#121a18`            |
| grid         | `#e7e9e2`                | `#1e2926`            |
| label        | `#ffffff`                | `#1a2421`            |
| scrim        | `rgba(23, 40, 36, 0.38)` | `rgba(3, 8, 7, 0.6)` |
| band-1       | `#d9b548`                | `#c9a63f`            |
| band-2       | `#83b3cf`                | `#6fa3c0`            |
| band-3       | `#a58cc4`                | `#9a82ba`            |
| band-4       | `#d8835c`                | `#cc7a55`            |
| band-irr     | `#a7aea9`                | `#7f8a85`            |
| road         | `#e9eae5`                | `#26312e`            |
| road-edge    | `#b3b8b0`                | `#55635e`            |
| park         | `#cfdfbf`                | `#2f4a35`            |
| park-edge    | `#7f9c63`                | `#6f9a6d`            |
| water        | `#b7d6e6`                | `#23475a`            |
| util         | `#e2d8bd`                | `#4a4230`            |
| social       | `#ddd3e6`                | `#40384e`            |
| buffer       | `#5b4aa0`                | `#b1a2ec`            |
| mortgage     | `#59443a`                | `#e0c0b0`            |
| chart-2      | `#b26a2c`                | `#dd9a5e`            |
| chart-3      | `#4a78a8`                | `#86b0dc`            |
| chart-4      | `#8a6bab`                | `#b89cd6`            |
| chart-5      | `#8b8f43`                | `#bcc06c`            |
| chart-axis   | `#68706b`                | `#a3b2aa`            |
| st-available | `#5f9e74`                | `#74b88a`            |
| st-held      | `#d9a93a`                | `#dcb24c`            |
| st-booked    | `#5a8fc0`                | `#7cabd8`            |
| st-sold      | `#7b8480`                | `#8c9691`            |
| st-mortgaged | `#a56f55`                | `#c48d72`            |
| ground       | `#f7f7f2`                | `#101715`            |
| surface      | `#ffffff`                | `#18211e`            |
| sunken       | `#edefe8`                | `#222d29`            |
| line         | `#d8dbd1`                | `#32403b`            |
| line-strong  | `#838b85`                | `#73867e`            |
| ink          | `#172824`                | `#ecf1ea`            |
| muted        | `#51605a`                | `#a6b5ad`            |
| action       | `#086451`                | `#62c4a5`            |
| action-hover | `#064d3f`                | `#7fd4b8`            |
| on-action    | `#ffffff`                | `#06231b`            |
| action-ink   | `#086451`                | `#7fd4b8`            |
| tint         | `#e1f1e9`                | `#1d3a31`            |
| accent       | `#ae482c`                | `#ee9273`            |
| focus        | `#086451`                | `#7fd4b8`            |
| select       | `#172824`                | `#ffffff`            |
| halo         | `#ffffff`                | `#0a100e`            |
| pass         | `#2f7d46`                | `#6fbf83`            |
| pass-ink     | `#246237`                | `#8bd19c`            |
| chart-1      | `#086451`                | `#62c4a5`            |

| 3D material | Light     | Dark      |
| ----------- | --------- | --------- |
| sky         | `#eef1ec` | `#121a18` |
| soil        | `#e6e7dd` | `#1b2421` |
| site        | `#f1f1ea` | `#26302c` |
| road        | `#cfd2cc` | `#3a4541` |
| kerb        | `#b9bdb5` | `#4b5752` |
| park        | `#bcd3a4` | `#3a5a3d` |
| tree        | `#7da05f` | `#54794f` |
| trunk       | `#8a7358` | `#6b5843` |
| water       | `#a5cde0` | `#2b566b` |
| plot        | `#f4f2e8` | `#36413c` |
| plotEdge    | `#a9ada3` | `#5d6b65` |
| wall        | `#fbfaf5` | `#d9d8d0` |
| wallCut     | `#172824` | `#0a100e` |
| slab        | `#e3e2d9` | `#8d918a` |
| floor       | `#efe8d8` | `#a89f8b` |
| roof        | `#dcd9cd` | `#7d8079` |
| glass       | `#b9d4dc` | `#7fa3ae` |
| frame       | `#5d6a64` | `#39443f` |
| door        | `#a9744c` | `#8a5f3e` |
| stair       | `#d5cdbc` | `#948c7c` |
| furniture   | `#d9c7a8` | `#a08d6e` |
| soft        | `#b7c7bd` | `#7c9084` |
| fixture     | `#ffffff` | `#d6dbd8` |
| car         | `#8a9b9f` | `#6a7a7e` |
| pane        | `#7f9aa3` | `#e3c98d` |
| tile        | `#c98a68` | `#a06a50` |
| future      | `#dfe2da` | `#4a5650` |
| select      | `#172824` | `#ffffff` |
| sun         | `#fff4e0` | `#cfd9e6` |

## Type

- **Manrope** 600 to 700 for headings. **Instrument Sans** 400 to 600 for everything else. A monospace only for coordinates, ids and code. All are served from the app.
- Figures are tabular. ₹, m², yd² and ° come from the same fonts; prime marks and arrows use a small symbols subset.
- Homepage headline 56 to 76 px, or 36 to 44 on phones. Page titles 28 to 36, sections 18 to 22, body 16 to 18, controls 14 to 16, notes 12 to 13.
- Sentence case. No small labels above headings.

## Shape and spacing

4 px base with steps of 8, 12, 16, 24, 32 and 48. Corners 8 to 12 px. Shadows only on things that float. No glass, glow, gradient text or grid behind content.

## Motion

120 to 160 ms for press and selection, 180 to 240 ms for panels, 350 to 550 ms for the camera, eased with `cubic-bezier(0.22, 1, 0.36, 1)`. The homepage build takes about seven seconds, plays once, and can be interrupted, replayed or skipped. Models below it build when first seen and turn with the page scroll. With reduced motion every change is immediate. Scenes stop drawing when off screen.

## What the design tools changed

Taste (`design-taste-frontend`) and Impeccable are installed for this project through `skills-lock.json`. They live in `.agents/`, which is not committed and never reaches the app bundle. Impeccable's own installer could not run because its download host is blocked here, so it was installed from its official GitHub repository instead.

![Before on the left, after on the right: homepage and feasibility](docs/design/before-after.webp)

| Screen                           | Before                                                                                      | After                                                                                                  | From              |
| -------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------- |
| Homepage                         | Headline with gradient text over a tilted grid, a “New” pill and four floating figure cards | One headline beside one real 3D model you can turn, with the sample's figures in a caption             | Taste             |
| Homepage                         | A glowing orange button and mono captions such as “scene 1/4”                               | Two plain actions and a quiet sample link                                                              | Taste             |
| Homepage, below the first screen | Repeated feature cards                                                                      | Live models built by the real engine, each with one control that changes it                            | Taste             |
| Feasibility                      | A ring chart and four coloured counts, boxed rows, and the figures bar repeated below       | Failures first, then conflicts, with measured against required in one line; passing checks folded away | Impeccable        |
| Studio                           | Equal weight for about a dozen top-bar controls                                             | Three visible actions, the rest in one labelled menu                                                   | Impeccable        |
| Studio on a phone                | Tabs cut off at the edge and an orange button covering the content                          | A view picker and a bottom bar with labelled tools                                                     | Impeccable        |
| Plan and 3D                      | No main heading for screen readers                                                          | A heading on every screen                                                                              | Impeccable audit  |
| House, after undo                | The selected room was lost                                                                  | The room stays selected                                                                                | Impeccable polish |

The last Impeccable scan reports two notes, both about font choice: Instrument Sans, which the brief asks for, and the existing code font.
