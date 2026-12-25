// Browser smoke test for the calculator's page behaviour: keyboard focus, clicks
// after an edit, the Default vol / New replicate mode settings, phone width.
// The node suite (run.mjs) cannot see any of this because it never has a DOM.
//
// Run with: node tests/ui.mjs [path/to/index.html]
// Needs Playwright with a Chromium build. The app is dependency-free, so this
// test finds Playwright without a package.json: set PW_DIR to a folder whose
// node_modules holds it (default: the current directory). If Playwright or its
// browser is missing the test SKIPS (exit 0, and says so) — unless CI=1, where
// a skip is a failure, so a CI run can never pass without having run this.
// It opens the page over file:// (the app works from there), so it needs no
// server and no port.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const url = pathToFileURL(htmlPath).href;

function skip(why) {
  console.log('ui.mjs: SKIPPED — ' + why);
  process.exit(process.env.CI ? 1 : 0);
}
let chromium;
try {
  const req = createRequire(path.join(path.resolve(process.env.PW_DIR || process.cwd()), 'x.js'));
  ({ chromium } = req('playwright'));
} catch (e) { skip('Playwright not found (set PW_DIR to a folder whose node_modules has it): ' + e.message.split('\n')[0]); }
let browser;
try { browser = await chromium.launch(); } catch (e) { skip('Chromium could not start: ' + e.message.split('\n')[0]); }

let pass = 0, fail = 0;
async function test(name, fn, viewport, extra) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 800 }, ...extra });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(url);
    await fn(page);
    if (errors.length) throw new Error('page error: ' + errors[0]);
    pass++; console.log('  ok - ' + name);
  } catch (e) { fail++; console.log('  FAIL - ' + name + '\n    ' + String(e.message).split('\n')[0]); }
  await ctx.close();
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'expected') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b)); }
function ok(c, msg) { if (!c) throw new Error(msg); }

console.log('calculator — tests/ui.mjs (' + path.basename(path.dirname(htmlPath)) + ')');
const title = await (async () => { const c = await browser.newContext(); const p = await c.newPage(); await p.goto(url); const t = await p.title(); await c.close(); return t; })();
const NOUN = title.startsWith('PFU') ? 'Plaques' : 'Colonies';
const COUNT = `#samples input[aria-label^="${NOUN}"]`;
const KEY = NOUN.toLowerCase(); // the replicate field that holds the count
const stored = (page) => page.evaluate((k) => S.samples[0].reps[0][k], KEY);
const active = (page) => page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return 'BODY'; return a.getAttribute('aria-label') || a.id || a.textContent.trim().slice(0, 40) || a.nodeName; });

// CAL-R1-01 — an edit must not throw keyboard focus (or a click) away.
await test('Tab after typing a count moves to the next field (quick table)', async (page) => {
  await page.click(COUNT); await page.keyboard.type('40'); await page.keyboard.press('Tab');
  ok((await active(page)).startsWith('Dilution exponent'), 'focus after Tab was ' + (await active(page)));
  await page.keyboard.type('6'); await page.keyboard.press('Tab');
  ok((await active(page)).startsWith('Volume'), 'focus after second Tab was ' + (await active(page)));
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab');
  ok((await active(page)).startsWith(NOUN), 'Shift+Tab went to ' + (await active(page)));
  eq(await page.evaluate(() => S.samples[0].reps[0].k), 6, 'exponent typed');
});
await test('a click right after an edit still lands (Spot chip after typing a count)', async (page) => {
  await page.click(COUNT); await page.keyboard.type('40');
  await page.click('#samples .chip:has-text("Spot")');
  eq(await page.evaluate(() => S.samples[0].reps[0].mode), 'spot', 'mode after click');
  eq(await page.evaluate(() => S.samples[0].reps[0].plaques ?? S.samples[0].reps[0].colonies), 40, 'count kept');
});
await test('Tab after editing a settings field moves to the next setting', async (page) => {
  await page.fill('#set-name', 'Run 1'); await page.keyboard.press('Tab');
  eq(await active(page), 'set-date', 'focus after experiment name');
  await page.fill('#set-factor', '5'); await page.keyboard.press('Tab');
  const a = await page.evaluate(() => { const e = document.activeElement; return e.closest('#settings') ? e.textContent.trim() : 'outside: ' + e.nodeName; });
  eq(a, 'Plate', 'focus after dilution factor');
});
await test('Tab works the same in the Replicates view', async (page) => {
  await page.click('#settings .chip:has-text("Replicates")');
  await page.click(COUNT); await page.keyboard.type('40'); await page.keyboard.press('Tab');
  ok((await active(page)).startsWith('Dilution exponent'), 'focus after Tab was ' + (await active(page)));
});
await test('Enter in a count adds a row and focuses its count box', async (page) => {
  await page.click(COUNT); await page.keyboard.type('40'); await page.keyboard.press('Enter');
  eq(await page.evaluate(() => S.samples.length), 2, 'sample count');
  eq(await page.evaluate(() => document.activeElement.id), await page.evaluate(() => 'qc-' + S.samples[1].id), 'focused element');
});

