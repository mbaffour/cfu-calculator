# Changelog

All notable changes to this project are documented here.

## 1.3.2 — 2026-12

Loop-2026-12 review round 3 (finding ids CAL-V2-nn and CAL-V1-nn, from the checks
of 1.3.1 and 1.3.0; CAL-R3-01 was numbered by the fixer; CAL-V3-nn come from the
check of 1.3.2 itself). The twin repo carries the identical change.

Numbers change: only in what a new row starts with, after an entry that does not
change a setting.

- Volume, after a Default vol retyped unchanged (for example "100.0" when it is
  already 100). With the previous row at 10 µL, the new row is now 10 µL like it,
  where 1.3.1 gave 100 µL: 55 colonies at 10⁻⁶ in that row read 5.50×10⁹, not
  5.50×10⁸.
- Counting mode, after a press on the Plate or Spot chip already selected. The
  new row now takes the previous row's mode, where 1.3.1 gave it the selected one,
  so its exported mode and flag can differ. After a 5 µL Spot row, with Plate
  selected, a new row with 15 colonies is exported as spot with no flag, where
  1.3.1 gave plate, "low". The titer is 3.00×10⁸ in both.

No formula, statistic, window or default changes, no export column is added or
removed, and saved data loads as before.

### Fixed

- **Text typed into the next box is no longer overwritten (P2, introduced in
  1.3.1).** A key pressed before the held redraw had run could be wiped by it:
  typing 7 then 3 could store 3, with no message. (CAL-V2-01)
- **A key pressed while the mouse button is down no longer drops the press (P3,
  since 1.3.0; the 1.3.1 fix did not cover it).** The page redrew under the pointer, so "Add sample",
  a mode chip or the Excl box could move away. A key now ends the wait for the
  button only once the press is over a second old (a mouse-up that never came).
  (CAL-R3-01)
- **Undo survives a later message (P3).** If pressing Undo also committed a
  refused entry, the message replaced the button and the row could not be
  restored. The message now appears on its own line above Undo. While Undo is on
  offer the whole box takes the pointer, as before, so a press on the message
  cannot reach a control hidden under it. (CAL-V2-02, CAL-V3-01)
- **A faded Undo button can no longer be focused or pressed (P3).** (CAL-V1-05)
- **A setting that does not change no longer changes the next row (P3).** Pressing
  the mode already selected, or retyping the same Default vol, made the next new
  row take the default instead of inheriting the previous row. (CAL-V1-07)
- **The Summary row stays short at phone width (P3).** A long note stacked one word
  per line. The table still scrolls sideways inside its card. (CAL-V1-06)
- **An empty count box given `40e` is blanked (P3).** 1.3.1 did this only for a box
  that already held a count. (CAL-V1-03)

## 1.3.1 — 2026-12

Loop-2026-12 review round 2 (finding ids CAL-V1-nn, from the check of 1.3.0).
No computed value, default or export column changes. The twin repo carries the
identical change.

### Fixed

- **A press right after typing is no longer lost (P1).** Leaving a box redrew the
  page while the mouse button was still down, so whatever was under the pointer
  could move away (a flag appears, a column widens): at phone width the first
  press on "Add sample" did nothing, and at wider screens the same happened to
  delete buttons, mode chips, "+ Replicate" and the Excl box. The value is stored
  at once; the redraw now waits for the button to come up. (CAL-V1-01)
- **Enter on a delete button deletes one row (P2).** A second or held Enter deleted
  the row that moved up. Focus now goes to that row, where Enter does nothing and
  Tab carries on. (CAL-V1-02)
- **Boxes show what is stored (P2).** A dilution typed as `-6` or `1e-6`, a cleared
  sample name, or a filled count box left as `40e` stayed on screen after the box lost focus.
  (CAL-V1-03)
- **The "ambiguous dilution" message only suggests entries that are accepted (P2).**
  It could suggest `1e-100` or `1e-16` (factor 2), which were then refused. Which
  entries are accepted has not changed. (CAL-V1-04)

## 1.3.0 — 2026-12

Loop-2026-12 review round 1 (finding ids CAL-R1-nn; see `LOOP-2026-12.md`). The
twin repo carries the identical change.

### Numbers change

