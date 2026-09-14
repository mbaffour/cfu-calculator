// Twin-sync check: CFU Calculator and PFU Calculator (mbaffour/pfu-calculator)
// are two repos carrying one program — colonies instead of plaques, CFU
// instead of PFU, otherwise the same arithmetic and the same export schema
// (see the header comment in each index.html). Nothing enforced that before
// this file. CFU-14 in the 2026-09 audit: "no shared module and no test" —
// a one-sided fix to either repo will silently fork the other.
//
// This script extracts the shared PURE CALCULATION functions (the titer
// formula, the mean/SD/CV formula, count-window/count-parsing/dilution-
// parsing logic, and the CSV/ZIP/xlsx helpers) out of both index.html files,
// normalises away the expected vocabulary difference (cfu<->pfu,
// colonies<->plaques) and, for the one genuine numeric difference (the
// default countable plate window: this repo's 30-300 is the correct CFU
// convention, pfu-calculator's 20-200 is the correct plaque convention —
// see each app's in-app citation), then diffs everything else character
// for character. Any other divergence means a fix landed in one twin and
// not the other, and this fails loudly with the function name and the
// first differing line.
//
// Run with: node tests/twin-check.mjs
// Requires pfu-calculator checked out as a sibling repo (../pfu-calculator
// relative to this repo's root — the layout this author's `repos/` folder
// already uses). If it isn't found, this SKIPS (exit 0) rather than
// failing a build that legitimately doesn't have the other repo checked
// out; run it locally whenever you touch the calculation code in either
// tool.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SELF_HTML = path.join(__dirname, '..', 'index.html');
const TWIN_HTML = path.join(__dirname, '..', '..', 'pfu-calculator', 'index.html');

// Functions/consts that ARE the shared calculation logic: the titer
// formula, the stats (mean/SD/CV) formula, count-window and count/dilution
// parsing, and the export helpers those numbers flow through. Deliberately
// excludes rendering (renderQuick/renderSamples/...), state shape (defState,
// LS_KEY) and anything else that's allowed to differ between the two UIs.
const SHARED_FNS = [
  ['cfuOf', 'pfuOf'],
  ['cfuStats', 'pfuStats'],
  ['countWindow', 'countWindow'],
  ['countFlag', 'countFlag'],
  ['dilLabel', 'dilLabel'],
  ['dilHeaderLabel', 'dilHeaderLabel'],
  ['sci', 'sci'],
  ['parseCount', 'parseCount'],
  ['parseDilution', 'parseDilution'],
  ['dosDateTime', 'dosDateTime'],
  ['csvCell', 'csvCell'],
  ['crc32', 'crc32'],
  ['enc', 'enc'],
  ['zip', 'zip'],
  ['buildXlsx', 'buildXlsx'],
  ['_sheetXml', '_sheetXml'],
  ['_xmlEsc', '_xmlEsc'],
  ['_colName', '_colName'],
  ['sampleCalc', 'sampleCalc'],
  ['repFlag', 'repFlag'],
];

function extractScript(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (!scripts.length) throw new Error('No <script> block found in ' + htmlPath);
  return scripts[scripts.length - 1][1];
}

// Pull `function NAME(...){ ... }` (balanced-brace) out of source, starting
// from the function keyword. Returns null if not found.
function extractFn(src, name) {
  const re = new RegExp('(?:^|\\n)((?:function\\s+' + name + '\\s*\\([^)]*\\)\\s*\\{)|(?:const\\s+' + name + '\\s*=\\s*[^;]*=>\\s*\\{?))');
  const m = re.exec(src);
  if (!m) return null;
  const start = m.index + m[0].indexOf(m[1]);
  const braceStart = src.indexOf('{', start);
  if (braceStart === -1) return null;
  let depth = 0, i = braceStart;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return src.slice(start, i).trim();
}

