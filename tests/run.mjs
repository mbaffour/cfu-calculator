// Node test runner for the CFU Calculator's pure calculation code.
// Run with: node tests/run.mjs
//
// This loads the actual code out of index.html (see tests/lib.mjs) so the
// tests exercise the shipped arithmetic, not a reimplementation of it.
// Expected values are hand-computed and shown as arithmetic in comments —
// per the audit, "the arithmetic is the whole product". Ported from the
// PFU Calculator's tests/run.mjs (its phage twin) with colonies in place
// of plaques and the CFU-specific 30-300 countable-plate convention; see
// tests/twin-check.mjs for the test that keeps the two in sync.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadApp } from './lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_PATH = path.join(__dirname, '..', 'index.html');
const A = loadApp(HTML_PATH);
const RAW_HTML = fs.readFileSync(HTML_PATH, 'utf8');

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ok - ' + name); }
  catch (e) { fail++; console.log('  FAIL - ' + name); console.log('    ' + (e && e.message)); }
}
console.log('CFU calculator — tests/run.mjs');

// ── cfuOf: worked examples (same arithmetic as the PFU calculator's audit) ─
test('cfuOf: 55 colonies / 100 µL / 10⁻⁶ = 5.50×10⁸', () => {
  // 55 * 10^6 / (100/1000 mL) = 55,000,000 / 0.1 = 550,000,000
  assert.strictEqual(A.cfuOf(55, 6, 10, 100), 5.5e8);
});
test('cfuOf: 12 colonies / 10 µL / 10⁻⁷ = 1.20×10¹⁰', () => {
  // 12 * 10^7 / (10/1000 mL) = 120,000,000 / 0.01 = 12,000,000,000
  assert.strictEqual(A.cfuOf(12, 7, 10, 10), 1.2e10);
});
test('cfuOf: factor-5 ladder, k=4: 20 colonies / 200 µL / 5⁻⁴', () => {
  // 20 * 5^4 / (200/1000) = 20*625/0.2 = 12500/0.2 = 62500
  assert.strictEqual(A.cfuOf(20, 4, 5, 200), 62500);
});
test('cfuOf: invalid inputs (vol<=0, factor<=1, k<0, non-finite) -> NaN', () => {
  assert.ok(Number.isNaN(A.cfuOf(10, 1, 10, 0)));
  assert.ok(Number.isNaN(A.cfuOf(10, 1, 1, 100)));
  assert.ok(Number.isNaN(A.cfuOf(10, -1, 10, 100)));
  assert.ok(Number.isNaN(A.cfuOf(NaN, 1, 10, 100)));
});

// ── CFU-1 (= PFU-1): zero-count replicates are real observations ───────
test('cfuStats: [5e8, 0, 6e8] now KEEPS the zero (n=3, not n=2)', () => {
  const st = A.cfuStats([5e8, 0, 6e8]);
  // mean = (5e8 + 0 + 6e8) / 3 = 1.1e9 / 3 = 366,666,666.666...
  // sd  = sqrt(sum((x-mean)^2) / (n-1))  [hand-verified with node -e]
  //   x1=5e8: d=1.3333e8  d^2=1.77778e16
  //   x2=0  : d=-3.6667e8 d^2=1.34444e17
  //   x3=6e8: d=2.3333e8  d^2=5.44444e16
  //   sum = 2.06667e17 ; /(n-1=2) = 1.03333e17 ; sqrt = 321,455,025.366...
  assert.strictEqual(st.n, 3);
  assert.ok(Math.abs(st.mean - 366666666.6666667) < 1e-3);
  assert.ok(Math.abs(st.sd - 321455025.36643183) < 1e-3);
  assert.ok(Math.abs(st.cv - 87.66955237266322) < 1e-6);
});
test('cfuStats: all-zero input has mean 0 (caller must detect all-zero separately)', () => {
  const st = A.cfuStats([0, 0, 0]);
  assert.strictEqual(st.n, 3);
  assert.strictEqual(st.mean, 0);
  assert.strictEqual(st.sd, 0);
  assert.ok(Number.isNaN(st.cv)); // cv undefined when mean is 0
});
test('sampleCalc: 50/0/60 colonies (k=6, factor=10, 100 µL) — zero included, not dropped', () => {
  const s = { reps: [A.defRep(6, 100), A.defRep(6, 100), A.defRep(6, 100)] };
  s.reps[0].colonies = 50; s.reps[1].colonies = 0; s.reps[2].colonies = 60;
  A.__setS({ factor: 10 });
  const c = A.sampleCalc(s);
  assert.strictEqual(c.counted, 3, 'all 3 replicates counted, including the zero');
  assert.strictEqual(c.zeroCount, 1);
  assert.strictEqual(c.allZero, false);
  assert.ok(Math.abs(c.st.mean - 366666666.6666667) < 1e-3, 'mean includes the zero plate');
});
test('sampleCalc: all-zero replicates report a detection limit, not mean=0', () => {
  const s = { reps: [A.defRep(6, 100), A.defRep(6, 100)] };
  s.reps[0].colonies = 0; s.reps[1].colonies = 0;
  A.__setS({ factor: 10 });
  const c = A.sampleCalc(s);
  assert.strictEqual(c.allZero, true);
  // detection limit = 1 colony at k=6, 100 µL = 1 * 10^6 / 0.1 = 1e7
  assert.strictEqual(c.limit, 1e7);
  assert.strictEqual(c.zeroCount, 0, 'zeroCount is reported via allZero, not double-counted');
});
test('sampleCalc: TNTC/excluded reps are distinguished from zero-count reps', () => {
  const s = { reps: [A.defRep(6, 100), A.defRep(6, 100), A.defRep(6, 100)] };
  s.reps[0].colonies = 5; s.reps[0].tntc = true; // excluded via TNTC
  s.reps[1].colonies = 0;                          // genuine zero, included
  s.reps[2].colonies = 40;
  A.__setS({ factor: 10 });
  const c = A.sampleCalc(s);
  assert.strictEqual(c.nTntc, 1);
  assert.strictEqual(c.zeroCount, 1);
  assert.strictEqual(c.counted, 2, 'TNTC rep excluded; zero rep counted');
});

