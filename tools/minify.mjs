// Makes the small CSS and JS the site serves (in public/) from the readable files in src/. Run it after every change in src/.
// It only takes out comments, indents and line breaks that do nothing, so it can't change how the code works.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FILES = ['css/site.css', 'css/paper.css', 'js/site.js'];

export function small(file) {
  const text = readFileSync(join(root, 'src', file), 'utf8'), note = `/* Made from src/${file} by tools/minify.mjs. Edit that file, not this one. */\n`;
  if (file.endsWith('.css')) {
    return note + text.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\/\*[\s\S]*?\*\//g, (all, quoted) => quoted || '')
      .split('\n').map((l) => l.trim()).filter(Boolean).join('\n').replace(/([{};,])\n/g, '$1').replace(/;}/g, '}') + '\n';
  }
  // Only whole lines go, and line breaks stay. That's safe as long as no text in backticks runs over several lines, so check for that.
  const lines = text.split('\n'), out = []; let inNote = false;
  for (const [i, line] of lines.entries()) {
    const l = line.trim();
    if (inNote) { if (l.endsWith('*/')) inNote = false; else if (l.includes('*/')) throw new Error(`${file}:${i + 1}: put code after a comment on its own line`); continue; }
    if (!l || l.startsWith('//')) continue;
    if (l.startsWith('/*')) { if (!l.includes('*/')) { inNote = true; continue; } if (l.endsWith('*/')) continue; }
    if ((l.match(/`/g) || []).length % 2) throw new Error(`${file}:${i + 1}: text in backticks has to stay on one line`);
    out.push(l);
  }
  return note + out.join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of FILES) { const to = join(root, 'public', f); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, small(f)); console.log(`public/${f}`, readFileSync(join(root, 'src', f)).length, 'to', readFileSync(to).length, 'bytes'); }
}
