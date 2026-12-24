// Test harness: loads the REAL code out of index.html and runs it in a
// sandboxed vm context, so tests exercise the actual shipped arithmetic
// rather than a reimplementation that could drift from it.
//
// It extracts the <script>...</script> body, drops the trailing
// `S=load();render();` bootstrap call (so nothing touches the DOM during
// import), and appends a small hook that hands back references to the
// internal functions/constants we need to test — those functions are not
// otherwise exported, since this is a single-file, zero-dependency app by
// design (no build step, no module system).
//
// This mirrors pfu-calculator's tests/lib.mjs (same shape, same hook
// mechanism) so a reader who knows one knows the other; see
// tests/twin-check.mjs for the test that keeps the two in sync.
import fs from 'node:fs';
import vm from 'node:vm';

const EXPORT_NAMES = [
  'cfuOf', 'cfuStats', 'countWindow', 'countFlag', 'dilLabel', 'dilHeaderLabel',
  'sci', 'parseCount', 'parseDilution', 'dosDateTime', 'csvCell', 'zip', 'crc32',
  'enc', 'buildXlsx', '_sheetXml', '_xmlEsc', '_colName', 'defRep', 'defState',
  'defWindow', 'sampleCalc', 'repFlag', 'rawRows', 'sumRows', 'toCsv', 'load',
  'save', 'LS_KEY', 'parseVolume', 'parseFactor', 'normState', 'newRep', 'csvFile',
  'FOLD_THRESHOLD', 'K_MAX', 'K_WARN', 'SPOT_VOL_WARN', 'APP_VERSION', 'SD_TYPE',
  'APP',
];

export function loadApp(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (!scripts.length) throw new Error('No <script> block found in ' + htmlPath);
  // The app script is the last <script> block (there is only one in these
  // single-file calculators, but be defensive).
  let code = scripts[scripts.length - 1][1];

  // Drop the auto-run bootstrap at the very end so importing the module
  // doesn't try to touch a real DOM.
  code = code.replace(/\s*S\s*=\s*load\(\);\s*\n\s*render\(\);\s*$/, '\n');

  const exportsBag = {};
  const hookLines = [
    '\nfunction __setS(v){ S = v; }',
    'function __getS(){ return S; }',
    'globalThis.__hook = Object.assign(globalThis.__hook || {}, {',
    ...EXPORT_NAMES.map((n) => `  ${n}: typeof ${n} !== 'undefined' ? ${n} : undefined,`),
    '  __setS, __getS,',
    '});',
  ].join('\n');

  const fakeStorage = (() => {
    const store = new Map();
    return {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
  })();
  // One persistent fake element per id, so a test can read back what the app
  // wrote (e.g. the toast text) after calling a handler.
  const els = new Map();
  const fakeEl = () => ({
    style: {},
    textContent: '',
    innerHTML: '',
    classList: { add() {}, remove() {} },
    setAttribute() {},
    getAttribute() { return null; },
    addEventListener() {},
    focus() {},
  });
  const sandbox = {
    console,
    TextEncoder,
    Uint8Array,
    Uint32Array,
    DataView,
    Math,
    JSON,
    Date,
    localStorage: fakeStorage,
    // The app reaches its own handlers as `APP` inside inline code, which in a
    // browser is window.APP; here `window` is the sandbox global itself.
    setTimeout: () => 0,
    clearTimeout: () => {},
    document: {
      getElementById: (id) => { if (!els.has(id)) els.set(id, fakeEl()); return els.get(id); },
      createElement: () => ({ click() {}, href: '', download: '' }),
    },
    URL: { createObjectURL: () => 'blob:fake' },
    Blob: class { constructor() {} },
    confirm: () => true,
    globalThis: undefined, // filled in below
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code + '\n' + hookLines, sandbox, { filename: htmlPath });

  const hook = sandbox.__hook;
  if (!hook) throw new Error('Test hook was not populated — check EXPORT_NAMES against ' + htmlPath);
  hook.__doc = sandbox.document;
  hook.__ls = sandbox.localStorage;
  return hook;
}