// ── CFU-2 (= PFU-2): SD of exactly 0 must render/export as "0", not blank ─
test('sampleCalc: identical replicates give SD exactly 0, and isFinite(0) is true', () => {
  const s = { reps: [A.defRep(6, 100), A.defRep(6, 100)] };
  s.reps[0].colonies = 100; s.reps[1].colonies = 100;
  A.__setS({ factor: 10 });
  const c = A.sampleCalc(s);
  assert.strictEqual(c.st.sd, 0);
  assert.strictEqual(Number.isFinite(c.st.sd), true);
  assert.strictEqual(c.st.sd > 0, false, 'the old buggy test (sd>0) would have hidden this SD');
});
test('sumRows: SD of 0 is exported as the number 0, not blank', () => {
  A.__setS({
    name: 'x', date: '2026-09-12', factor: 10,
    samples: [{ id: 's1', name: 'Sample 1', reps: [A.defRep(6, 100), A.defRep(6, 100)] }],
  });
  const st = A.__getS();
  st.samples[0].reps[0].colonies = 100;
  st.samples[0].reps[1].colonies = 100;
  const rows = A.sumRows();
  const sdIdx = rows[0].indexOf('sd');
  assert.strictEqual(rows[1][sdIdx], 0);
});

// ── CFU-5 (= PFU-5): dilution parsing accepts several equivalent forms ──
test('parseDilution: "6", "-6", "1e-6", "10^-6", "1000000" are all a 10^-6 dilution (k=6)', () => {
  assert.strictEqual(A.parseDilution('6', 10).k, 6);
  assert.strictEqual(A.parseDilution('-6', 10).k, 6);
  assert.strictEqual(A.parseDilution('1e-6', 10).k, 6);
  assert.strictEqual(A.parseDilution('10^-6', 10).k, 6);
  assert.strictEqual(A.parseDilution('1000000', 10).k, 6);
});
test('parseDilution: negative/invalid values are rejected with a message, never clamped to 0', () => {
  assert.ok(A.parseDilution('abc', 10).error);
  assert.ok(A.parseDilution('-6.5', 10).error);
  assert.ok(A.parseDilution('', 10).error);
  // a -6 that does not correspond to a whole power of a non-10 factor is rejected
  assert.ok(A.parseDilution('-6', 5).error);
});
test('dilHeaderLabel: renders from the actual factor, not a hardcoded "10^-k"', () => {
  assert.match(A.dilHeaderLabel(10), /10<sup>-k<\/sup>/);
  assert.match(A.dilHeaderLabel(5), /1\/5<sup>k<\/sup>/);
});

// ── CFU-3 / CFU-4 (= PFU-3/4): configurable, per-replicate count window ──
// Unlike the PFU calculator (whose 30-300 default was the colony-count
// convention borrowed onto plaques), 30-300 IS the correct CFU convention
// here — see the in-app citation (Sutton, J. Validation Technology
// 17(3):42-46, 2011) — so only the "configurable + per-replicate" behaviour
// changed, not the default numbers.
test('countWindow: defaults are 30–300 (plate) and 3–30 (spot) with no S set', () => {
  A.__setS(undefined);
  // Compare as plain arrays: the default is built inside the sandbox's own
  // realm, so a cross-realm deepStrictEqual against a host array literal
  // would (correctly, if confusingly) report a prototype mismatch.
  assert.deepStrictEqual(Array.from(A.countWindow('plate')), [30, 300]);
  assert.deepStrictEqual(Array.from(A.countWindow('spot')), [3, 30]);
});
test('countWindow: configurable via S.window', () => {
  A.__setS({ window: { plate: [25, 250], spot: [5, 50] } });
  assert.deepStrictEqual(Array.from(A.countWindow('plate')), [25, 250]);
  assert.deepStrictEqual(Array.from(A.countWindow('spot')), [5, 50]);
});
test('repFlag: the SAME count flags differently depending on ITS OWN replicate mode', () => {
  A.__setS({ window: A.defWindow() }); // plate 30-300, spot 3-30
  const plateRep = A.defRep(6, 100, 'plate'); plateRep.colonies = 25; // <30 -> low
  const spotRep = A.defRep(6, 10, 'spot'); spotRep.colonies = 25;    // within 3-30 -> ok
  assert.strictEqual(A.repFlag(plateRep).txt, '< 30');
  assert.strictEqual(A.repFlag(spotRep).txt, 'ok');
});

