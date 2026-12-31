# Your own furniture from Blender

The house planner has an open slot for models you make. Add one and it appears in **Furnish**, or takes the place of a
kit piece everywhere the planner uses it, in the plan, in 3D and on the walkthrough.

## Make it

- Work in metres. Something drawn in centimetres can be added with `--scale 0.01`.
- The front faces **-Y** (Blender's front view, Numpad 1). If it faces another way, add `--turn 90`, `180` or `270`.
- The origin does not matter: the piece is centred on its spot and stood on the floor.
- Keep it under about 40,000 triangles and 1.5 MB.
- Export with **File, Export, glTF 2.0**, format **glTF Binary (.glb)**, with compression off.

### Colours that follow the look of the house

A material with one of these names takes the house's own finish, and changes with the look (Coastal, Warm modern,
Minimal, Indian heritage). Any other material keeps the colours and textures you gave it.

`wood` `wood_dark` `wood_light` `fabric` `accent` `linen` `lacquer` `stone` `metal` `metal_dark` `brass` `ceramic`
`mirror` `glass` `screen` `lamp` `leaf` `bark` `pot` `soil` `rug` `paint` `rubber` `plastic`

## Add it

A new piece in the catalogue:

```bash
npm run kit:add -- corner-sofa.glb --name "Corner sofa" --category Living
```

In place of a kit piece, wherever the planner puts one:

```bash
npm run kit:add -- my-bed.glb --replaces bed_king
```

Take it out again:

```bash
npm run kit:add -- --remove corner_sofa
```

| Option       | Meaning                                                                               |
| ------------ | ------------------------------------------------------------------------------------- |
| `--category` | Living, Bedroom, Kitchen, Dining, Bathroom, Study, Outdoor, Utility, Puja or Lighting |
| `--z 1.4`    | Hangs on a wall with its underside 1.4 m up. `--z ceiling` hangs it from the ceiling  |
| `--flat`     | Takes no floor space, like a rug                                                      |
| `--stretch`  | May be made wider or narrower                                                         |

The model goes to `public/models/house/custom/` and its entry to `src/house/furniture/custom.json`. Commit both. The
names of the kit pieces are the `id`s in `src/house/furniture/kit.json`.

## The kit itself

The built-in pieces are drawn by Python in `scripts/blender/items.py`. `npm run kit:build` rebuilds
`public/models/house/kit.glb`, the catalogue pictures and `kit.json`, and needs Blender's module (`pip install bpy`).
Add `--blend kit.blend` to that script to save a file you can open and edit in Blender.
