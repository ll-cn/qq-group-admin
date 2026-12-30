import { readFile, mkdir, writeFile } from 'node:fs/promises';
let html = await readFile('frontend/index.html', 'utf8');
for (const file of ['panel.js', 'panel.css']) {
  const source = await readFile('frontend/' + file, 'utf8');
  html = html.replace('<!-- ' + file + ' -->', () => source);
}
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
