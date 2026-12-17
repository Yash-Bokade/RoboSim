import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const input = resolve(process.argv[2] || join(here, '../../assets'));
const output = resolve(process.argv[3] || join(here, '../../dist/model-review.html'));
const models = [];
const index = resolve(here, '../../dist/robosim-drafts.index.json');
const drafts = await readFile(index,'utf8').then(JSON.parse).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
for (const entry of (await readdir(input, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
  if (!entry.isDirectory()) continue;
  const folder = join(input, entry.name);
  if (!(await readdir(folder)).includes('part.json')) continue;
  const part = JSON.parse(await readFile(join(folder, 'part.json'), 'utf8'));
  const data = await readFile(join(folder, 'model.glb'));
  if (data.toString('ascii', 0, 4) !== 'glTF' || part.id !== entry.name || part.units !== 'mm' || part.up !== 'Z') {
    throw new Error('Unexpected part format in ' + folder);
  }
  models.push({ ...part, glb: gzipSync(data, { level: 9 }).toString('base64') });
}
if (!models.length) throw new Error('No assets found in ' + input);

// A model review may also include one or more assembled fit samples.
const examples = process.argv[4] || resolve(input, '../examples');
const entries = await readdir(examples, {withFileTypes: true}).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
const titles = {bench: 'LED breadboard circuit', rover: 'Two-wheel rover'};
for (const entry of entries) {
  const folder = join(examples, entry.name);
  if (!entry.isDirectory() || !(await readdir(folder)).includes('assembly.glb')) continue;
  const data = await readFile(join(folder, 'assembly.glb'));
  if (data.toString('ascii', 0, 4) !== 'glTF') throw new Error('Invalid assembly in ' + folder);
  models.push({
    id: 'assembly-' + entry.name, name: titles[entry.name] || entry.name,
    category: 'Assemblies', pins: [], source: 'examples/' + entry.name,
    notes: 'Mechanical fit sample. Individual part contacts are available in the component views.',
    glb: gzipSync(data, {level: 9}).toString('base64'),
  });
}

const bundle = await build({
  entryPoints: [join(here, 'review.js')], bundle: true, minify: true,
  target: 'es2022', format: 'iife', write: false, legalComments: 'inline',
});
const read = file => readFile(join(here, file), 'utf8');
const [readCSS, notices] = await Promise.all([read('review.css'), read('THIRD-PARTY.txt')]);
const html = (await read('index.html'))
  .replace('/* CSS */', () => readCSS)
  .replace('<!-- NOTICES -->', () => '<!--\n' + notices + '\n-->')
  .replace('/* MODELS */', () => JSON.stringify({models,drafts}).replaceAll('<', '\\u003c'))
  .replace('/* JS */', () => bundle.outputFiles[0].text);
await mkdir(resolve(output, '..'), { recursive: true });
await writeFile(output, html);
console.log(models.length, 'models •', (Buffer.byteLength(html) / 1048576).toFixed(2), 'MiB •', output);