// CAL-R1-03 — Default vol and New replicate mode must reach the rows.
await test('Default vol and New replicate mode apply to the empty first row and to the next row', async (page) => {
  await page.fill('#set-defvol', '10'); await page.keyboard.press('Tab');
  await page.click('#settings .chip:has-text("Spot")');
  eq(await page.evaluate(() => S.samples[0].reps[0].volUl), 10, 'row 1 volume');
  eq(await page.evaluate(() => S.samples[0].reps[0].mode), 'spot', 'row 1 mode');
  await page.click(COUNT); await page.keyboard.type('12'); await page.keyboard.press('Enter');
  eq(await page.evaluate(() => S.samples[1].reps[0].volUl), 10, 'row 2 volume');
  eq(await page.evaluate(() => S.samples[1].reps[0].mode), 'spot', 'row 2 mode');
});
await test('changing Default vol after counts exist leaves counted rows alone but new rows take it', async (page) => {
  await page.click(COUNT); await page.keyboard.type('55'); await page.keyboard.press('Tab');
  await page.fill('#set-defvol', '10'); await page.keyboard.press('Tab');
  eq(await page.evaluate(() => S.samples[0].reps[0].volUl), 100, 'counted row unchanged');
  await page.click('button:has-text("Add sample")');
  eq(await page.evaluate(() => S.samples[1].reps[0].volUl), 10, 'new row volume');
});

// CAL-R1-07 / 11 / 15 — a refused entry is put back; the spot guard and Undo are visible.
await test('a refused count (12.7) is reverted, the toast says why, and Tab still moves on', async (page) => {
  await page.click(COUNT); await page.keyboard.type('12.7'); await page.keyboard.press('Tab');
  ok((await active(page)).startsWith('Dilution exponent'), 'focus after Tab was ' + (await active(page)));
  eq(await page.inputValue(COUNT), '', 'count box after the refusal');
  ok(/whole number/.test(await page.textContent('#toast')), 'toast: ' + (await page.textContent('#toast')));
});
await test('a Spot row left at 100 µL shows the "spot at 100 µL?" flag', async (page) => {
  await page.click('#samples .chip:has-text("Spot")');
  await page.click(COUNT); await page.keyboard.type('12'); await page.keyboard.press('Tab');
  ok(/spot at 100/.test(await page.textContent('#samples .flag')), 'flag: ' + (await page.textContent('#samples .flag')));
});
await test('deleting a sample offers Undo in the toast, and clicking it restores the sample with its count', async (page) => {
  await page.click(COUNT); await page.keyboard.type('55'); await page.keyboard.press('Tab');
  await page.click('#samples button[title="Delete sample"]');
  eq(await page.evaluate(() => S.samples.length), 0, 'after delete');
  await page.click('#toast button:has-text("Undo")');
  eq(await page.evaluate(() => S.samples.length), 1, 'after undo');
  eq(await page.inputValue(COUNT), '55', 'count restored');
});

