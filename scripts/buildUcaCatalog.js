/**
 * Extracts the official UCA resource hierarchy from an ENT resources HTML dump
 * into a compact JSON tuple array: [id, parentId, label, selectable (0|1)].
 *
 * Usage: node scripts/buildUcaCatalog.js [path-to-pagesource.html]
 */
const fs = require('node:fs');
const path = require('node:path');

const inputPath = process.argv[2];
const outputPath = path.resolve(__dirname, '../src/data/ucaCatalog.json');

if (!inputPath) {
  console.error('Usage: node scripts/buildUcaCatalog.js <path-to-pagesource.html>');
  process.exit(1);
}

function unescapeHtml(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'");
}

/**
 * Repairs UTF-8 -> ISO-8859-1 "??" mojibake produced by the UCA ENT resource page.
 */
function repairFrenchAccents(raw) {
  let s = raw.replace(/\s+/g, ' ').trim();
  if (!s.includes('??')) return s;

  // Specific French character cases before defaulting remaining "??" to "é"
  s = s
    .replace(/(^|\s)\?\?(\s|$)/g, '$1à$2')
    .replace(/\b([Ff]ran)\?\?(ais)/g, '$1ç$2')
    .replace(/\b([Cc]ontr)\?\?(l)/g, '$1ô$2')
    .replace(/\b([Pp])\?\?(le)\b/g, '$1ô$2')
    .replace(/\b([Dd]ipl)\?\?(m)/g, '$1ô$2')
    .replace(/\b([Cc]oll)\?\?(ge)/g, '$1è$2')
    .replace(/\b([Tt]h)\?\?(me)/g, '$1è$2')
    .replace(/\b([Ss]c)\?\?(ne)/g, '$1è$2')
    .replace(/\b([Aa]cc)\?\?(s)\b/g, '$1è$2')
    .replace(/\b([Pp]rogr)\?\?(s)\b/g, '$1è$2')
    .replace(/\b([Cc]ongr)\?\?(s)\b/g, '$1è$2')
    .replace(/\b([Ss]yst)\?\?(me)/g, '$1è$2')
    .replace(/\b([Pp]robl)\?\?(me)/g, '$1è$2')
    .replace(/\b([Mm]ati)\?\?(re)/g, '$1è$2')
    .replace(/\b([Ff]ili)\?\?(re)/g, '$1è$2')
    .replace(/\b([Pp]remi)\?\?(re)/g, '$1è$2')
    .replace(/\b([Cc]arri)\?\?(re)/g, '$1è$2')
    .replace(/\b([123456])\?\?(re|me|e)\b/g, '$1è$2')
    .replace(/\bINSP\?\?/g, 'INSPÉ')
    .replace(/\b\?\?(cole|conom|tud|trang|crit|lectr|nerg|quation|thique|val|vol|tat)/g, 'É$1')
    .replace(/\b([dlDL]')\?\?(cole|conom|tud|trang|crit|lectr|nerg|quation|thique|val|vol|tat)/g, '$1é$2')
    .replace(/\?\?(s|re|me)\b/g, 'è$1')
    .replace(/\?\?/g, 'é');

  return s;
}

const html = fs.readFileSync(inputPath, 'utf8');
const plainHtml = unescapeHtml(html.replace(/<[^>]+>/g, ''));

const divRe =
  /<div\s+class="checkbox[^"]*"[^>]*data-id="(\d+)"\s+data-parent="(\d*)"[^>]*>([\s\S]*?)<\/div>/g;

const rows = [];
const seenIds = new Set();
let match;

while ((match = divRe.exec(plainHtml)) !== null) {
  const id = Number.parseInt(match[1], 10);
  if (seenIds.has(id)) continue;
  seenIds.add(id);

  const parentId = match[2] ? Number.parseInt(match[2], 10) : 0;
  const inner = match[3];
  const selectable = inner.includes('<input type="checkbox"') ? 1 : 0;
  const labelMatch = /<label[^>]*>([\s\S]*?)<\/label>/.exec(inner);
  const rawLabel = labelMatch
    ? labelMatch[1].replace(/<[^>]+>/g, '')
    : '';
  const label = repairFrenchAccents(rawLabel);

  if (!label) continue;
  rows.push([id, parentId, label, selectable]);
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(rows), 'utf8');

const sizeKb = (fs.statSync(outputPath).size / 1024).toFixed(1);
const rootCount = rows.filter((r) => r[1] === 0).length;
console.log(
  `Wrote ${rows.length} UCA nodes (${rootCount} roots) to ${outputPath} (${sizeKb} KB)`,
);