// ── CFU-9 (= PFU-9): non-numeric / comma-decimal counts are rejected ────
test('parseCount: rejects letters and comma-decimals instead of coercing to 0', () => {
  assert.ok(A.parseCount('abc').error);
  assert.ok(A.parseCount('1,5').error);
  assert.strictEqual(A.parseCount('').value, null);
  assert.strictEqual(A.parseCount('55').value, 55);
  assert.ok(A.parseCount('12.6').error); // CAL-R1-07: a decimal is refused, not rounded to 13
  assert.strictEqual(A.parseCount('12.0').value, 12);
});

// ── CFU-10 (= PFU-10): dead defSample() removed ─────────────────────────
test('defSample() is removed (was dead code, unreachable/unused)', () => {
  assert.ok(!/function defSample\(/.test(RAW_HTML), 'defSample should no longer be defined');
});

// ── CFU-11 (= PFU-11): ZIP writer emits a valid (non-zero) DOS date/time ─
test('dosDateTime: encodes a real date and decodes back to it', () => {
  const d = new Date(2026, 8, 12, 10, 30, 44); // 2026-09-12 10:30:44
  const { date, time } = A.dosDateTime(d);
  // hand-computed: date = ((2026-1980)<<9)|((9)<<5)|12 = (46<<9)|(9<<5)|12 = 23552+288+12 = 23852
  //                time = (10<<11)|(30<<5)|(44>>1)   = 20480+960+22        = 21462
  assert.strictEqual(date, 23852);
  assert.strictEqual(time, 21462);
  const yy = 1980 + ((date >> 9) & 0x7f), mm = (date >> 5) & 0xf, dd = date & 0x1f;
  assert.strictEqual(yy, 2026); assert.strictEqual(mm, 9); assert.strictEqual(dd, 12);
  assert.notStrictEqual(date, 0, 'date must not be the old all-zero (invalid 1980-00-00) value');
});
test('zip(): local file header carries a non-zero, valid DOS date (not 1980-00-00)', () => {
  const out = A.zip([{ name: 'hello.xml', data: A.enc('<a/>') }]);
  // Local file header: sig(4) ver(2) flags(2) method(2) time(2) date(2) ...
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const dosTime = dv.getUint16(10, true);
  const dosDate = dv.getUint16(12, true);
  assert.notStrictEqual(dosDate, 0, 'DOS date must not be 0 (decodes to invalid 1980-00-00)');
  const yy = 1980 + ((dosDate >> 9) & 0x7f), mm = (dosDate >> 5) & 0xf, dd = dosDate & 0x1f;
  assert.ok(yy >= 1980 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31, 'decodes to a valid calendar date');
});
test('buildXlsx(): still produces a well-formed ZIP (end-of-central-directory present)', () => {
  const out = A.buildXlsx([{ name: 'Sheet1', rows: [['a', 1]] }]);
  const tail = Buffer.from(out.slice(out.length - 22));
  assert.strictEqual(tail.readUInt32LE(0), 0x06054b50, 'EOCD signature present');
});

// ── regression: CSV formula-injection guard untouched ───────────────────
test('csvCell: still neutralises formula-injection prefixes', () => {
  assert.strictEqual(A.csvCell('=1+1'), '"\'=1+1"');
  assert.strictEqual(A.csvCell(5.5e8), '"550000000"');
});


// ── CAL-R1-02: the raw export must hold the zero a counted-zero replicate scored ──
test('rawRows: 50/0/60 colonies export 5e8, 0, 6e8 — AVERAGE of the raw column equals the Summary mean', () => {
  A.__setS({ name: 'x', date: '2026-12-01', factor: 10,
    samples: [{ id: 's1', name: 'S1', reps: [A.defRep(6, 100), A.defRep(6, 100), A.defRep(6, 100)] }] });
  const st = A.__getS();
  [50, 0, 60].forEach((v, i) => { st.samples[0].reps[i].colonies = v; });
  const raw = A.rawRows(), col = raw[0].indexOf('cfu_per_ml');
  const vals = Array.from(raw.slice(1).map((r) => r[col]));
  // 50*10^6/0.1 = 5e8 ; 0 ; 60*10^6/0.1 = 6e8
  assert.ok(Math.abs(vals[0] - 5e8) < 1e-3 && vals[1] === 0 && Math.abs(vals[2] - 6e8) < 1e-3, JSON.stringify(vals));
  const sum = A.sumRows(), mean = sum[1][sum[0].indexOf('mean_cfu_per_ml')];
  assert.ok(Math.abs(vals.reduce((a, b) => a + b, 0) / vals.length - mean) < 1e-3, 'raw-column mean must equal the Summary mean');
  assert.ok(Math.abs(mean - 366666666.6666667) < 1e-3);
});
test('rawRows: empty, TNTC and excluded replicates stay blank (not 0)', () => {
  A.__setS({ name: 'x', date: '2026-12-01', factor: 10,
    samples: [{ id: 's1', name: 'S1', reps: [A.defRep(6, 100), A.defRep(6, 100), A.defRep(6, 100)] }] });
  const reps = A.__getS().samples[0].reps;
  reps[0].colonies = 5; reps[0].tntc = true; reps[1].colonies = 5; reps[1].excl = true; // reps[2] left empty
  const raw = A.rawRows(), col = raw[0].indexOf('cfu_per_ml');
  assert.deepStrictEqual(Array.from(raw.slice(1).map((r) => r[col])), ['', '', '']);
});


// ── CAL-R1-03: Default vol / New replicate mode must reach the rows ──────
test('Default vol and New replicate mode apply to the empty first row, and to the next row', () => {
  A.__setS(A.defState());
  A.APP.setDefVol(10); A.APP.setMode('spot');
  const s = A.__getS();
  assert.strictEqual(s.samples[0].reps[0].volUl, 10);
  assert.strictEqual(s.samples[0].reps[0].mode, 'spot');
  const n = A.APP.addSample();
  assert.strictEqual(n.reps[0].volUl, 10);
  assert.strictEqual(n.reps[0].mode, 'spot');
});
test('changing Default vol never touches a counted row, but the next new row takes it; later rows inherit', () => {
  A.__setS(A.defState());
  const s = A.__getS(); s.samples[0].reps[0].colonies = 55;
  A.APP.setDefVol(10);
  assert.strictEqual(s.samples[0].reps[0].volUl, 100, 'counted row keeps its 100 µL');
  const a = A.APP.addSample(); assert.strictEqual(a.reps[0].volUl, 10, 'next row takes the new default');
  a.reps[0].volUl = 25;
  const b = A.APP.addSample(); assert.strictEqual(b.reps[0].volUl, 25, 'rows after that inherit the previous row again');
});
test('an empty row whose volume the user already typed is not overwritten by a new default', () => {
  A.__setS(A.defState());
  const s = A.__getS(); s.samples[0].reps[0].volUl = 50;
  A.APP.setDefVol(10);
  assert.strictEqual(s.samples[0].reps[0].volUl, 50);
});


// ── CAL-R1-04: a dilution entry is never silently misread ────────────────
test('parseDilution: "10" and "100" are no longer read as 10^-10 / 10^-100 (ambiguous with a fold -> refused)', () => {
  assert.match(A.parseDilution('10', 10).error, /ambiguous/);
  assert.match(A.parseDilution('100', 10).error, /ambiguous/);
  assert.ok(A.parseDilution('999', 10).error, 'an exponent of 999 is implausible');
  assert.ok(A.parseDilution('21', 10).error);
  assert.ok(A.parseDilution('300', 10).error);
});
test('parseDilution: unchanged for the documented forms (6, -6, 1e-6, 10^-6, 1000000)', () => {
  ['6', '-6', '1e-6', '1E-6', '10^-6', '1000000', '1/1e6', '1/1000000', '\u22126', '10\u207b\u2076'].forEach((t) => {
    const r = A.parseDilution(t, 10);
    assert.strictEqual(r.k, 6, t + ' -> ' + JSON.stringify(r));
    assert.ok(!r.warn, t);
  });
});
test('parseDilution: 11-20 are plausible exponents (13+ with a warning), above that an error', () => {
  assert.strictEqual(A.parseDilution('12', 10).k, 12); assert.ok(!A.parseDilution('12', 10).warn);
  const w = A.parseDilution('15', 10); assert.strictEqual(w.k, 15); assert.match(w.warn, /unusually high/);
  assert.strictEqual(A.parseDilution('1e-20', 10).k, 20);
  assert.match(A.parseDilution('1e-30', 10).error, /implausible/);
  assert.match(A.parseDilution('-30', 10).error, /implausible/);
});
test('parseDilution: factor != 10 — folds below 1000 that are whole powers of the factor are refused, not read as exponents', () => {
  assert.strictEqual(A.parseDilution('3125', 5).k, 5);          // 5^5, written out in full
  assert.strictEqual(A.parseDilution('5', 5).k, 5);             // a plain small integer is an exponent
  assert.match(A.parseDilution('625', 5).error, /ambiguous/);   // 5^4 — was silently k=625
  assert.match(A.parseDilution('25', 5).error, /ambiguous/);    // 5^2 — was silently k=25
  assert.strictEqual(A.parseDilution('1024', 2).k, 10);
  assert.match(A.parseDilution('16', 2).error, /ambiguous/);    // 2^4 vs exponent 16
});
test('parseDilution: every entry the "ambiguous" message suggests is accepted and gives the exponent it names', () => {
  let seen = 0;
  for (const factor of [2, 3, 4, 5, 10]) {
    for (let n = 10; n < A.FOLD_THRESHOLD; n++) {
      const msg = A.parseDilution(String(n), factor).error || '';
      if (!/ambiguous/.test(msg)) continue;
      seen++;
      const where = `factor ${factor}, typed ${n}: ${msg}`;
      const fold = msg.match(/as a fold it is exponent (\d+)/);
      const short = msg.match(/Type (\d+) for the fold/);
      assert.strictEqual(A.parseDilution(short[1], factor).k, Number(fold[1]), where);
      const long = msg.match(/, or (\S+) for exponent (\d+)/);
      if (n <= A.K_MAX) assert.strictEqual(A.parseDilution(long[1], factor).k, n, where);
      else { assert.strictEqual(long, null, where); assert.match(msg, /above the largest accepted/, where); }
    }
  }
  assert.ok(seen > 10, 'only ' + seen + ' ambiguous entries found');
  assert.match(A.parseDilution('16', 2).error, /or 1\/65536 for exponent 16/);
});
test('parseDilution: positive powers get a clear message instead of "fold must be greater than 1"', () => {
  ['1e2', '1E6', '1e+6', '10^6', '10^+6', '10\u2076'].forEach((t) => {
    assert.match(A.parseDilution(t, 10).error, /negative power/, t);
  });
});


// ── CAL-R1-07: no silent coercion of counts, volume or factor ─────────────
const toastText = () => A.__doc.getElementById('toast').textContent;
test('parseCount: 12.7 is refused (was silently 13)', () => {
  const r = A.parseCount('12.7'); assert.ok(r.error && /whole number/.test(r.error)); assert.strictEqual(r.value, undefined);
});
test('parseVolume: 0.5 µL is kept; 0, -5, empty and text are refused (were silently 1 µL)', () => {
  assert.strictEqual(A.parseVolume('0.5').value, 0.5);
  assert.strictEqual(A.parseVolume('100.7').value, 100.7);
  ['0', '-5', '', 'abc'].forEach((t) => assert.ok(A.parseVolume(t).error, t));
});
test('a 0.5 µL volume computes as 0.5 µL: 12 colonies / 0.5 µL / 10⁻³ = 2.4×10⁷', () => {
  // 12 * 10^3 / (0.5/1000 mL) = 12000 / 0.0005 = 24,000,000
  assert.ok(Math.abs(A.cfuOf(12, 3, 10, 0.5) - 2.4e7) < 1e-3);
  A.__setS(A.defState()); const s = A.__getS().samples[0], r = s.reps[0];
  A.APP.rep(s.id, r.id, 'volUl', '0.5'); assert.strictEqual(r.volUl, 0.5);
});
test('a rejected volume leaves the row unchanged and says why', () => {
  A.__setS(A.defState()); const s = A.__getS().samples[0], r = s.reps[0];
  ['0', '-5', 'abc'].forEach((t) => { A.APP.rep(s.id, r.id, 'volUl', t); assert.strictEqual(r.volUl, 100, t); assert.match(toastText(), /positive number of µL/); });
});
test('parseFactor: 3.16 and 1.5 are kept as typed; 1, 0, empty, negative and text are refused (were 3, 2 and 10)', () => {
  assert.strictEqual(A.parseFactor('3.16').value, 3.16);
  assert.strictEqual(A.parseFactor('1.5').value, 1.5);
  assert.strictEqual(A.parseFactor('10').value, 10);
  ['1', '0', '', '-2', 'abc'].forEach((t) => assert.ok(A.parseFactor(t).error, t));
});
test('non-integer factor known answer: 40 colonies / 100 µL / factor 3.16 at k=2 = 40·3.16²/0.1 = 3994.24', () => {
  // 3.16² = 9.9856 ; ×40 = 399.424 ; ÷0.1 = 3994.24
  assert.ok(Math.abs(A.cfuOf(40, 2, 3.16, 100) - 3994.24) < 1e-9);
  assert.strictEqual(A.dilLabel(2, 3.16), '1/3.16²');
});
test('setFactor: stores a valid factor, refuses an invalid one, and tells the user when counts already exist', () => {
  A.__setS(A.defState()); const s = A.__getS();
  A.APP.setFactor('3.16'); assert.strictEqual(s.factor, 3.16); assert.ok(!/recalculated/.test(toastText()));
  s.samples[0].reps[0].colonies = 12;
  A.APP.setFactor('2'); assert.strictEqual(s.factor, 2); assert.match(toastText(), /recalculated/);
  A.APP.setFactor('0'); assert.strictEqual(s.factor, 2); assert.match(toastText(), /above 1/);
  A.APP.setFactor(''); assert.strictEqual(s.factor, 2);
  // 12 colonies at k=5, factor 2, 100 µL = 12·32/0.1 = 3840 (the exponent box is unchanged)
  assert.strictEqual(A.cfuOf(12, 5, s.factor, 100), 3840);
});
test('setDefVol refuses 0 and text instead of storing 1', () => {
  A.__setS(A.defState()); const s = A.__getS();
  A.APP.setDefVol('0'); assert.strictEqual(s.defVolUl, 100); assert.match(toastText(), /positive number of µL/);
  A.APP.setDefVol('0.5'); assert.strictEqual(s.defVolUl, 0.5);
});


// ── CAL-R1-08: a control character in a name must not corrupt the .xlsx ────
test('_xmlEsc / _sheetXml strip XML-illegal control characters (sample name "Lysate\\u0001A\\u000b")', () => {
  const name = 'Lysate\u0001A\u000b\u0000B\uFFFE';
  assert.strictEqual(A._xmlEsc(name), 'LysateAB');
  const xml = A._sheetXml([[name, 5]]);
  assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(xml), 'no illegal character reaches the sheet XML');
  assert.ok(xml.includes('LysateAB'));
  // tab, newline, ampersand and normal text are untouched
  assert.strictEqual(A._xmlEsc('a\tb\nc & <d> "e" µ'), 'a\tb\nc &amp; &lt;d&gt; &quot;e&quot; µ');
});
test('buildXlsx with such a name: no XML part of the output (read back out of the stored ZIP) holds an illegal control character', () => {
  const out = Buffer.from(A.buildXlsx([{ name: 'Raw\u0001', rows: [['Lysate\u0001A', 1]] }]));
  let off = 0, parts = 0;
  while (out.readUInt32LE(off) === 0x04034b50) {           // walk the local file headers (stored, no compression)
    const size = out.readUInt32LE(off + 18), nl = out.readUInt16LE(off + 26), xl = out.readUInt16LE(off + 28);
    const name = out.toString('utf8', off + 30, off + 30 + nl), body = out.toString('utf8', off + 30 + nl + xl, off + 30 + nl + xl + size);
    assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(body), name + ' holds a control character');
    off += 30 + nl + xl + size; parts++;
  }
  assert.ok(parts >= 5, 'read ' + parts + ' parts');
});


