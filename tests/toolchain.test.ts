import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('web toolchain & packaging', () => {
  it('keeps package-lock root metadata in sync with package.json', () => {
    const pkg = JSON.parse(read('package.json'));
    const lock = JSON.parse(read('package-lock.json'));
    expect(lock.name).toBe(pkg.name);
    expect(lock.lockfileVersion).toBe(3);
    expect(lock.packages[''].engines).toEqual(pkg.engines);
    expect(pkg.engines.node).toBe('^22.22.2 || ^24.15.0 || >=26.0.0');
    for (const [name, version] of Object.entries(pkg.devDependencies)) {
      expect(lock.packages[`node_modules/${name}`]).toBeTruthy();
      if (name === 'vitest' || name === 'jsdom') {
        expect(lock.packages[`node_modules/${name}`].version).toBe(version);
      }
    }
  });

  it('exposes runnable dev, typecheck, test, build, and check scripts', () => {
    const { scripts } = JSON.parse(read('package.json'));
    expect(scripts.typecheck).toContain('tsc --noEmit');
    expect(scripts.test).toBe('vitest run');
    expect(scripts.build).toContain('vite build');
    expect(scripts.check).toContain('typecheck');
    expect(scripts.check).toContain('test');
    expect(scripts.check).toContain('vite build');
  });

  it('mounts the root main.tsx entry in index.html', () => {
    const html = read('index.html');
    expect(html).toContain('src="/main.tsx"');
    expect(html).not.toContain('/src/main.tsx');
  });
});
