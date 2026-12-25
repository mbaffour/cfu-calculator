# CFU Calculator

Colony counts → CFU/mL, in a single self-contained HTML file.

**Live:** https://mbaffour.github.io/cfu-calculator/

- **Quick table** (the default): one row per sample — name, colonies, dilution (any factor, any step), volume plated, CFU/mL. `Enter` in a colonies box adds the next row and focuses it, so a plating series types straight down the column. New rows inherit the previous row's dilution, volume and mode.
- **Replicates & stats** is one chip away, for several plates per sample. A sample with multiple replicates shows its mean in the quick table with its inputs locked, so the two views can never disagree about the same data.
- Per-sample **mean ± SD and CV%** over every replicate that is not TNTC or Excl (replicates flagged outside the countable window stay in; SD is the sample SD, n−1, of the per-replicate CFU/mL values on the arithmetic scale; CV% = SD ÷ mean × 100) — zero-count plates are kept in the mean as real observations (only when *every* replicate is zero is the result reported as a detection limit).
- Each replicate carries its own **Plate / Spot** mode and is checked against that mode's own countable window — 30–300 CFU per plate is the standard countable range (Sutton, S., "Accuracy of Plate Counts", *J. Validation Technology* 17(3):42–46, 2011; adjust as needed), 3–30 for a spot — editable in the settings bar. Counts outside the window are flagged but still included; mark a plate **TNTC** or **Excl** to drop it from the stats.
- **Spot assays plate far less than a full plate** — set the volume to the drop you actually spotted (often 5–10 µL), not 100. The Spot mode's 3–30 window assumes this; leaving the volume at a full-plate default under-reports the titer by 10–20×.
- All-zero samples report a **detection limit** (`< 1 colony at the least-diluted plate`) instead of a bogus mean.
- Dilution entry accepts an exponent (`6`), a fold (`1000000`), or scientific notation (`1e-6` / `10^-6`) — all validated against the configured dilution factor and rejected with a message if invalid, never silently clamped.
- Colony counts reject non-numeric or comma-decimal input (`abc`, `1,5`) with a message instead of coercing to 0.
- Export a real **.xlsx** workbook (Raw counts + Summary sheets, numbers stay numeric) or CSV — no libraries, the OOXML writer is built in.
- Zero dependencies, no network, autosaves to your browser's local storage. Works from `file://`.

CFU/mL = colonies × dilution factor<sup>step</sup> ÷ volume plated (mL).

**Entry rules.** An entry that cannot be read is refused with a message and the
field goes back; nothing is rounded or replaced silently.

- Counts are whole numbers (`12.7` is refused). Volume is any positive number of
  µL (`0.5` is kept as 0.5). The dilution factor is any number above 1 (`3.16`
  for a half-log ladder is used as typed); changing it while counts are entered
  says every titer was recalculated (the exponents stay as typed).
- Dilution: an exponent (`6`), a fold written in full (`1000000`), `1e-6`,
  `10^-6`, `1/1e6`. An exponent above 20 is refused and 13–20 is accepted with a
  warning. A two- or three-digit integer that is a whole power of the factor
  (`10`, `100` at factor 10) is refused as ambiguous, never guessed.
- **Default vol** and **New replicate mode** apply to empty rows still on the old
  default and to the next row you add; a row that already has a count is never
  changed. After that, new rows inherit the previous row as before.
- A counted **Spot** row at 50 µL or more is flagged "spot at N µL?".
- ✕ on a sample or replicate can be undone from the toast.

**Exports.** The Summary sheet / CSV ends with `window_plate_min/max`,
`window_spot_min/max`, `sd_type` and `app_version` columns (earlier columns
unchanged). The raw sheet holds `0` for a replicate that scored zero, and blank
only for empty, TNTC or excluded replicates, so `AVERAGE` of that column equals
the Summary mean. CSV downloads begin with a UTF-8 byte-order mark so Excel on
Windows reads non-ASCII names correctly; a very old parser may show it as an
extra character before the first header.

**Tests.** `node tests/run.mjs` (arithmetic, parsing, exports, state),
`node tests/twin-check.mjs` (the two repos' shared code; `TWIN_DIR` points at
the sibling, and a missing sibling fails under `CI=1`), `node tests/ui.mjs`
(Playwright: focus, clicks, defaults, phone width; `PW_DIR` points at a folder
whose `node_modules` has Playwright, skipped if it is missing).

Also available as the **CFU Counts** module inside
[Dilution Designer](https://mbaffour.github.io/dilution-designer/), where counts
can be captured into the lab notebook and included in workspace backups.

## Related

The colony twin of the [PFU Calculator](https://mbaffour.github.io/pfu-calculator/)
— same code and the same export schema, colonies instead of plaques. The two
are kept in sync by `tests/twin-check.mjs`, which diffs the shared calculation
logic between both repos' `index.html` files (see that file's header comment).
