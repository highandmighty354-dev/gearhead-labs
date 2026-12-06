#!/usr/bin/env node
/* Gearhead Labs — formula fingerprints of the engine against the production reference data (docs/DEFERRED-WORK-REGISTER.md, GH-ENG-014).

   Every registry formula has a fingerprint, "fv1-" plus an FNV-1a hash of its expressions, units and options (GH_ENGINE.describe(id).formula_version). The production
   database holds one `formula_versions` row per calculator with the fingerprint that was exported from the engine (supabase/migrations/0005_reference_seed.sql, frozen
   and byte-identical to the provisioned database), and a saved calculation points at that row with a foreign key. A formula that is corrected therefore gets a NEW
   fingerprint, and the new row has to be added by a new, reviewed migration (rows are never altered or deleted) before a calculation made with the corrected formula
   can be stored.

   This test makes that visible instead of silent. For every one of the 577 calculators of the seed:
     - the engine must know the calculator and name the same registry;
     - the fingerprint must equal the seed's, EXCEPT for the calculators listed in VERSIONED below, each tied to a register entry. A listed calculator must carry
       exactly the recorded new fingerprint (a further edit to its formula is noticed) and must differ from the seed (so the list cannot go stale).
   Run: node premium/tests/formula-fingerprints.test.js   (GH_ENGINE=path tests another copy of the engine)
   Exit code 0 = engine and seed agree apart from the recorded corrections, 1 otherwise. */