// CAL-R1-05 / 06 — phone width.
await test('no sideways page scroll at 390 px, and the titer is on screen next to the count', async (page) => {
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  ok(w[0] <= w[1], 'page scrolls sideways: scrollWidth ' + w[0] + ' > clientWidth ' + w[1]);
  await page.click(COUNT); await page.keyboard.type('55'); await page.keyboard.press('Tab');
  const box = await page.evaluate(() => { const r = document.querySelector('#samples td.num').getBoundingClientRect(); return [r.left, r.right]; });
  ok(box[0] >= 0 && box[1] <= 390, 'titer cell spans ' + Math.round(box[0]) + '..' + Math.round(box[1]) + ' px, outside the 390 px screen');
  const txt = await page.evaluate(() => document.querySelector('#samples td.num').textContent.trim());
  ok(/×10/.test(txt), 'titer text: ' + txt);
}, { width: 390, height: 844 });

// CAL-V1-01 — the press that commits an entry must still land. The redraw that
// follows the entry adds a flag and changes column widths, so it has to wait for
// the mouse button to come up.
async function setup(page, view, spot) {
  await page.evaluate(([view, spot]) => {
    APP.addSample(); APP.addSample();
    if (spot) S.samples.forEach((s) => { s.reps[0].mode = 'spot'; });
    APP.set('view', view);
  }, [view, spot]);
}
const titerShown = (page) => page.evaluate(() => /×10/.test(document.querySelector('#samples td.num').textContent));
await test('the first press on "Add sample" after typing a count adds a sample (390 px)', async (page) => {
  await page.click(COUNT); await page.keyboard.type('55');
  await page.click('button:has-text("Add sample")');
  eq(await page.evaluate(() => S.samples.length), 2, 'samples');
  ok(await titerShown(page), 'the titer was not drawn after the press');
}, { width: 390, height: 844 });
await test('the same with a touch tap (390 px)', async (page) => {
  await page.locator(COUNT).tap(); await page.keyboard.type('55');
  await page.locator('button:has-text("Add sample")').tap();
  eq(await page.evaluate(() => S.samples.length), 2, 'samples');
  ok(await titerShown(page), 'the titer was not drawn after the tap');
}, { width: 390, height: 844 }, { hasTouch: true });
// [width, view, all rows Spot, typed, what is pressed next, what must then be true]
for (const [width, view, spot, typed, label, target, want] of [
  [640, 'quick', false, '55', 'Add sample', 'button:has-text("Add sample")', 'S.samples.length === 4'],
  [390, 'quick', false, '55', 'delete on a later row', '#samples button[title="Delete sample"] >> nth=1', 'S.samples.length === 2'],
  [768, 'quick', true, '55', 'delete on the last row', '#samples button[title="Delete sample"] >> nth=2', 'S.samples.length === 2'],
  [900, 'quick', false, '0', 'Spot chip on a later row', '#samples .chip:has-text("Spot") >> nth=2', 'S.samples[2].reps[0].mode === "spot"'],
  [1280, 'quick', true, '0', 'Plate chip', '#samples .chip:has-text("Plate") >> nth=0', 'S.samples[0].reps[0].mode === "plate"'],
  [390, 'full', false, '0', '+ Replicate', 'button:has-text("Replicate") >> nth=-3', 'S.samples[0].reps.length === 2'],
  [768, 'full', false, '0', 'Delete sample', 'button:has-text("Delete sample") >> nth=0', 'S.samples.length === 2'],
  [1280, 'full', true, '55', 'Excl box', '#samples input[aria-label^="Exclude"] >> nth=0', 'S.samples[0].reps[0].excl === true'],
]) {
  await test(`a press after typing a count lands: ${label} (${width} px, ${view === 'full' ? 'Replicates' : 'quick table'})`, async (page) => {
    await setup(page, view, spot);
    await page.locator(COUNT).first().click(); await page.keyboard.type(typed);
    await page.click(target);
    ok(await page.evaluate(want), 'the press was lost: ' + want);
  }, { width, height: 900 });
}
await test('a press that ends without a click still redraws (drag off, right click)', async (page) => {
  await page.click(COUNT); await page.keyboard.type('55');
  await page.mouse.move(1200, 120); await page.mouse.down();
  eq(await stored(page), 55, 'stored while the button is down');
  await page.mouse.move(600, 500); await page.mouse.up();
  await page.waitForTimeout(150);
  ok(await titerShown(page), 'no titer after the drag');
  await page.click(COUNT); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); await page.keyboard.type('66');
  await page.mouse.click(1200, 120, { button: 'right' });
  await page.mouse.click(1200, 140);
  await page.waitForTimeout(150);
  eq(await page.evaluate(() => document.querySelector('#samples td.num').textContent.trim()), '6.60×10⁷', 'titer after a right click');
});