// ── CAL-R1-13: unreadable saved data never blanks the page ─────────────────
const saved = (obj) => { A.__ls.setItem(A.LS_KEY, typeof obj === 'string' ? obj : JSON.stringify(obj)); return A.load(); };
test('load: a saved sample with no replicates gets one blank replicate (used to throw in render and show nothing)', () => {
  const st = saved({ v: 1, samples: [{ id: 's1', name: 'x' }] });
  assert.strictEqual(st.samples.length, 1);
  assert.strictEqual(st.samples[0].reps.length, 1);
  A.__setS(st); assert.doesNotThrow(() => { A.APP.set('view', 'quick'); A.APP.set('view', 'full'); });
});
test('load: non-numeric fields fall back to defaults, valid ones are kept', () => {
  const st = saved({ v: 1, factor: 'x', defVolUl: -3, window: { plate: [300, 200] },
    samples: [{ id: 's1', name: 'x', reps: [{ id: 'r1', colonies: 'abc', k: 'x', volUl: -3, mode: 'weird' },
                                          { id: 'r2', colonies: 7, k: 4, volUl: 10, mode: 'spot', tntc: 1 }] }] });
  assert.strictEqual(st.factor, 10); assert.strictEqual(st.defVolUl, 100);
  assert.deepStrictEqual(Array.from(st.window.plate), Array.from(A.defWindow().plate));
  const [a, b] = st.samples[0].reps;
  assert.strictEqual(a.colonies, null); assert.strictEqual(a.k, 5); assert.strictEqual(a.volUl, 100); assert.strictEqual(a.mode, 'plate');
  assert.strictEqual(b.colonies, 7); assert.strictEqual(b.k, 4); assert.strictEqual(b.volUl, 10); assert.strictEqual(b.mode, 'spot'); assert.strictEqual(b.tntc, true);
});
test('load: a good saved state comes back unchanged (no data is altered by the check)', () => {
  A.__setS(A.defState()); const s = A.__getS();
  s.name = 'run'; s.date = '2026-12-01'; s.factor = 3.16; s.defVolUl = 0.5; s.view = 'full';
  s.samples[0].reps[0].colonies = 0; s.samples[0].reps.push(A.defRep(6, 10, 'spot')); s.samples[0].reps[1].colonies = 12; s.samples[0].reps[1].excl = true;
  const json = JSON.stringify(s);
  assert.strictEqual(JSON.stringify(saved(json)), json);
});
test('load: not-ours JSON or garbage starts fresh', () => {
  assert.strictEqual(saved('{"v":2,"samples":[]}').samples.length, 1);
  assert.strictEqual(saved('not json').samples.length, 1);
});


