// Twin-sync check: CFU Calculator and PFU Calculator (mbaffour/pfu-calculator)
// are two repos carrying one program — colonies instead of plaques, CFU
// instead of PFU, otherwise the same arithmetic, the same page code and the same
// export schema (see the header comment in each index.html). A one-sided fix to either
// repo silently forks the other (CFU-14 in the 2026-09 audit).
//
// This script extracts the code the two apps share out of both index.html files —
// the calculation and parsing functions, the export builders (rawRows, sumRows,
// toCsv, the xlsx/zip writers), the state loader, the page-patching and render
// functions, the event handlers (the whole `window.APP` object), the constants
// that steer them (FOLD_THRESHOLD, K_MAX/K_WARN, SPOT_VOL_WARN, APP_VERSION,
// SD_TYPE) and the <style> block — normalises away the expected vocabulary
// difference (cfu<->pfu, colonies<->plaques) and the one cited numeric
// difference (the default countable plate window: 20-200 for plaques, 30-300 for
// colonies), then diffs everything else character for character. Any other
// divergence means a fix landed in one twin and not the other, and this fails
// loudly with the name and the first differing line.
//
// Run with: node tests/twin-check.mjs
// The sibling repo is looked for at ../pfu-calculator (the layout of this author's
// `repos/` folder); set TWIN_DIR=/path/to/pfu-calculator to point elsewhere. If it is
// not found this SKIPS (exit 0) so a checkout without the sibling still builds —
// except under CI=1, where a missing sibling is a FAILURE (exit 1), so a CI run can
// never pass without having compared the twins.
//
// Not covered, on purpose: renderSettings (its hint text cites a different source
// for each window), the static HTML copy, and the CSS-independent page text.
//
// This file is intentionally near-identical to pfu-calculator's tests/twin-check.mjs
// (same mechanism, self/twin swapped) — that symmetry is the point.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SELF_HTML = path.join(__dirname, '..', 'index.html');
const TWIN_ROOT = process.env.TWIN_DIR ? path.resolve(process.env.TWIN_DIR) : path.join(__dirname, '..', '..', 'pfu-calculator');
const TWIN_HTML = path.join(TWIN_ROOT, 'index.html');

// Functions that ARE the shared logic. [self name, twin name]; only the two titer
// functions are named differently.
const SHARED_FNS = [
  ['cfuOf', 'pfuOf'],
  ['cfuStats', 'pfuStats'],
  ...[
    'countWindow', 'countFlag', 'dilLabel', 'dilHeaderLabel', 'sci', 'parseCount',
    'parseVolume', 'parseFactor', 'parseDilution', 'dosDateTime', 'csvCell', 'crc32', 'enc',
    'zip', 'buildXlsx', '_sheetXml', '_xmlEsc', '_colName', 'defWindow', 'defRep', 'defState',
    'normState', 'load', 'sampleCalc', 'repFlag', 'newRep', 'applyDefault',
    'release', 'flushRender', 'watchPage', 'inSamples', 'focusAfterDelete', 'setHtml', 'patchKids', 'patchEl', 'modeChips', 'renderQuick', 'renderSamples',
    'renderSummary', 'render', 'rawRows', 'sumRows', 'toCsv', 'csvFile', 'toast', 'baseName',
  ].map((n) => [n, n]),
];
// `const NAME=...;` constants (a name listed here also covers a second constant on the same line).
const SHARED_CONSTS = ['APP_VERSION', 'SD_TYPE', 'FOLD_THRESHOLD', 'K_MAX', 'SPOT_VOL_WARN', 'LS_KEY'];

function extractScript(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (!scripts.length) throw new Error('No <script> block found in ' + htmlPath);
  return scripts[scripts.length - 1][1];
}
function extractStyle(htmlPath) {
  const m = fs.readFileSync(htmlPath, 'utf8').match(/<style>([\s\S]*?)<\/style>/);
  if (!m) throw new Error('No <style> block found in ' + htmlPath);
  return m[1];
}
function balanced(src, start) {
  const braceStart = src.indexOf('{', start);
  if (braceStart === -1) return null;
  let depth = 0, i = braceStart;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return src.slice(start, i).trim();
}
// Pull `function NAME(...){ ... }` (balanced-brace) out of source. Null if not found.
function extractFn(src, name) {
  const re = new RegExp('(?:^|\\n)((?:function\\s+' + name + '\\s*\\([^)]*\\)\\s*\\{)|(?:const\\s+' + name + '\\s*=\\s*[^;]*=>\\s*\\{?))');
  const m = re.exec(src);
  if (!m) return null;
  return balanced(src, m.index + m[0].indexOf(m[1]));
}
// `const NAME = ... ;` up to the first `;` that ends a line.
function extractConst(src, name) {
  const m = new RegExp('(?:^|\\n)(const\\s+' + name + '\\s*=[\\s\\S]*?;)[ \\t]*\\n').exec(src);
  return m ? m[1].trim() : null;
}
// The whole `window.APP={ ... };` handler object.
function extractApp(src) {
  const i = src.indexOf('window.APP={');
  return i === -1 ? null : balanced(src, i);
}

