# Design

LandPlan Studio is white and sky blue. The land is a white architectural model, the sky is around it, and the interface stays quiet.

## Homepage

The homepage opens at blue hour: a lit house above still water, and in place of its reflection, the drawing of the same house. That is the product in one picture. The idea came from five references (Vantara, Aurelia, Homez, Luxiq, 111 West 57th): one building, very large type, and type and building sharing the frame. No image, text or layout is taken from them.

- The house is modelled for this page in `scripts/landing/villa.ts` with the app's own materials and furniture: a jaali screen, a tree in an open court, and ghat steps to the water. It is an illustration, not output from the house planner. The night aerial and the living room are taken from the app.
- The opening, the study, the aerial and the closing band stay dark in both themes through `data-scheme="dark"`. Everything else follows the theme.
- Headings and large figures are Inter at 600, set tight.
- Sky and water use gradients. The rest of the product still uses none.
- The drawing appears once under the waterline when the page opens. With reduced motion it is simply there.

To redraw the pictures, run `npm run dev`, then:

```bash
node scripts/landing/render.mjs shots/landing hero "az=20&fov=23&dist=58&eye=1.2&lift=-0.045&cx=1.05&lines=1&dpr=2" 1600 1040
```

```bash
python scripts/landing/compose.py shots/landing hero public
```

`scripts/landing/scenes.mjs` takes the raw aerial and living room pictures.

## Studio

The homepage shows a building and, under the waterline, the drawing of it. The Studio keeps both halves: the plan is the finished drawing, and CAD tools turn the same plan into line work on night blue.

- The header is the homepage sky (`.dusk-bar`, `.dusk-tabs` in `src/styles/site.css`), dark in both themes. The open view sits on the amber horizon line, the only amber in the app.
- `src/engine/drawing.ts` works out block outlines, road and edge labels, number sizes and trees. The screen and the printed sheets both read it.
- Three line weights: plot 0.7, block 1.1, boundary 2.6. A label appears only when its own space has room for it.
- Trees are illustration. They do not change any figure.
- The CAD sheet is the class `.sheet` with `data-scheme="dark"`. Its tools are docked, so nothing covers the drawing.

## Colour decision

**Chosen: white and sky blue** (background `#FFFFFF`, text `#08243C`, action `#0878BD`, selection tint `#DCF1FE`, sky `#6FC6F7`).

![White and sky blue on the homepage, plan, floor plan, checks and chart](docs/design/sky.webp)

Three palettes were rendered first on the same five views, and warm paper and pine was picked. On review the cream and light orange felt ordinary, so all three were turned down for a white and sky blue world with no cream, orange or terracotta.

![The first round: pine, ink blue and teal](docs/design/palettes.webp)

- **Warm paper and pine**: clear on the plan, but the cream ground and rust accent were the look to avoid.
- **Porcelain and ink blue**: right family, too heavy. The rust accent stayed.
- **Limestone and deep teal**: cream ground, and teal reads as water next to a lake.

How blue stays readable when almost everything is blue:

- Plot sizes run from pale to deep blue, so a darker plot is a larger plot. Every plot also has its number.
- The selected plot has a dark navy outline with a white halo. Mortgaged plots are hatched.
- Lakes are a stronger blue than any plot and sit inside a hatched violet buffer. Parks stay a cool green, because a blue park would read as water.
- Failures stay red. Warnings are slate blue. Every state has an icon and a word.
- Bright sky blue is a background only. Buttons use a deeper blue so white text passes.

### Contrast

Text needs 4.5. Large text, controls and graphics need 3.