await test('a press whose mouseup never arrives does not freeze the page', async (page) => {
  const name = () => page.evaluate(() => document.querySelector('#samples input[aria-label="Sample name"]').value);
  const stick = (v) => page.evaluate((v) => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); APP.sampleName(S.samples[0].id, v); }, v);
  await stick('A');
  eq(await name(), 'Sample 1', 'redraw held while the button is down');
  await page.mouse.move(300, 300); await page.mouse.move(310, 310);
  await page.waitForTimeout(150);
  eq(await name(), 'A', 'after the mouse moves with no button down');
  await stick('B');
  await page.waitForTimeout(1100);   // a key within the first second is taken to be part of the press
  await page.keyboard.press('Shift');
  await page.waitForTimeout(150);
  eq(await name(), 'B', 'after a key press');
});

// CAL-V1-02 — Enter on a delete button deletes once; the next Enter must not take the row that moved up.
await test('held or repeated Enter on a delete button deletes one sample', async (page) => {
  await setup(page, 'quick', false);
  await page.focus('#samples button[title="Delete sample"]');
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  eq(await page.evaluate(() => S.samples.length), 2, 'after a held Enter');
  await page.keyboard.press('Enter');
  eq(await page.evaluate(() => S.samples.length), 2, 'after one more press');
  await page.keyboard.press('Tab');
  eq(await active(page), 'Sample name', 'Tab continues in the row that moved up');
  eq(await page.evaluate(() => document.activeElement.value), 'Sample 2', 'which row');
});
await test('the same for Delete sample and delete replicate in the Replicates view, last one included', async (page) => {
  await setup(page, 'full', false);
  await page.locator('button:has-text("Delete sample")').last().focus();
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  eq(await page.evaluate(() => S.samples.length), 2, 'samples');
  await page.evaluate(() => { APP.addRep(S.samples[0].id); APP.addRep(S.samples[0].id); });
  await page.focus('#samples button[title="Delete replicate"]');
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  eq(await page.evaluate(() => S.samples[0].reps.length), 2, 'replicates');
});

// CAL-V1-03 — once focus has left, a box shows what is stored, not what was typed.
await test('a dilution typed in another form is shown as the stored exponent', async (page) => {
  const box = page.locator('#samples input[aria-label^="Dilution exponent"]');
  await box.fill('6'); await box.press('Tab');
  for (const typed of ['-6', '1000000', '1e-6', ' 6 ']) {
    await box.fill(typed); await page.mouse.click(1200, 120);
    await page.waitForTimeout(150);
    eq(await box.inputValue(), '6', 'box after typing ' + JSON.stringify(typed));
  }
});
await test('a sample name cleared to nothing comes back', async (page) => {
  for (const view of ['quick', 'full']) {
    await page.evaluate((v) => APP.set('view', v), view);
    const name = page.locator('#samples input[aria-label="Sample name"]');
    await name.fill(''); await page.mouse.click(1200, 120);
    await page.waitForTimeout(150);
    eq(await name.inputValue(), 'Sample 1', 'name box, ' + view);
  }
});
await test('a count box left holding "40e" is blanked, as the stored count is', async (page) => {
  await page.click(COUNT); await page.keyboard.type('40'); await page.keyboard.press('Tab');
  await page.click(COUNT); await page.keyboard.press('End'); await page.keyboard.type('e');
  await page.mouse.click(1200, 120);
  await page.waitForTimeout(150);
  eq(await stored(page), null, 'stored count');
  eq(await page.$eval(COUNT, (e) => e.validity.badInput), false, 'the box still shows text that is not stored');
});