// Normalise the expected, deliberate vocabulary difference between the two
// twins so the diff below catches only REAL drift, not "colonies" vs
// "plaques" or "cfuOf" vs "pfuOf". Case-preserving replacement.
// "cfu"/"pfu" are replaced wherever they occur (including mid-identifier,
// e.g. cfuOf/cfuTxt/cfu_v1 vs pfuOf/pfuTxt/pfu_v1) since in this codebase
// they are always the domain prefix, never part of an unrelated word.
// "colonies"/"colony"/"plaques"/"plaque" are replaced whole-word only,
// case-insensitively, so "Colonies" in an error message also normalises.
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
  s = normalizeWord(s, 'cfu', 'titer', false);
  s = normalizeWord(s, 'pfu', 'titer', false);
  s = normalizeWord(s, 'colonies', 'counts', true);
  s = normalizeWord(s, 'colony', 'count', true);
  s = normalizeWord(s, 'plaques', 'counts', true);
  s = normalizeWord(s, 'plaque', 'count', true);
  // The one genuine, cited numeric difference: this repo's countable PLATE
  // window is 30-300 (the CFU convention); the PFU twin's is 20-200 (the
  // plaque convention). Both are correct for their own domain, so fold
  // both spellings to one token rather than flagging them as drift.
  s = s.replace(/\b30,\s*300\b/g, 'PLATE_WINDOW').replace(/\b20,\s*200\b/g, 'PLATE_WINDOW');
  s = s.replace(/\b30–300\b/g, 'PLATE_WINDOW').replace(/\b20–200\b/g, 'PLATE_WINDOW');
  // Whitespace: collapse trailing spaces per line so reflowed comments
  // don't trip the diff on pure formatting.
  s = s.split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n');
  return s.trim();
}

function main() {
  if (!fs.existsSync(TWIN_HTML)) {
    console.log('twin-check: ' + TWIN_HTML + ' not found — skipping (pfu-calculator not checked out as a sibling repo).');
    process.exit(0);
  }
  const selfSrc = extractScript(SELF_HTML);
  const twinSrc = extractScript(TWIN_HTML);

  let mismatches = 0;
  for (const [selfName, twinName] of SHARED_FNS) {
    const a = extractFn(selfSrc, selfName);
    const b = extractFn(twinSrc, twinName);
    if (!a && !b) {
      console.log('  ?? - ' + selfName + '/' + twinName + ' not found in either file — check SHARED_FNS is still accurate');
      mismatches++;
      continue;
    }
    if (!a || !b) {
      console.log('  FAIL - ' + selfName + '/' + twinName + ': present in one twin, missing in the other');
      mismatches++;
      continue;
    }
    const ca = canonicalize(a.replace(new RegExp('\\b' + selfName + '\\b', 'g'), 'FN'));
    const cb = canonicalize(b.replace(new RegExp('\\b' + twinName + '\\b', 'g'), 'FN'));
    if (ca !== cb) {
      console.log('  FAIL - ' + selfName + '/' + twinName + ' has drifted between the twins:');
      const la = ca.split('\n'), lb = cb.split('\n');
      const n = Math.max(la.length, lb.length);
      for (let i = 0; i < n; i++) {
        if (la[i] !== lb[i]) {
          console.log('    cfu-calculator: ' + (la[i] ?? '<missing line>'));
          console.log('    pfu-calculator: ' + (lb[i] ?? '<missing line>'));
          break;
        }
      }
      mismatches++;
    } else {
      console.log('  ok  - ' + selfName + '/' + twinName + ' match (mod. colonies<->plaques, cfu<->pfu)');
    }
  }

  if (mismatches) {
    console.log('\n' + mismatches + ' function(s) have drifted between cfu-calculator and pfu-calculator.');
    console.log('Port the fix to whichever twin is missing it, or update SHARED_FNS/canonicalize()');
    console.log('in this file if the difference is intentional and should be normalised away.');
    process.exit(1);
  }
  console.log('\nAll shared calculation functions match between cfu-calculator and pfu-calculator.');
  process.exit(0);
}

main();
