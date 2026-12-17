import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// A versão do package.json e o nome do cache do service worker precisam
// andar juntos: é o que invalida o cache do PWA a cada release.
describe('versão sincronizada', () => {
  it('public/sw.js usa a mesma versão do package.json', () => {
    const root = resolve(__dirname, '../..');
    const pkg = JSON.parse(
      readFileSync(resolve(root, 'package.json'), 'utf-8'),
    ) as { version: string };
    const sw = readFileSync(resolve(root, 'public/sw.js'), 'utf-8');
    expect(sw).toContain(`zendex-editor-v${pkg.version}`);
  });
});