// Normalise the expected, deliberate vocabulary difference between the two twins so
// the diff below catches only REAL drift. Case-preserving replacement. "pfu"/"cfu"
// are replaced wherever they occur (they are always the domain prefix here, e.g.
// pfuOf/pfuTxt/pfu_v1); "plaques"/"colonies" etc. whole-word only.
function normalizeWord(s, word, replacement, wholeWord) {
  const re = new RegExp(wholeWord ? '\\b' + word + '\\b' : word, 'gi');
  return s.replace(re, (m) => {
    if (m === m.toUpperCase()) return replacement.toUpperCase();
    if (m[0] === m[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
    return replacement;
  });
}
function canonicalize(src) {
  let s = src;
  s = normalizeWord(s, 'pfu', 'titer', false);
  s = normalizeWord(s, 'cfu', 'titer', false);
  s = normalizeWord(s, 'plaques', 'counts', true);
  s = normalizeWord(s, 'plaque', 'count', true);
  s = normalizeWord(s, 'colonies', 'counts', true);
  s = normalizeWord(s, 'colony', 'count', true);
  // The one genuine, cited numeric difference: the default countable PLATE window
  // is 20-200 for plaques and 30-300 for colonies. Fold both spellings to one token.
  s = s.replace(/\b20,\s*200\b/g, 'PLATE_WINDOW').replace(/\b30,\s*300\b/g, 'PLATE_WINDOW');
  s = s.replace(/\b20–200\b/g, 'PLATE_WINDOW').replace(/\b30–300\b/g, 'PLATE_WINDOW');
  // collapse trailing spaces per line so reflowed comments don't trip the diff
  s = s.split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n');
  return s.trim();
}

function compare(label, a, b, selfName, twinName, report) {
  if (!a && !b) { report.push('  ?? - ' + label + ' not found in either file — check the lists in this script are still accurate'); return false; }
  if (!a || !b) { report.push('  FAIL - ' + label + ': present in one twin, missing in the other'); return false; }
  const ca = canonicalize(a.replace(new RegExp('\\b' + selfName + '\\b', 'g'), 'FN'));
  const cb = canonicalize(b.replace(new RegExp('\\b' + twinName + '\\b', 'g'), 'FN'));
  if (ca === cb) { report.push('  ok  - ' + label + ' matches'); return true; }
  report.push('  FAIL - ' + label + ' has drifted between the twins:');
  const la = ca.split('\n'), lb = cb.split('\n');
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if (la[i] !== lb[i]) {
      report.push('    cfu-calculator: ' + (la[i] ?? '<missing line>'));
      report.push('    pfu-calculator: ' + (lb[i] ?? '<missing line>'));
      break;
    }
  }
  return false;
}

function main() {
  if (!fs.existsSync(TWIN_HTML)) {
    console.log('twin-check: ' + TWIN_HTML + ' not found (pfu-calculator is not checked out as a sibling; set TWIN_DIR to point at it).');
    if (process.env.CI) { console.log('twin-check: CI is set, so a missing twin is a failure, not a skip.'); process.exit(1); }
    console.log('twin-check: skipping.');
    process.exit(0);
  }
  const selfSrc = extractScript(SELF_HTML), twinSrc = extractScript(TWIN_HTML);
  const report = [];
  let mismatches = 0, n = 0;
  const check = (ok) => { n++; if (!ok) mismatches++; };

  for (const [selfName, twinName] of SHARED_FNS) check(compare(selfName + '()', extractFn(selfSrc, selfName), extractFn(twinSrc, twinName), selfName, twinName, report));
  for (const c of SHARED_CONSTS) check(compare('const ' + c, extractConst(selfSrc, c), extractConst(twinSrc, c), c, c, report));
  check(compare('window.APP handlers', extractApp(selfSrc), extractApp(twinSrc), 'cfuOf', 'pfuOf', report));
  check(compare('<style> block', extractStyle(SELF_HTML), extractStyle(TWIN_HTML), 'cfu', 'pfu', report));

  console.log(report.join('\n'));
  if (mismatches) {
    console.log('\n' + mismatches + ' of ' + n + ' shared items have drifted between cfu-calculator and pfu-calculator.');
    console.log('Port the fix to whichever twin is missing it, or update the lists / canonicalize()');
    console.log('in this file if the difference is intentional and should be normalised away.');
    process.exit(1);
  }
  console.log('\nAll ' + n + ' shared items match between cfu-calculator and pfu-calculator.');
  process.exit(0);
}

main();
