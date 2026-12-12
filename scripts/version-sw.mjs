import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const assets = (await readdir('dist/assets')).sort();
const hash = createHash('sha256');
for (const name of ['index.html', 'app.html', 'manifest.json', ...assets.map(name => `assets/${name}`)]) {
  hash.update(await readFile(`dist/${name}`));
}
const sw = await readFile('dist/sw.js', 'utf8');
hash.update(sw);
await writeFile('dist/sw.js', sw.replace('__BUILD_ID__', hash.digest('hex').slice(0, 16)).replace('/* BUILD_ASSETS */', ', ' + assets.map(name => JSON.stringify('/assets/' + name)).join(', ')));