- **Numbers change: the raw export's titer cell for a replicate that scored zero
  is now 0 (was blank).** Example: 50 / 0 / 60 colonies at 10⁻⁶, 100 µL exports
  5.0e8, 0, 6.0e8 (was 5.0e8, blank, 6.0e8), so `AVERAGE` of the raw column is
  3.667e8 like the Summary mean (was 5.5e8, +50 %). Nothing on screen changes.
  (CAL-R1-02)
- **Numbers change: dilution entries that were accepted and gave a titer from an
  implausible exponent are now refused.** An exponent above 20 (e.g. `100` gave
  5.50×10¹⁰² for 55 colonies; with factor 5, `625` gave k=625), and the two-/
  three-digit integers that are a whole power of the factor (`10`, `100` at
  factor 10; `25`, `625` at factor 5), which were read as exponents 10, 100, 25,
  625 although they are also valid folds. Exponents 13–20 are accepted with a
  warning. Every plausible entry that parsed before gives the same exponent as
  before (`6`, `-6`, `1e-6`, `10^-6`, `1000000`, and `11`/`12`). (CAL-R1-04)
- **Numbers change: volume, dilution factor and count are no longer silently
  changed.** A volume of 0.5 µL now computes as 0.5 µL (was stored as 1 µL, so
  the titer was half the true value: 12 colonies at 10⁻³ gives 2.40×10⁷, was
  1.20×10⁷); 0, a negative or non-numeric volume is refused (was 1 µL). A
  dilution factor of 3.16 is used as typed (was rounded to 3: 40 colonies at
  k=2, 100 µL gives 3994.24, was 3600) and 1.5 is used as 1.5 (was 2); 0, 1,
  empty or non-numeric is refused (was 10 or 2). A count of 12.7 is refused
  (was rounded to 13). (CAL-R1-07)

### Fixed

- **Focus and clicks survive an edit (P1).** Every edit rebuilt the page, so Tab
  after typing a count landed on the page body and a click on a button right
  after an edit was swallowed. The page is now patched in place. (CAL-R1-01;
  a press could still be lost where the redraw moved things, fixed in 1.3.1.)
- **Default vol and New replicate mode reach the rows (P1).** They update empty
  rows still on the old default and the next row you add; a row with a count is
  never changed. (CAL-R1-03)
- **Phone width (P2).** The page no longer scrolls sideways at 390 px, and the
  quick table and Replicates tables stack so the titer sits beside the count.
  (CAL-R1-05, CAL-R1-06)
- **Excel export.** A control character in a sample name no longer makes the
  .xlsx unreadable. (CAL-R1-08)
- **Statistics are defined where shown (P2).** Summary table prints what n, SD
  and CV% are; a sample with replicates at different dilutions gets a note; the
  Summary export gains `window_plate_min/max`, `window_spot_min/max`, `sd_type`
  and `app_version` columns at the end. (CAL-R1-10)
- **Spot row at a plate volume** shows a "spot at N µL?" flag. (CAL-R1-11)
- **Saved data that cannot be read** (a sample without replicates, non-numeric
  fields) no longer blanks the page. (CAL-R1-13)
- **Undo** for delete sample / replicate. (CAL-R1-15)
- **Display.** `sci()` no longer prints `10.0×10⁸` (999600000 shows 1.00×10⁹; 9996
  shows 1.00×10⁴, was 10000); CSV downloads carry a UTF-8 BOM. (CAL-R1-16)
- **Count window** min above max is refused; dark-mode primary buttons and
  muted text meet WCAG AA contrast. (CAL-R1-17)

### Tests

- `tests/run.mjs` 23 → 57 tests; `tests/twin-check.mjs` now compares 51 items
  (exports, render, handlers, constants, CSS), takes `TWIN_DIR`, fails under
  `CI=1` when the sibling is missing; new `tests/ui.mjs` (Playwright). (CAL-R1-12)
- Two existing tests were changed on purpose: `parseCount('12.6')` is now an
  error (was 13), and the spot-window test uses a 10 µL spot volume (a 100 µL
  spot row now carries the new flag).

### Deferred

- CAL-R1-14 (an optional pooled titer for dilution series) is the owner's call.