| Pair                      | Needs | Light | Dark  |
| ------------------------- | ----- | ----- | ----- |
| ink on ground             | 4.5   | 15.81 | 16.71 |
| ink on surface            | 4.5   | 15.81 | 14.96 |
| muted on ground           | 4.5   | 6.39  | 9.7   |
| muted on sunken           | 4.5   | 5.88  | 7.17  |
| on-action on action       | 4.5   | 4.74  | 8.72  |
| on-action on action-hover | 4.5   | 6.51  | 10.34 |
| action-ink on ground      | 4.5   | 5.78  | 11.19 |
| action-ink on tint        | 4.5   | 4.97  | 7.11  |
| ink on tint               | 4.5   | 13.6  | 10.63 |
| pass-ink on surface       | 4.5   | 6.8   | 9.36  |
| fail-ink on surface       | 4.5   | 7.83  | 8.39  |
| warn-ink on surface       | 4.5   | 8.33  | 10.31 |
| warn-ink on ground        | 4.5   | 8.33  | 11.51 |
| conflict on surface       | 3     | 6.25  | 7.93  |
| info on surface           | 3     | 4.74  | 10.02 |
| line-strong on surface    | 3     | 3.59  | 4.81  |
| line-strong on ground     | 3     | 3.59  | 5.37  |
| focus on ground           | 3     | 4.74  | 11.19 |
| select on paper           | 3     | 15.81 | 17.32 |
| accent on surface         | 3     | 3.91  | 7.75  |
| chart-1 on surface        | 3     | 4.74  | 8.45  |
| chart-2 on surface        | 3     | 15.81 | 14.96 |
| chart-3 on surface        | 3     | 3.37  | 4.59  |
| chart-4 on surface        | 3     | 4.59  | 6.77  |
| chart-5 on surface        | 3     | 3.87  | 7.55  |
| chart-axis on surface     | 4.5   | 4.74  | 8.68  |

Checked in greyscale and with simulated deuteranopia, protanopia and tritanopia.

![Plan and feasibility in greyscale and three colour-vision simulations](docs/design/colour-vision.webp)

## One source

`src/theme/tokens.ts` holds every colour, room fill, 3D material, easing and duration. `npm run theme` writes `src/styles/theme.css`. SVG, charts and the 3D scenes read the same file, and `src/theme/print.ts` holds the fixed colours for exported sheets. A test fails if the CSS and the tokens differ.

Light is the first-visit default. A saved choice is applied before the first paint, on every page.

### Roles

