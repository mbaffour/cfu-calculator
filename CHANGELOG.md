# Changelog

All notable changes to this project are documented here.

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
