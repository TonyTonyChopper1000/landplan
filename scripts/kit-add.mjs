// Adds a model made in Blender (or anywhere else) to the furniture catalogue.
//   npm run kit:add -- sofa.glb --name "Corner sofa" --category Living
//   npm run kit:add -- bed.glb --replaces bed_double        use it wherever the planner puts that kit piece
//   npm run kit:add -- --remove corner_sofa
// Options: --scale 0.01 (model drawn in centimetres), --turn 90 (degrees, until the front faces -Y in Blender),
// --z 1.4 or --z ceiling (hangs), --flat (takes no floor space, like a rug), --stretch (may be made wider).
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIST = join(ROOT, 'src/house/furniture/custom.json');
const KIT = join(ROOT, 'src/house/furniture/kit.json');
const DIR = join(ROOT, 'public/models/house');

const stop = (m) => {
  console.error(m);
  process.exit(1);
};

const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const local = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [a, b, c] = n.scale ?? [1, 1, 1];
  const [i, j, k] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0,
    2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0,
    2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0,
    i, j, k, 1,
  ]; // prettier-ignore
};
/** Outer size of a GLB in its own units, x across, y up, z to the front. */
export function measure(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'glTF')
    stop('That is not a .glb file. In Blender: File, Export, glTF 2.0, format "glTF Binary".');
  const g = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  const cannot = (g.extensionsRequired ?? []).filter((e) => /draco|ktx|basisu/i.test(e));
  if (cannot.length)
    stop(
      `The file uses ${cannot.join(', ')}, which the planner does not read. Export it without compression.`,
    );
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const whole = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
  let faces = 0;
  const visit = (i, m) => {
    const n = g.nodes[i];
    const t = mul(m, local(n));
    for (const p of n.mesh === undefined ? [] : g.meshes[n.mesh].primitives) {
      const a = g.accessors[p.attributes.POSITION];
      const q = a.normalized ? whole[a.componentType] : 1;
      faces += (p.indices === undefined ? a.count : g.accessors[p.indices].count) / 3;
      for (let c = 0; c < 8; c++) {
        const v = [0, 1, 2].map((k) => (c & (1 << k) ? a.max[k] : a.min[k]) / q);
        for (let k = 0; k < 3; k++) {
          const s = t[k] * v[0] + t[4 + k] * v[1] + t[8 + k] * v[2] + t[12 + k];
          lo[k] = Math.min(lo[k], s);
          hi[k] = Math.max(hi[k], s);
        }
      }
    }
    for (const c of n.children ?? []) visit(c, t);
  };
  const one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const i of g.scenes[g.scene ?? 0].nodes) visit(i, one);
  if (!faces) stop('There is no mesh in that file.');
  return {
    size: hi.map((v, k) => v - lo[k]),
    faces,
    bytes: b.length,
    materials: (g.materials ?? []).map((m) => m.name),
  };
}

const args = process.argv.slice(2);
const flags = new Set(['flat', 'stretch']);
const o = {};
let file = null;
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) file = args[i];
  else if (flags.has(args[i].slice(2))) o[args[i].slice(2)] = true;
  else o[args[i].slice(2)] = args[++i];
}
const list = JSON.parse(readFileSync(LIST, 'utf8'));
const kit = JSON.parse(readFileSync(KIT, 'utf8'));
const save = (l) => writeFileSync(LIST, `${JSON.stringify(l, null, 2)}\n`);

if (o.remove) {
  const it = list.find((i) => i.id === o.remove);
  if (!it)
    stop(`No added model is called ${o.remove}. Added: ${list.map((i) => i.id).join(', ') || 'none'}.`);
  save(list.filter((i) => i !== it));
  rmSync(join(DIR, it.file), { force: true });
  console.log(`Removed ${it.name}.`);
  process.exit(0);
}
if (!file)
  stop(
    'Give the .glb file to add, for example: npm run kit:add -- sofa.glb --name "Corner sofa" --category Living',
  );
if (!existsSync(file)) stop(`There is no file at ${file}.`);
const was = o.replaces && kit.find((i) => i.id === o.replaces);
if (o.replaces && !was)
  stop(`No kit piece is called ${o.replaces}. They are: ${kit.map((i) => i.id).join(', ')}.`);
const name = o.name ?? was?.name ?? basename(file, '.glb').replace(/[_-]+/g, ' ');
const id = name
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '_')
  .replace(/^_|_$/g, '');
if (!id) stop('Give it a name with letters or numbers: --name "Corner sofa".');
if (!was && kit.some((i) => i.id === id))
  stop(`The kit already has a ${id}. Pick another --name, or use --replaces ${id}.`);
const category = o.category ?? was?.category ?? 'Living';
const known = [...new Set(kit.map((i) => i.category))].filter((c) => c !== 'Hidden');
if (!was && !known.includes(category)) stop(`Pick a --category from: ${known.join(', ')}.`);
const scale = Number(o.scale ?? 1);
const turn = Number(o.turn ?? 0);
if (!(scale > 0) || turn % 90) stop('--scale must be above 0, and --turn a multiple of 90.');
const m = measure(file);
const [x, h, z] = m.size.map((v) => +(v * scale).toFixed(3));
const size = turn % 180 ? [z, x, h] : [x, z, h];
if (Math.max(...size) > 8 || Math.max(...size) < 0.05)
  stop(
    `It measures ${size.join(' x ')} m, which is not the size of furniture. Set --scale (0.01 if it was drawn in centimetres).`,
  );
const hang = o.z === undefined ? undefined : o.z === 'ceiling' ? 'ceiling' : Number(o.z);
const entry = {
  id,
  name,
  category,
  size,
  centre: [0, 0],
  file: `custom/${id}.glb`,
  ...(scale !== 1 ? { scale } : {}),
  ...(turn ? { turn } : {}),
  ...(was ? { replaces: was.id } : {}),
  ...(hang !== undefined ? { z: hang } : {}),
  ...(o.flat || hang === 'ceiling' || typeof hang === 'number' ? { solid: false } : {}),
  ...(o.stretch ? { stretch: true } : {}),
};
mkdirSync(join(DIR, 'custom'), { recursive: true });
copyFileSync(file, join(DIR, entry.file));
save([...list.filter((i) => i.id !== id && !(was && i.replaces === was.id)), entry]);
console.log(
  `Added ${name}: ${size[0]} m wide, ${size[1]} m deep, ${size[2]} m high, ${Math.round(m.faces)} triangles.`,
);
if (was) console.log(`It now stands wherever the planner puts the ${was.name.toLowerCase()}.`);
if (m.bytes > 1.5e6 || m.faces > 40000)
  console.log('It is heavy for a web page. Under 40,000 triangles and 1.5 MB keeps the walkthrough smooth.');