// CAL-V2-01 — the redraw that waited for the button must not overwrite text typed since.
const second = (page) => page.evaluate((k) => S.samples[1].reps[0][k], KEY);
await test('typing into the next box before the button comes up is kept', async (page) => {
  await page.evaluate(() => APP.addSample());
  const box = page.locator(COUNT);
  await box.nth(0).click(); await page.keyboard.type('55');
  const b = await box.nth(1).boundingBox();
  await page.mouse.move(b.x + 20, b.y + b.height / 2); await page.mouse.down();
  await page.keyboard.type('7'); await page.mouse.up();
  await page.waitForTimeout(150);
  eq(await box.nth(1).inputValue(), '7', 'box after the redraw');
  await page.keyboard.type('3'); await page.keyboard.press('Tab');
  eq(await second(page), 73, 'stored count');
  eq(await stored(page), 55, 'the first count');
});
await test('the same for a key pressed between the release and the redraw', async (page) => {
  await page.evaluate(() => APP.addSample());
  await page.evaluate(([k, sel]) => {
    const fire = (t) => document.body.dispatchEvent(new MouseEvent(t, { bubbles: true, button: 0 }));
    fire('mousedown');
    APP.q(S.samples[0].id, k, '55');   // the first box commits during the press
    document.querySelectorAll(sel)[1].focus();
    fire('mouseup');
    document.execCommand('insertText', false, '7');   // before the redraw's timer runs
  }, [KEY, COUNT]);
  await page.waitForTimeout(150);
  ok(await titerShown(page), 'the redraw did not run');
  eq(await page.locator(COUNT).nth(1).inputValue(), '7', 'box after the redraw');
  await page.keyboard.press('Tab');
  eq(await second(page), 7, 'stored count');
});

// Guard: a committed entry is not "still being typed", even with the cursor left in the box.
await test('a dilution refused on Enter is put back in the box that still has focus', async (page) => {
  const box = page.locator('#samples input[aria-label^="Dilution exponent"]');
  await box.fill('abc'); await box.press('Enter');
  eq(await box.inputValue(), '5', 'box after the refusal');
  ok((await active(page)).startsWith('Dilution exponent'), 'focus moved: ' + (await active(page)));
});

// CAL-V2-02 — the press on Undo also commits the box being edited; a refusal must not take Undo away.
for (const [width, height] of [[1280, 800], [390, 844]]) {
  await test(`Undo survives the refusal of the entry its own press commits (${width} px)`, async (page) => {
    await setup(page, 'quick', false);
    await page.locator('#samples button[title="Delete sample"]').last().click();
    await page.locator(COUNT).first().click(); await page.keyboard.type('12.7');
    await page.waitForTimeout(350);   // the toast has slid in
    const undo = page.locator('#toast button');
    const at = await undo.boundingBox();
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2); await page.mouse.down();
    const text = await page.textContent('#toast');
    ok(/whole number/.test(text) && /Deleted/.test(text), 'toast during the press: ' + text);
    const now = await undo.boundingBox();
    ok(Math.abs(now.x - at.x) <= 1 && Math.abs(now.y - at.y) <= 1, 'Undo moved: ' + JSON.stringify([at, now]));
    await page.mouse.up();
    await page.waitForTimeout(150);
    eq(await page.evaluate(() => S.samples.length), 3, 'samples after Undo');
    eq(await stored(page), null, 'the refused count');
    eq(await undo.count(), 0, 'Undo buttons left');
  }, { width, height });
}
await test('once the Undo toast has faded, a later message does not bring the button back', async (page) => {
  await setup(page, 'quick', false);
  await page.locator('#samples button[title="Delete sample"]').last().click();
  await page.evaluate(() => document.getElementById('toast').classList.remove('show'));   // as its timer does
  await page.locator(COUNT).first().click(); await page.keyboard.type('12.7'); await page.keyboard.press('Tab');
  ok(/whole number/.test(await page.textContent('#toast')), 'toast: ' + (await page.textContent('#toast')));
  eq(await page.locator('#toast button').count(), 0, 'Undo buttons');
});