## 1.2.0 — 2026-09-14

Fixes from the 2026-09 audit (`AUDIT-2026-09.md`), ported from the identical
fixes already applied to the phage twin, [pfu-calculator](https://github.com/mbaffour/pfu-calculator).

### Fixed

- **Zero-count replicates were dropped from the mean (CFU-1, P1).** A
  replicate that genuinely scored 0 colonies is now kept as a real
  observation in both `n` and the mean, instead of being silently excluded
  (which biased the reported titer upward). Only when *every* usable
  replicate is zero is the sample now reported as a detection limit.
  Replicate notes distinguish "N zero-count plates included" from
  TNTC/excluded counts.
- **SD of exactly 0 rendered as "—" and exported blank (CFU-2, P2).** Fixed
  by testing `isFinite(sd)` instead of `sd>0` in both the on-screen summary
  and the CSV/xlsx export.
- **Countable window made configurable and per-replicate (CFU-3/CFU-4, P2).**
  The 30–300 (plate) / 3–30 (spot) window — already the correct CFU
  convention, unlike the borrowed-from-CFU window the PFU twin had — is now
  editable in the settings bar with a one-line source citation, and is
  looked up per-replicate by that replicate's own Plate/Spot mode rather
  than one session-wide setting, so a sheet mixing full plates and spot
  assays flags every row correctly.
- **Dilution entry only accepted a literal exponent (CFU-5, P2).** The field
  now accepts an exponent (`6`), a fold (`1000000`), or scientific notation
  (`1e-6` / `10^-6`), all validated against the configured dilution factor.
  A negative or invalid value is rejected with a message instead of being
  silently clamped to 0 ("neat"), which used to produce a 10⁶ error. The
  dilution column header is now derived from the actual factor instead of
  a hardcoded "10^-k".
- **No LICENSE file (CFU-13, P2).** Added MIT `LICENSE`.
- **Zero accessibility markup (CFU-7, P2).** Added `<label for>` /
  `aria-label` on every input, `role="group"`/`aria-pressed` on chip
  toggles, `<thead>` + `scope="col"` on every table, `aria-live="polite"`
  on the summary and toast regions, and an `.sr-only` label on the actions
  column.
- **Non-numeric/comma-decimal colony counts coerced to 0 (CFU-9, P3).**
  `"abc"` and `"1,5"` are now rejected with a message instead of silently
  becoming 0 (which used to fabricate a false detection-limit result).
- **Dead `defSample()` removed (CFU-10, P3).** Unreachable, unused.
- **ZIP export wrote an invalid DOS date/time of all zeros (CFU-11, P3).**
  The hand-rolled ZIP writer now encodes the real export date/time; it
  previously decoded to the invalid calendar date 1980-00-00.
- **Missing spot-plating guidance (CFU-12, P2).** The in-app hint and the
  README now both carry the warning that a spot assay plates far less than
  a full plate and the volume field needs to reflect the actual drop
  spotted (often 5–10 µL), not the full-plate default of 100 µL.
- **No shared test between the twin repos (CFU-14, P2).** Added
  `tests/twin-check.mjs`, which extracts the shared calculation logic
  (titer formula, mean/SD/CV, count/dilution parsing, count window, export
  helpers) from both this repo's and pfu-calculator's `index.html`,
  normalises the expected colonies↔plaques / CFU↔PFU vocabulary
  difference, and fails if anything else has drifted. The same file was
  added to pfu-calculator so either repo can run it locally.
- **Stale cross-repo comment.** The comment above `cfuOf()` claimed it was
  "character-identical" to Dilution Designer's `titerFromPlaques()`, which
  takes one pooled dilution factor and a volume in **mL**, not a
  factor+step pair and **µL** — equivalent arithmetic, never code-identical.
  The comment now says so. The claim of identity with `pfuOf()` in the PFU
  Calculator (same function body, `plaques` instead of `colonies`) is
  accurate and kept.

### Deferred / Won't fix

See `AUDIT-2026-09.md` for the full list with reasoning.

## 1.0.x — earlier

- Quick table entry mode as the default (one row per sample).
- Initial CFU Calculator: colony counts to CFU/mL, replicates, mean ± SD,
  CSV/xlsx export.