| Role         | Light                   | Dark                   |
| ------------ | ----------------------- | ---------------------- |
| fail         | `#b3261e`               | `#ee7f86`              |
| fail-ink     | `#9f1f18`               | `#f7a4a9`              |
| warn         | `#3f6391`               | `#9db9e0`              |
| warn-ink     | `#2f4f7a`               | `#b9d0ee`              |
| conflict     | `#5a55b0`               | `#b3aef2`              |
| info         | `#0878bd`               | `#8dd4fb`              |
| unknown      | `#5f7688`               | `#8fa8bb`              |
| paper        | `#ffffff`               | `#081c2c`              |
| grid         | `#e6f1f9`               | `#12304a`              |
| label        | `#ffffff`               | `#0f2a3f`              |
| scrim        | `rgba(8, 36, 60, 0.38)` | `rgba(2, 9, 16, 0.62)` |
| band-1       | `#b5def6`               | `#2d6e98`              |
| band-2       | `#7cc0ea`               | `#3f8fc4`              |
| band-3       | `#4a97d1`               | `#66b3e6`              |
| band-4       | `#7d8ed8`               | `#8a97e2`              |
| band-irr     | `#aebcc8`               | `#5e7588`              |
| road         | `#eef3f7`               | `#16324a`              |
| road-edge    | `#a5bacb`               | `#48698a`              |
| park         | `#cdeedd`               | `#1c4a42`              |
| park-edge    | `#4fa283`               | `#5fb596`              |
| water        | `#58b4e6`               | `#1c6fa3`              |
| util         | `#dde6ee`               | `#25394b`              |
| social       | `#dedff6`               | `#2f3360`              |
| buffer       | `#5a55b0`               | `#b3aef2`              |
| mortgage     | `#24435f`               | `#d5e8f6`              |
| chart-2      | `#08243c`               | `#edf7fe`              |
| chart-3      | `#3c93cc`               | `#3f8fc4`              |
| chart-4      | `#6d6cc2`               | `#a29ff0`              |
| chart-5      | `#25917c`               | `#63c2a0`              |
| chart-axis   | `#5f7688`               | `#a6c1d6`              |
| st-available | `#4aa384`               | `#63c2a0`              |
| st-held      | `#8b86d8`               | `#aaa5f0`              |
| st-booked    | `#3c93cc`               | `#67b7ea`              |
| st-sold      | `#8393a1`               | `#8ba0b1`              |
| st-mortgaged | `#3f5b76`               | `#8fb0cb`              |
| sky-top      | `#6fc6f7`               | `#0b3d63`              |
| sky-mid      | `#b9e4fc`               | `#0a2a44`              |
| sky-low      | `#ffffff`               | `#061725`              |
| ground       | `#ffffff`               | `#061725`              |
| surface      | `#ffffff`               | `#0c2233`              |
| sunken       | `#edf7fe`               | `#143149`              |
| line         | `#d2e6f4`               | `#274a65`              |
| line-strong  | `#6b8ba4`               | `#6b90ad`              |
| ink          | `#08243c`               | `#edf7fe`              |
| muted        | `#46627a`               | `#a6c1d6`              |
| action       | `#0878bd`               | `#67c5f8`              |
| action-hover | `#06629b`               | `#8dd4fb`              |
| on-action    | `#ffffff`               | `#03202f`              |
| action-ink   | `#076aa8`               | `#8dd4fb`              |
| tint         | `#dcf1fe`               | `#123c5a`              |
| accent       | `#0b86d3`               | `#58bdf5`              |
| focus        | `#0878bd`               | `#8dd4fb`              |
| select       | `#08243c`               | `#ffffff`              |
| halo         | `#ffffff`               | `#04111c`              |
| pass         | `#23805f`               | `#63c2a0`              |
| pass-ink     | `#1a674c`               | `#85d4b7`              |
| chart-1      | `#0878bd`               | `#67c5f8`              |

| Room      | Light     | Dark      |
| --------- | --------- | --------- |
| living    | `#d6ecfb` | `#173c57` |
| dining    | `#e4f3fd` | `#1a3a50` |
| kitchen   | `#c8e4f5` | `#1c4660` |
| utility   | `#e5edf4` | `#20323f` |
| bedroom   | `#dde5fb` | `#25335a` |
| bath      | `#caedf0` | `#14444c` |
| hall      | `#f5f9fc` | `#132a3b` |
| stairs    | `#e2eaf1` | `#1c3242` |
| lift      | `#d5dfe8` | `#263d4e` |
| puja      | `#e6dffa` | `#352f5a` |
| study     | `#e2e3f9` | `#2d3058` |
| store     | `#e8eef3` | `#22323f` |
| courtyard | `#d2efe0` | `#1a4539` |
| balcony   | `#e0f4ea` | `#1d4238` |
| parking   | `#e5ebf0` | `#213442` |
| terrace   | `#edf4f9` | `#182c3b` |

| 3D material | Light     | Dark      |
| ----------- | --------- | --------- |
| sky         | `#e3f3fe` | `#061725` |
| soil        | `#e9f4fc` | `#0b2133` |
| site        | `#f3f9fd` | `#12304a` |
| road        | `#cbdce9` | `#24465f` |
| kerb        | `#b3c7d6` | `#35597a` |
| park        | `#bde5d0` | `#1f5a4b` |
| tree        | `#6fbb98` | `#4f9c80` |
| trunk       | `#8ba2b4` | `#55708a` |
| water       | `#6dbfec` | `#1c6fa3` |
| plot        | `#ffffff` | `#1f4563` |
| plotEdge    | `#9ab8ce` | `#4d7596` |
| wall        | `#ffffff` | `#dbe9f4` |
| wallCut     | `#08243c` | `#04111c` |
| slab        | `#dde9f2` | `#87a2b8` |
| floor       | `#e6f3fc` | `#7fa3bf` |
| roof        | `#dfebf4` | `#6d8ba3` |
| glass       | `#a4d7f4` | `#7fc3ea` |
| frame       | `#48677f` | `#2b4760` |
| door        | `#3c93cc` | `#3f8fc4` |
| stair       | `#d0dfea` | `#7893a9` |
| furniture   | `#c3dcee` | `#7ea3bf` |
| soft        | `#a3cae6` | `#6a96b7` |
| fixture     | `#ffffff` | `#dbe8f2` |
| car         | `#7698b5` | `#5d7f9c` |
| pane        | `#7cb7dc` | `#c9ebff` |
| tile        | `#58b4ee` | `#2f86bd` |
| future      | `#eff7fd` | `#35566f` |
| select      | `#08243c` | `#ffffff` |
| sun         | `#ffffff` | `#cfe6f8` |