// CAL-V3-01 — the Undo toast is opaque: a press on it must not reach the control it hides.
// [width, view, what is hidden under the message, its selector]
for (const [width, view, label, target] of [
  [390, 'full', 'a "Delete sample" button', '#samples button:has-text("Delete sample")'],
  [390, 'full', 'a TNTC box', '#samples input[aria-label^="Too numerous"]'],
  [390, 'quick', 'a Spot chip', '#samples button[title^="Spot (window"]'],
]) {
  await test(`a press on the Undo toast's message changes nothing underneath: ${label} (${width} px)`, async (page) => {
    await page.evaluate(([v, k]) => {
      for (let i = 0; i < 9; i++) APP.addSample();
      S.samples.forEach((s, i) => { s.reps[0][k] = 40 + i; });
      APP.set('view', v);
    }, [view, KEY]);
    const names = () => page.evaluate(() => S.samples.map((s) => s.name).join(', '));
    const samples = () => page.evaluate(() => JSON.stringify(S.samples));
    const all = await names();
    const del = view === 'quick' ? '#samples button[title="Delete sample"]' : '#samples button:has-text("Delete sample")';
    await page.locator(del).nth(1).click();
    await page.waitForTimeout(400);   // the toast has slid in
    // Scroll a matching control behind the message line, and take a point that is inside both
    // and clear of Undo. Rectangles only: a hit test would depend on what is being tested.
    let at = null;
    for (const el of await page.locator(target).elementHandles()) {
      at = await el.evaluate((c) => {
        const t = document.getElementById('toast');
        const mid = (r) => (r.top + r.bottom) / 2;
        scrollBy(0, mid(c.getBoundingClientRect()) - (t.getBoundingClientRect().top + 17));
        const r = t.getBoundingClientRect(), k = c.getBoundingClientRect(), u = t.querySelector('button').getBoundingClientRect();
        const y = mid(k);
        if (y < r.top + 3 || y > r.bottom - 3) return null;
        for (let x = Math.ceil(Math.max(r.left, k.left)) + 2; x < Math.min(r.right, k.right) - 2; x += 3) {
          if (x < u.left - 4 || x > u.right + 4 || y < u.top - 4 || y > u.bottom + 4) return { x, y };
        }
        return null;
      });
      if (at) break;
    }
    ok(at, 'precondition: no such control could be put under the message');
    const before = await samples(), message = await page.textContent('#toast');
    ok(/Deleted "Sample 2"/.test(message), 'toast: ' + message);
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(250);
    eq(await samples(), before, 'samples after the press');
    eq(await page.textContent('#toast'), message, 'toast after the press');
    await page.locator('#toast button').click();
    await page.waitForTimeout(150);
    eq(await names(), all, 'samples after Undo');
  }, { width, height: 844 });
}

// CAL-V1-05 — a faded toast must not keep a button that can still be focused and pressed.
await test('the Undo button cannot be focused once the toast has faded, and can again for the next delete', async (page) => {
  await setup(page, 'quick', false);
  const del = page.locator('#samples button[title="Delete sample"]');
  const takesFocus = () => page.evaluate(() => { const b = document.querySelector('#toast button'); b.focus(); return document.activeElement === b; });
  await del.last().click();
  eq(await takesFocus(), true, 'while shown');
  await page.evaluate(() => { document.activeElement.blur(); document.getElementById('toast').classList.remove('show'); });   // as its timer does
  await page.waitForTimeout(400);
  eq(await takesFocus(), false, 'after fading');
  await del.last().click();
  eq(await takesFocus(), true, 'after the next delete');
});