// ── CAL-R1-16: sci() never prints a mantissa of 10; CSV downloads carry a BOM ─
test('sci: a mantissa that rounds up to 10 carries into the exponent', () => {
  assert.strictEqual(A.sci(999600000), '1.00×10⁹');   // was 10.0×10⁸
  assert.strictEqual(A.sci(9.999e9), '1.00×10¹⁰');    // was 10.0×10⁹
  assert.strictEqual(A.sci(9996), '1.00×10⁴');        // was 10000
  assert.ok(!/^10\.0/.test(A.sci(0.009995)), A.sci(0.009995));
  assert.strictEqual(A.sci(-999600000), '-1.00×10⁹');
});
test('sci: ordinary values are unchanged', () => {
  assert.strictEqual(A.sci(5.5e8), '5.50×10⁸'); assert.strictEqual(A.sci(1.2e10), '1.20×10¹⁰');
  assert.strictEqual(A.sci(1234), '1230'); assert.strictEqual(A.sci(0.05), '0.05');
  assert.strictEqual(A.sci(0), '0'); assert.strictEqual(A.sci(NaN), '—'); assert.strictEqual(A.sci(3.2e-5), '3.20×10⁻⁵');
});
test('csvFile: the downloaded CSV starts with a UTF-8 BOM; toCsv does not', () => {
  const rows = [['a', 'ΔgpX µ-lysate'], [1, 2]];
  assert.strictEqual(A.csvFile(rows).charCodeAt(0), 0xFEFF);
  assert.strictEqual(A.csvFile(rows).slice(1), A.toCsv(rows));
  assert.notStrictEqual(A.toCsv(rows).charCodeAt(0), 0xFEFF);
});