## Type

- **Inter** for everything: 600 to 700 for headings, 400 to 600 for the rest, with its optical sizes. Coordinates, ids and code use its tabular figures and slashed zero. It is served from the app. Printed sheets (PDF, SVG, DXF) keep the standard Helvetica set.
- Figures are tabular. ₹, m², yd² and °, prime marks and arrows are all Inter.
- Homepage headline 44 to 136 px, section titles 32 to 60. App page titles 28 to 36, sections 18 to 22, body 16 to 18, controls 14 to 16, notes 12 to 13.
- Sentence case. No small labels above headings.

## Shape and spacing

4 px base with steps of 8, 12, 16, 24, 32 and 48. Corners 8 to 12 px in the app. The homepage uses rules and space instead of cards. Shadows only on things that float. No glass, glow, or gradient text. No gradients outside the homepage sky and water.

## Motion

120 to 160 ms for press and selection, 180 to 240 ms for panels, 350 to 550 ms for the camera, eased with `cubic-bezier(0.22, 1, 0.36, 1)`. The homepage draws its reflection once on opening; after that the plan answers the visitor's controls. With reduced motion every change is immediate. Scenes stop drawing when off screen.

## What the design tools changed

This section records the earlier redesign. The homepage it describes has since been replaced by the yield study.

Taste (`design-taste-frontend`) and Impeccable are installed for this project through `skills-lock.json`. They live in `.agents/`, which is not committed and never reaches the app bundle. Impeccable's own installer could not run because its download host is blocked here, so it was installed from its official GitHub repository instead.

![Before on the left, after on the right: homepage and feasibility](docs/design/before-after.webp)

| Screen                           | Before                                                                                      | After                                                                                                               | From              |
| -------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Homepage                         | Headline with gradient text over a tilted grid, a “New” pill and four floating figure cards | A headline up to 216 px in one sky, with a real 3D model you can turn standing under it                             | Taste             |
| Homepage                         | A glowing orange button and mono captions such as “scene 1/4”                               | Two plain actions and a quiet sample link                                                                           | Taste             |
| Homepage, below the first screen | Repeated feature cards                                                                      | A scroll story where the model follows the text, then a full-width price skyline and live models with real controls | Taste             |
| Feasibility                      | A ring chart and four coloured counts, boxed rows, and the figures bar repeated below       | Failures first, then conflicts, with measured against required in one line; passing checks folded away              | Impeccable        |
| Studio                           | Equal weight for about a dozen top-bar controls                                             | Three visible actions, the rest in one labelled menu                                                                | Impeccable        |
| Studio on a phone                | Tabs cut off at the edge and an orange button covering the content                          | A view picker and a bottom bar with labelled tools                                                                  | Impeccable        |
| Plan and 3D                      | No main heading for screen readers                                                          | A heading on every screen                                                                                           | Impeccable audit  |
| House, after undo                | The selected room was lost                                                                  | The room stays selected                                                                                             | Impeccable polish |

The last Impeccable scan reports two notes, both about font choice: Instrument Sans, which the brief asks for, and the existing code font.
