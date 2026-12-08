// Bundle into a single self-contained web/dist/index.html
import fs from 'node:fs';
import { ordered } from '../src/words.js';
const strip = (s) => s.replace(/^import .*$/gm, '').replace(/^export \{.*$/gm, '').replace(/^export /gm, '');
const worker = [strip(fs.readFileSync('src/shiritori.js', 'utf8')), strip(fs.readFileSync('src/game.js', 'utf8')), fs.readFileSync('web/worker.js', 'utf8')].join('\n');
const words = ordered(JSON.parse(fs.readFileSync('data/words.json', 'utf8')))
  .filter((w) => w.r !== 'しりとり').map((w) => ({ r: w.r, w: w.w, s: w.s }));
const tpl = fs.readFileSync('web/index.html', 'utf8');
// 1) single self-contained file (works from file://)
const html = tpl.replace('/*WORKER_SRC*/""', () => JSON.stringify(worker)).replace('/*WORDS*/[]', () => JSON.stringify(words));
fs.mkdirSync('web/dist/split', { recursive: true });
fs.writeFileSync('web/dist/index.html', html);
console.log('web/dist/index.html', (html.length / 1024).toFixed(0), 'KB', words.length, 'words');
// 2) split build for hosting: page + words.json (one record per line) + worker.js
fs.writeFileSync('web/dist/split/index.html', tpl.replace('/*WORKER_SRC*/""', '""').replace('/*WORDS*/[]', '[]'));
fs.writeFileSync('web/dist/split/words.json', '[\n' + words.map((w) => JSON.stringify(w)).join(',\n') + '\n]\n');
fs.writeFileSync('web/dist/split/worker.js', worker);
console.log('web/dist/split/ written');