// ── CAL-R1-17: an inverted count window is refused ─────────────────────────
test('setWindow: a minimum above the maximum is refused with a message and the window is unchanged', () => {
  A.__setS(A.defState()); const s = A.__getS(), before = Array.from(s.window.plate);
  A.APP.setWindow('plate', 0, '400');
  assert.deepStrictEqual(Array.from(s.window.plate), before);
  assert.match(A.__doc.getElementById('toast').textContent, /cannot be above the maximum/);
  A.APP.setWindow('plate', 1, '500'); A.APP.setWindow('plate', 0, '400');
  assert.deepStrictEqual(Array.from(s.window.plate), [400, 500]);
  A.APP.setWindow('spot', 1, '2'); assert.ok(A.__getS().window.spot[1] >= A.__getS().window.spot[0]);
});


// ── CAL-R1-11: a Spot row left at a full-plate volume is flagged (not blocked) ─
test('repFlag: a counted Spot row at 100 µL warns; at a spot volume it does not; a plate row at 100 µL does not', () => {
  A.__setS({ window: A.defWindow() });
  const spot100 = A.defRep(6, 100, 'spot'); spot100.colonies = 12;
  const f = A.repFlag(spot100); assert.strictEqual(f.cls, 'warn'); assert.strictEqual(f.txt, 'spot at 100 µL?');
  const spot10 = A.defRep(6, 10, 'spot'); spot10.colonies = 12; assert.strictEqual(A.repFlag(spot10).txt, 'ok');
  const plate100 = A.defRep(6, 100, 'plate'); plate100.colonies = 120; assert.strictEqual(A.repFlag(plate100).txt, 'ok');
  const empty = A.defRep(6, 100, 'spot'); assert.strictEqual(A.repFlag(empty).txt, '');
  const both = A.defRep(6, 100, 'spot'); both.colonies = 100; assert.strictEqual(A.repFlag(both).txt, '> 30; spot at 100 µL?');
  const tn = A.defRep(6, 100, 'spot'); tn.colonies = 5; tn.tntc = true; assert.strictEqual(A.repFlag(tn).txt, 'TNTC');
});
test('the spot-volume warning does not change the raw export flag or any titer', () => {
  A.__setS({ name: 'x', date: '2026-12-01', factor: 10, window: A.defWindow(),
    samples: [{ id: 's1', name: 'S1', reps: [A.defRep(5, 100, 'spot')] }] });
  const r = A.__getS().samples[0].reps[0]; r.colonies = 12;
  const raw = A.rawRows(); assert.strictEqual(raw[1][raw[0].indexOf('flag')], '');
  assert.strictEqual(raw[1][raw[0].indexOf('cfu_per_ml')], 12 * 1e5 / 0.1);
});