'use strict';
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const REPO = path.resolve(__dirname, '..', '..');
const F124 = 'F1_12_4_Gearhead_Labs_Automotive_Math_Encyclopedia_Universal_batch9_1.html';
let playwright;
try { playwright = require('playwright'); } catch (e) { playwright = require(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright')); }
const CHROMIUM = process.env.GH_CHROMIUM || (fs.existsSync('/opt/pw-browsers/chromium-1194/chrome-linux/chrome') ? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' : undefined);

/* calculators whose formula was corrected after the seed was exported: the fingerprint the engine now computes, and the register entry that explains it */
const VERSIONED = {
  dew_point: { version: 'fv1-73ddeaf4', seed: 'fv1-260e7f34', register: 'GH-DEF-005 / GH-ENG-014' },
  distance_converter: { version: 'fv1-4001b424', seed: 'fv1-36d27af2', register: 'GH-DEF-019 / GH-ENG-014' },  // yards -> km constant 0.000914 corrected to 0.0009144
  bolt_torque_spec: { version: 'fv1-25b1f973', seed: 'fv1-f63ea4c8', register: 'GH-DEF-034 / GH-ENG-014' },      // the thread entered (was 16 or 20 TPI) and proof strength by size; production row deferred
  bolt_stretch: { version: 'fv1-8e827c77', seed: 'fv1-d48e7340', register: 'GH-DEF-036 / GH-ENG-014' },         // stretch -> clamp load through shank and thread in series (was load -> stretch of one uniform bar); production row deferred
  fuel_pump_sizing: { version: 'fv1-f5c74781', seed: 'fv1-c9780487', register: 'M1 decision D1 (PR #12) / migration 0409' },  // validity rule (HP, BSFC, density > 0; margin >= 1.0) moved into the registry; 0409 prepared, not applied
  // Stage 2 calculator repairs (2026-11-18): the registry row carried the same defect as the page; migration 0410 prepared, not applied
  diesel_power_from_fuel: { version: 'fv1-b16d2d94', seed: 'fv1-0ab8e5a1', register: 'GH-DEF-045 / migration 0410' },  // fuel [lb/hr] / BSFC; the x60 (a lb/min factor) removed
  piston_position: { version: 'fv1-09188b84', seed: 'fv1-908de781', register: 'GH-DEF-047 / migration 0410' },  // slider-crank distance below TDC (was r - x)
  cranking_compression: { version: 'fv1-59c91f10', seed: 'fv1-95fbced0', register: 'GH-DEF-048 / migration 0410' },  // IVC is ABDC (crank at 180 + IVC from TDC); trapped stroke = x (was angle IVC and stroke - x); gauge pressure primary, absolute second (2026-11-20; replaced fv1-ef403b86 in the unapplied 0410)
  wet_bulb: { version: 'fv1-782fda42', seed: 'fv1-a2a279c6', register: 'GH-DEF-050 / migration 0410' },  // Stull (2011) evaluated in degC and converted back to degF (was evaluated in degF)
  rc_fuel_stint: { version: 'fv1-6d100b74', seed: 'fv1-072e823c', register: 'GH-DEF-057 / migration 0410' },  // fuel rounded up to 0.01 gal; Max Green Laps from the unrounded fuel, floored after removing floating-point noise (3.6 / 0.12 gave 29) (2026-11-20; replaced fv1-523c3d67 in the unapplied 0410)
  diesel_smoke_limit: { version: 'fv1-64771dd0', seed: 'fv1-e12aa323', register: 'GH-DEF-046 / migration 0410' },  // fuel = air / (lambda x 14.5, diesel stoichiometric AFR; owner decision 2026-11-18) (was air / lambda)
  // GH-DEF-051 (2026-12-03): the registry row was fixed at 5 lugs (m / sin(pi/5)) whatever the lug count; migration 0411 prepared, not applied
  bolt_pattern: { version: 'fv1-b346752d', seed: 'fv1-c7d41fe1', register: 'GH-DEF-051 / migration 0411' },
  // Stage 2 (2026-12-05, owner direction "make Free perfect"); migration 0412 prepared, not applied
  wire_gauge: { version: 'fv1-1e515343', seed: 'fv1-fd58ce46', register: 'GH-DEF-072 / migration 0412' },  // smallest AWG with area >= CM, 20 AWG to 4/0 (was half-area cut-offs, capped at 6 AWG)
  lease_vs_buy: { version: 'fv1-db442be8', seed: 'fv1-8034efb4', register: 'GH-DEF-073 / migration 0412' },  // buy net cost less the entered residual (was a hidden 40 %)
  stripe_win_margin: { version: 'fv1-261ef320', seed: 'fv1-57ece34b', register: 'GH-DEF-074 / migration 0412' },
  christmas_tree: { version: 'fv1-f1cd1220', seed: 'fv1-3021c67d', register: 'GH-DEF-041 / migration 0412' },
  // Stage 4 (2026-12-05, owner direction "fix the known wrong answers"); migration 0413 prepared, not applied
  ct_sway_bar: { version: 'fv1-1fe0b76a', seed: 'fv1-0ea4983f', register: 'GH-DEF-049 / migration 0413' },  // roll stiffness k_bar MR^2 T^2 pi/180 per degree, MR measured (independent x/l, solid s/T); was k_bar arm^2/2 per radian, track had no effect
  ackermann_angle: { version: 'fv1-408c3d9b', seed: 'fv1-9cf285fb', register: 'GH-DEF-052 / migration 0413' },  // atan(L/(R - T/2)), new track input (was atan(L/(R - L/2)))
  e85_blend: { version: 'fv1-97577f0f', seed: 'fv1-746ea6d9', register: 'GH-DEF-056 / migration 0413' }  // remove = V(c - t)/c with E0 refill; total after adding  // tree type option: green after first amber 0.4 s Pro / 1.5 s Sportsman; perfect RT 0.4 / 0.5 (was 0.1 x 3)  // two outputs: time margin, distance = dt x trap mph x 5280/3600 (was a fixed ~60 mph, one output)  // even lug count: PCD = measurement (across opposite studs); odd: m / sin(pi/N) (adjacent studs); whole lug count >= 3, measurement > 0
};

(async () => {
  const seed = fs.readFileSync(path.join(REPO, 'supabase/migrations/0005_reference_seed.sql'), 'utf8');
  const rows = [...seed.matchAll(/^\s*\('([a-z0-9_]+)', '(fv1-[0-9a-f]{8})', '[0-9.]+', '([A-Z0-9_]+)'/gm)].map(m => ({ id: m[1], version: m[2], registry: m[3] }));
  const browser = await playwright.chromium.launch({ executablePath: CHROMIUM });
  const page = await (await browser.newContext()).newPage(); page.setDefaultTimeout(8000);
  const pageErrors = []; page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('file://' + (process.env.GH_ENGINE ? path.resolve(process.env.GH_ENGINE) : path.join(REPO, F124)), { waitUntil: 'load', timeout: 60000 });
  const got = await page.evaluate(ids => Object.fromEntries(ids.map(id => { try { const d = GH_ENGINE.describe(id); return [id, d ? { version: d.formula_version, registry: d.registry } : null]; } catch (e) { return [id, { error: String(e.message || e) }]; } })), rows.map(r => r.id));
  await browser.close();

  let failures = 0; const lines = [], fail = m => { failures++; lines.push('  FAIL ' + m); };
  if (rows.length !== 577) fail(`the seed lists ${rows.length} formula versions, expected 577`);
  /* Retired calculators (catalog/check-catalog.js RETIRED): taken off the site on an owner decision; their seed row is history, so
     the engine must NOT describe them any more. */
  const RETIRED = { insurance_estimator: '2026-12-05 owner decision' };
  for (const id of Object.keys(RETIRED)) {
    if (!rows.some(r => r.id === id)) fail(`retired ${id}: no longer in the seed (seed rows are never deleted)`);
    else if (got[id] && !got[id].error) fail(`retired ${id}: the engine still describes it`);
  }
  for (const r of rows) {
    if (r.id in RETIRED) continue;
    const g = got[r.id], v = VERSIONED[r.id];
    if (!g || g.error) { fail(`${r.id}: the engine does not describe it${g && g.error ? ' (' + g.error + ')' : ''}`); continue; }
    if (g.registry !== r.registry) fail(`${r.id}: registry ${g.registry}, the seed says ${r.registry}`);
    if (v) {
      if (v.seed !== r.version) fail(`${r.id}: the ledger records seed fingerprint ${v.seed}, the seed has ${r.version}`);
      if (g.version === r.version) fail(`${r.id}: the engine fingerprint equals the seed's again — remove it from VERSIONED (the list is stale)`);
      else if (g.version !== v.version) fail(`${r.id}: engine fingerprint ${g.version}, recorded ${v.version} (${v.register}) — the corrected formula was edited again; record the new fingerprint and its migration`);
    } else if (g.version !== r.version) fail(`${r.id}: engine fingerprint ${g.version} differs from the production seed's ${r.version} and is not recorded in VERSIONED — a changed formula needs a new formula_versions row (GH-ENG-014)`);
  }
  for (const id of Object.keys(VERSIONED)) if (!rows.some(r => r.id === id)) fail(`${id}: listed in VERSIONED but not in the seed`);
  /* D3 (GH-ENG-014): the engine's fingerprint must be each calculator's LATEST formula_versions row across the migrations, so a
     corrected formula without its migration, or a migration without the engine change, fails here */
  const FV = require(path.join(REPO, 'catalog/formula-versions.js')).read(REPO);
  for (const [id, r] of Object.entries(FV.latest)) {
    const g = got[id];
    if (g && !g.error && (g.version !== r.version || g.registry !== r.registry)) fail(`${id}: engine ${g.version} (${g.registry}), latest migrated formula_versions row ${r.version} (${r.registry}, ${r.file})`);
  }
  for (const [id, v] of Object.entries(VERSIONED)) {
    const h = FV.history[id] || [];
    if (!h.length || h[h.length - 1].version !== v.version || h[h.length - 1].file === '0005_reference_seed.sql') fail(`${id}: VERSIONED ${v.version} has no later migration row (latest: ${h.length ? h[h.length - 1].version + ' in ' + h[h.length - 1].file : 'none'})`);
    if (!h.some(r => r.version === v.seed)) fail(`${id}: its original row ${v.seed} is no longer defined`);
  }
  if (pageErrors.length) { failures++; lines.push('PAGE ERRORS:\n' + pageErrors.slice(0, 5).join('\n')); }
  if (lines.length) console.log(lines.join('\n'));
  const same = rows.filter(r => got[r.id] && got[r.id].version === r.version).length;
  console.log(`\nformula-fingerprint tests: ${rows.length} seed formulas checked (${Object.keys(RETIRED).length} retired): ${same} identical to the production seed, ${Object.keys(VERSIONED).length} recorded as corrected; ${failures} failure(s)`);
  process.exit(failures ? 1 : 0);
})();