// CAL-V1-06 — on a phone the Summary note must not be squeezed into a column of single words.
await test('a Summary row with the mixed-dilution note stays short at 390 px', async (page) => {
  await page.evaluate((k) => {
    APP.set('view', 'full');
    const s = S.samples[0]; APP.addRep(s.id); APP.addRep(s.id);
    s.reps.forEach((r, i) => APP.rep(s.id, r.id, k, ['55', '6', '0'][i]));
    APP.rep(s.id, s.reps[1].id, 'k', '6'); APP.rep(s.id, s.reps[2].id, 'k', '7');
  }, KEY);
  const [h, noteW, cardW] = await page.evaluate(() => [
    document.querySelector('#summary tbody tr').getBoundingClientRect().height,
    document.querySelector('#summary td.note').getBoundingClientRect().width,
    document.querySelector('#summary').clientWidth]);
  ok(h < 150, 'row is ' + Math.round(h) + ' px tall');
  ok(noteW <= cardW, 'the note (' + Math.round(noteW) + ' px) is wider than the card');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'page scrolls sideways');
}, { width: 390, height: 844 });

// CAL-V1-03, the empty box: it fires no change event, so nothing redraws it.
await test('an empty count box given "40e" is blanked when focus leaves', async (page) => {
  await page.click(COUNT); await page.keyboard.type('40e');
  await page.mouse.click(1200, 120);
  await page.waitForTimeout(150);
  eq(await stored(page), null, 'stored count');
  eq(await page.$eval(COUNT, (e) => e.validity.badInput), false, 'the box still shows text that is not stored');
});

// A key pressed while the button is still down must not redraw the page under it.
for (const [width, view, spot, typed, label, target, want] of [
  [390, 'one row', false, '55', 'Add sample', 'button:has-text("Add sample")', 'S.samples.length === 2'],
  [640, 'quick', false, '55', 'Add sample', 'button:has-text("Add sample")', 'S.samples.length === 4'],
  [1280, 'quick', false, '0', 'Spot chip on a later row', '#samples .chip:has-text("Spot") >> nth=2', 'S.samples[2].reps[0].mode === "spot"'],
  [1280, 'full', true, '55', 'Excl box', '#samples input[aria-label^="Exclude"] >> nth=0', 'S.samples[0].reps[0].excl === true'],
]) {
  for (const key of ['Shift', 'ArrowRight']) {
    await test(`${key} pressed during a press does not lose it: ${label} (${width} px)`, async (page) => {
      if (view !== 'one row') await setup(page, view, spot);   // on a longer page scroll anchoring hides the shift
      await page.locator(COUNT).first().click(); await page.keyboard.type(typed);
      const t = page.locator(target); await t.scrollIntoViewIfNeeded();
      const b = await t.boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
      await page.keyboard.press(key);
      await page.waitForTimeout(150);
      await page.mouse.up();
      await page.waitForTimeout(150);
      ok(await page.evaluate(want), 'the press was lost: ' + want);
    }, { width, height: 900 });
  }
}

// A box typed in earlier, with nothing to commit, must still follow the stored value.
await test('a box edited and put back earlier still shows a new value when it is pressed into', async (page) => {
  const vol = page.locator('#samples input[aria-label^="Volume"]');
  await vol.click(); await page.keyboard.press('End'); await page.keyboard.type('0'); await page.keyboard.press('Backspace');
  await page.mouse.click(1200, 120);
  await page.fill('#set-defvol', '10');   // not committed yet
  await vol.click();                      // the press commits it and lands in the same box
  await page.waitForTimeout(150);
  eq(await page.evaluate(() => S.samples[0].reps[0].volUl), 10, 'stored volume');
  eq(await vol.inputValue(), '10', 'box');
});

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