// ── CAL-R1-15: deleting a sample or replicate can be undone ────────────────
test('delSample / delRep keep the deleted item and Undo puts it back where it was', () => {
  A.__setS(A.defState()); const s = A.__getS();
  const a = A.APP.addSample(), b = A.APP.addSample();
  s.samples[1].reps[0].colonies = 42;
  A.APP.delSample(a.id);
  assert.strictEqual(s.samples.length, 2);
  assert.ok(A.__doc.getElementById('toast').innerHTML.includes('APP.undo()'), 'toast offers Undo');
  A.APP.undo();
  assert.strictEqual(s.samples.length, 3); assert.strictEqual(s.samples[1], a); assert.strictEqual(a.reps[0].colonies, 42);
  A.APP.addRep(a.id); assert.strictEqual(a.reps.length, 2);
  const r0 = a.reps[0]; A.APP.delRep(a.id, r0.id); assert.strictEqual(a.reps.length, 1);
  A.APP.undo(); assert.strictEqual(a.reps.length, 2); assert.strictEqual(a.reps[0], r0);
  A.APP.undo(); assert.strictEqual(a.reps.length, 2, 'a second Undo with nothing kept does nothing');
});


// ── CAL-R1-10: the exports say what SD is, and which window / version made them ─
test('sumRows: existing columns keep their order; new columns are appended (window, sd_type, version)', () => {
  A.__setS({ name: 'x', date: '2026-12-01', factor: 10, window: { plate: [25, 250], spot: [4, 40] },
    samples: [{ id: 's1', name: 'S1', reps: [A.defRep(6, 100), A.defRep(6, 100)] }] });
  const reps = A.__getS().samples[0].reps; reps[0].colonies = 50; reps[1].colonies = 60;
  const rows = A.sumRows(), h = Array.from(rows[0]);
  assert.deepStrictEqual(h.slice(0, 12), ['experiment', 'date', 'sample', 'n_counted', 'n_plated', 'mean_cfu_per_ml', 'sd', 'cv_pct',
    'detection_limit', 'zero_count_included', 'n_tntc', 'n_excluded']);
  assert.deepStrictEqual(h.slice(12), ['window_plate_min', 'window_plate_max', 'window_spot_min', 'window_spot_max', 'sd_type', 'app_version']);
  const r = Array.from(rows[1]);
  assert.deepStrictEqual(r.slice(12, 16), [25, 250, 4, 40]);
  assert.match(r[16], /sample SD \(n-1\)/);
  assert.strictEqual(r[17], A.APP_VERSION);
  assert.strictEqual(r.length, h.length);
});
test('APP_VERSION equals the <meta name="app-version"> tag', () => {
  assert.strictEqual(RAW_HTML.match(/<meta name="app-version" content="([^"]+)"/)[1], A.APP_VERSION);
});
test('Summary table: replicates at different dilutions get a note; the SD definition is printed', () => {
  A.__setS({ name: 'x', date: '2026-12-01', factor: 10, view: 'full', window: A.defWindow(),
    samples: [{ id: 's1', name: 'S1', reps: [A.defRep(5, 100), A.defRep(7, 100)] }, { id: 's2', name: 'S2', reps: [A.defRep(6, 100), A.defRep(6, 100)] }] });
  A.__getS().samples.forEach((s) => s.reps.forEach((r) => { r.colonies = 50; }));
  A.APP.set('view', 'full');
  const html = A.__doc.getElementById('summary').innerHTML;
  assert.strictEqual((html.match(/different dilutions/g) || []).length, 1, 'note on S1 only');
  assert.ok(/sample standard deviation \(n−1\)/.test(html));
});

// ── CAL-V1-07: a setting that does not change must not change what the next row gets ──
test('pressing the mode that is already selected leaves the next row inheriting the previous one', () => {
  A.__setS(A.defState());
  const s = A.__getS(); s.samples[0].reps[0].mode = 'spot'; s.samples[0].reps[0].volUl = 5;
  A.APP.setMode('plate');   // already selected
  assert.strictEqual(A.APP.addSample().reps[0].mode, 'spot');
});
test('entering the Default vol it already has leaves the next row inheriting the previous one', () => {
  A.__setS(A.defState());
  const s = A.__getS(); s.samples[0].reps[0].volUl = 10;
  A.APP.setDefVol('100.0');   // same value, another spelling
  const v = A.APP.addSample().reps[0].volUl;
  assert.strictEqual(v, 10);
  assert.strictEqual(A.cfuOf(55, 6, 10, v), 5.5e9);   // 55 x 10^6 / 0.01 mL (1.3.1 took 100 uL: 5.5e8)
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
