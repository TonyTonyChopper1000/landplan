import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import custom from '../furniture/custom.json';
import kit from '../furniture/kit.json';
import { CATEGORIES } from '../furniture/catalog';

type Entry = { id: string; file: string; category: string; size: number[]; replaces?: string };
describe('added furniture', () => {
  it('every entry has its model, a real size and a known place', () => {
    for (const i of custom as unknown as Entry[]) {
      expect(existsSync(`public/models/house/${i.file}`), i.file).toBe(true);
      expect(
        i.size.every((v) => v > 0 && v < 8),
        i.id,
      ).toBe(true);
      expect(CATEGORIES).toContain(i.category);
      expect(kit.some((k) => k.id === (i.replaces ?? i.id))).toBe(!!i.replaces);
    }
  });
  it('refuses what is not furniture, and says why', () => {
    const run = (...a: string[]) => {
      try {
        execFileSync('node', ['scripts/kit-add.mjs', ...a], { stdio: 'pipe' });
        return 'accepted';
      } catch (e) {
        return String((e as { stderr: Buffer }).stderr);
      }
    };
    expect(run('package.json', '--name', 'Not a model')).toMatch(/not a \.glb/);
    expect(run('missing.glb')).toMatch(/no file/);
    expect(run('public/models/house/kit.glb', '--replaces', 'throne')).toMatch(/No kit piece/);
  });
});
