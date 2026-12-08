#!/usr/bin/env node
/* Gearhead Labs — the live site runs the formulas that were tested (CR-01, calculator registry audit 2026-11-28).

   THE DEFECT. The live site is index.html: app-shell.js loads the engine page in a frame and then injects qa-math-corrections.js into it. That file carried a block,
   written in August for the E1.1.0 engine, that overwrote ten formula-registry entries at runtime (bmep_from_torque, ride_frequency, natural_frequency,
   lateral_acceleration, ackermann_angle, dynamic_pressure, otto_efficiency, fraction_simplify, decimal_to_mixed_number, nmm_to_lbft). The F1.12.4 engine already
   carries the corrected formulas, so on the live site two became wrong (lateral_acceleration 2.15x low, dynamic_pressure 69x low), two no longer matched their pages
   (ackermann_angle, otto_efficiency), nmm_to_lbft showed "LB-IN" as its result label, and all ten produced fingerprints that exist in no migration. Every other
   suite opens the engine page on its own, so none of them could see it.

   WHAT THIS TEST DOES (real Chromium; the repository served over http; every request that is not to the local server is refused, so no network and no Supabase).
     A. Static: no script the live site loads besides the engine page itself (index.html's scripts and the three app-shell.js injects) assigns to a formula registry
        (GH_E1_FORMULAS, GH_E101_FORMULAS, GH_LEGACY_FORMULAS, GH_BACKFILL_FORMULAS), so the override block cannot come back unnoticed.
     B. The engine page opened on its own (the page every other suite tests): every registry entry, every fingerprint, and the engine self-test (ghSelfTest).
     C. The live index.html, signed out, with its normal script-loading sequence (the frame is ready, then the shell's later re-syncs have run):
          - every registry entry and every fingerprint equal the engine page's exactly (all four registries, every id);
          - the ten calculators above carry their approved database seed fingerprint (supabase/migrations/0005_reference_seed.sql) and their seed registry;
          - every registry calculator's fingerprint equals its latest formula_versions row across the migrations (catalog/formula-versions.js);
          - ghSelfTest gives the same totals and failing rows as the engine page in every group except "renderer" (signed out, the Premium gate replaces the
            Premium calculators' pages with an upgrade card, so their renderer rows cannot run; that group is compared in D).
     D. The live index.html with the local development Premium account (the shell's own development sign-in; nothing is bought, nothing leaves the machine): the
        registry check of C again, and ghSelfTest identical to the engine page in every group, renderer rows included.
     No page errors in any load.

   Run: node premium/tests/live-formula-parity.test.js   (VERBOSE=1 prints passes; GH_REPO=dir tests another checkout, e.g. a copy of an older commit)
   Exit code 0 = every check passed, 1 = at least one failed. */
'use strict';
const path = require('path'), http = require('http'), fs = require('fs'), { execSync } = require('child_process');
const REPO = process.env.GH_REPO ? path.resolve(process.env.GH_REPO) : path.resolve(__dirname, '..', '..');
const F124 = 'F1_12_4_Gearhead_Labs_Automotive_Math_Encyclopedia_Universal_batch9_1.html';
let playwright;
try { playwright = require('playwright'); } catch (e) { playwright = require(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright')); }
const CHROMIUM = process.env.GH_CHROMIUM || (fs.existsSync('/opt/pw-browsers/chromium-1194/chrome-linux/chrome') ? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' : undefined);
const FV = require(path.join(REPO, 'catalog/formula-versions.js')).read(REPO);

const TEN = ['bmep_from_torque', 'ride_frequency', 'natural_frequency', 'lateral_acceleration', 'ackermann_angle', 'dynamic_pressure', 'otto_efficiency',
  'fraction_simplify', 'decimal_to_mixed_number', 'nmm_to_lbft'];
const REGISTRIES = ['GH_E1_FORMULAS', 'GH_E101_FORMULAS', 'GH_LEGACY_FORMULAS', 'GH_BACKFILL_FORMULAS'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

let checks = 0, failures = 0; const lines = [];
const check = (name, ok, detail) => { checks++; if (!ok) { failures++; lines.push(`  FAIL ${name}: ${detail}`); } else if (process.env.VERBOSE) lines.push(`  ok   ${name}`); };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
      const f = path.join(REPO, p);
      if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

/* A. every local script of index.html plus every script app-shell.js injects into the engine frame */
function liveScripts() {
  const idx = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8'), shell = fs.readFileSync(path.join(REPO, 'app-shell.js'), 'utf8');
  const fromIndex = [...idx.matchAll(/<script[^>]*\ssrc="([^"?]+)(?:\?[^"]*)?"/g)].map(m => m[1]).filter(s => !/^https?:/.test(s));
  const injected = [...shell.matchAll(/inject\(w,'([^']+)'\)/g)].map(m => m[1]);
  return { fromIndex, injected, all: [...new Set([...fromIndex, ...injected])] };
}
const REGISTRY_WRITE = /\b(?:window\.|w\.)?GH_(?:E1|E101|LEGACY|BACKFILL)_FORMULAS\s*(?:\.\s*[A-Za-z0-9_$]+|\[[^\]]+\])(?:\s*(?:\.\s*[A-Za-z0-9_$]+|\[[^\]]+\]))*\s*(?:=(?!=)|\+=|-=)|\b(?:Object\.assign|delete)\s*\(?\s*(?:window\.|w\.)?GH_(?:E1|E101|LEGACY|BACKFILL)_FORMULAS\b/;

/* what the frame's engine holds: every registry entry (as JSON, functions as source text), every fingerprint, and the self-test */
const SNAPSHOT = `(() => {
  const regs = {}, fv = {};
  for (const n of ${JSON.stringify(REGISTRIES)}) {
    const r = eval('typeof ' + n + ' !== "undefined" ? ' + n + ' : null');
    regs[n] = r ? Object.fromEntries(Object.keys(r).map(k => [k, JSON.stringify(r[k], (kk, vv) => typeof vv === 'function' ? String(vv) : vv)])) : null;
    if (r) for (const k of Object.keys(r)) { try { const d = GH_ENGINE.describe(k); fv[k] = d ? d.formula_version + ' ' + d.registry : null; } catch (e) { fv[k] = 'ERROR ' + e.message; } }
  }
  let self; try { const s = ghSelfTest({ quiet: true });
    self = { total: s.total, passed: s.passed, failed: s.failed, byGroup: s.byGroup, failures: s.failures.map(f => f.group + ':' + f.label + ' | ' + (f.detail || JSON.stringify({ e: f.expected, g: f.got }))) };
  } catch (e) { self = { error: String(e && e.message || e) }; }
  return { regs, fv, self };
})()`;

async function standalone(browser, port) {
  const page = await (await browser.newContext()).newPage(); page.setDefaultTimeout(30000); const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e).slice(0, 160)));
  await page.route('**/*', rt => rt.request().url().startsWith(`http://127.0.0.1:${port}/`) ? rt.continue() : rt.abort());
  await page.goto(`http://127.0.0.1:${port}/${F124}`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof GH_ENGINE !== 'undefined' && typeof ghSelfTest === 'function');
  await page.waitForTimeout(800);
  const snap = await page.evaluate(SNAPSHOT);
  await page.context().close();
  return { snap, errors };
}

/* the live site: index.html, its scripts in their normal order, the frame ready and the shell's late re-syncs (300 ms, 1 s) done */
async function live(browser, port, premium) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const page = await ctx.newPage(); page.setDefaultTimeout(30000); const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e).slice(0, 160)));
  await page.route('**/*', rt => rt.request().url().startsWith(`http://127.0.0.1:${port}/`) ? rt.continue() : rt.abort());
  if (premium) {
    await page.goto(`http://127.0.0.1:${port}/index.html?view=profile`);
    await page.waitForFunction(() => document.body.classList.contains('ghp-ready'));
    const mode = await page.evaluate(() => GHP.services.mode);
    check('Premium load: the shell runs its local development sign-in (no backend)', mode === 'development', mode);
    await page.fill('form[data-form="signin"] input[name="email"]', 'live-parity@example.test');
    await page.click('form[data-form="signin"] button[type="submit"]');
    await page.waitForSelector('[data-action="dev-plan"][data-plan="premium"]');
    await page.click('[data-action="dev-plan"][data-plan="premium"]');
    await page.waitForFunction(() => GHP.services.entitlements && GHP.services.entitlements.isPremium());
    await page.evaluate(() => GHP.shell.go('calculators'));
  } else {
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
  }
  await page.waitForFunction(() => { const f = document.getElementById('app'); return f && f.__ghReady; });
  await page.waitForTimeout(1500);
  const frame = page.frames().find(f => f.url().includes(F124));
  if (!frame) { await ctx.close(); return { error: 'the engine frame was not found' }; }
  const injected = await frame.evaluate(() => [...document.querySelectorAll('script[data-gh-inject]')].map(s => s.dataset.ghInject));
  const gated = await frame.evaluate(() => { try { return typeof RENDERS.brake_rotor_temp === 'function' && !!RENDERS.brake_rotor_temp.__ghPremiumGated; } catch (e) { return null; } });
  const snap = await frame.evaluate(SNAPSHOT);
  await ctx.close();
  return { snap, errors, injected, gated };
}

function compareRegistries(label, ref, got) {
  for (const n of REGISTRIES) {
    const a = ref.regs[n] || {}, b = got.regs[n] || {};
    const missing = Object.keys(a).filter(k => !(k in b)), extra = Object.keys(b).filter(k => !(k in a)), changed = Object.keys(a).filter(k => k in b && a[k] !== b[k]);
    check(`${label}: ${n} has the same ${Object.keys(a).length} entries as the engine page, each identical`, !missing.length && !extra.length && !changed.length,
      `changed ${changed.slice(0, 12).join(', ') || '-'}; missing ${missing.slice(0, 6).join(', ') || '-'}; extra ${extra.slice(0, 6).join(', ') || '-'}`);
  }
  const fvDiff = Object.keys(ref.fv).filter(k => ref.fv[k] !== got.fv[k]);
  check(`${label}: all ${Object.keys(ref.fv).length} registry fingerprints equal the engine page's`, !fvDiff.length,
    fvDiff.slice(0, 12).map(k => `${k} ${ref.fv[k]} -> ${got.fv[k]}`).join('; '));
  for (const id of TEN) {
    const seed = (FV.history[id] || [])[0], g = (got.fv[id] || '').split(' ');
    check(`${label}: ${id} carries its approved seed fingerprint ${seed ? seed.version : '(none)'} (${seed ? seed.file : '-'})`,
      !!seed && seed.file === '0005_reference_seed.sql' && g[1] === seed.registry && (g[0] === seed.version || (FV.latest[id] && g[0] === FV.latest[id].version)), `live ${got.fv[id]}`);   // or a later correction with its own migrated formula_versions row (ackermann_angle, GH-DEF-052, migration 0413)
  }
  const latestDiff = Object.keys(FV.latest).filter(id => id in got.fv && got.fv[id] !== `${FV.latest[id].version} ${FV.latest[id].registry}`);
  const covered = Object.keys(FV.latest).filter(id => id in got.fv).length;
  check(`${label}: every registry calculator with a formula_versions row (${covered}) names its latest row across the migrations`, covered > 500 && !latestDiff.length,
    latestDiff.slice(0, 12).map(id => `${id} live ${got.fv[id]}, migrations ${FV.latest[id].version} (${FV.latest[id].file})`).join('; '));
}

function compareSelfTest(label, ref, got, groups) {
  if (got.self.error || ref.self.error) { check(`${label}: ghSelfTest runs`, false, got.self.error || ref.self.error); return; }
  const pick = s => groups ? s.failures.filter(f => groups.includes(f.split(':')[0])) : s.failures;
  const byG = s => JSON.stringify(Object.fromEntries(Object.entries(s.byGroup).filter(([g]) => !groups || groups.includes(g)).sort()));
  check(`${label}: ghSelfTest per-group totals equal the engine page's${groups ? ' (' + groups.join(', ') + ')' : ''}`, byG(ref.self) === byG(got.self),
    `engine page ${byG(ref.self)} | live ${byG(got.self)}`);
  const a = pick(ref.self), b = pick(got.self);
  const onlyLive = b.filter(f => !a.includes(f)), onlyRef = a.filter(f => !b.includes(f));
  check(`${label}: ghSelfTest fails exactly the rows the engine page fails`, !onlyLive.length && !onlyRef.length,
    `only live: ${onlyLive.slice(0, 8).join(' || ') || '-'}; only engine page: ${onlyRef.slice(0, 8).join(' || ') || '-'}`);
  if (!groups) check(`${label}: ghSelfTest grand totals equal the engine page's (${ref.self.total} / ${ref.self.passed} / ${ref.self.failed})`,
    ref.self.total === got.self.total && ref.self.passed === got.self.passed && ref.self.failed === got.self.failed, JSON.stringify([got.self.total, got.self.passed, got.self.failed]));
}

(async () => {
  /* A */
  const s = liveScripts();
  check('index.html and app-shell.js still load the scripts this test reads (qa-math-corrections.js among the injects)', s.fromIndex.includes('app-shell.js') && s.injected.includes('qa-math-corrections.js'), JSON.stringify(s));
  for (const f of s.all) {
    const p = path.join(REPO, f);
    if (!fs.existsSync(p)) { check(`live script ${f} exists`, false, 'missing'); continue; }
    const src = fs.readFileSync(p, 'utf8'), hit = src.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => REGISTRY_WRITE.test(l));
    check(`live script ${f} does not assign to a formula registry`, !hit.length, hit.slice(0, 4).map(([n, l]) => `line ${n}: ${l.trim().slice(0, 120)}`).join(' | '));
  }

  const srv = await serve(), port = srv.address().port;
  const browser = await playwright.chromium.launch({ executablePath: CHROMIUM });
  try {
    /* B */
    const ref = await standalone(browser, port);
    check('engine page: ghSelfTest runs', !ref.snap.self.error && ref.snap.self.total > 0, ref.snap.self.error);
    check('engine page: no page errors', !ref.errors.length, ref.errors.join(' | '));
    check('engine page: the ten calculators carry their seed fingerprints (reference sanity)',
      TEN.every(id => [((FV.history[id] || [])[0] || {}).version, (FV.latest[id] || {}).version].includes((ref.snap.fv[id] || '').split(' ')[0])), TEN.map(id => `${id} ${ref.snap.fv[id]}`).join('; '));

    /* C */
    const out = await live(browser, port, false);
    if (out.error) check('signed-out live load', false, out.error);
    else {
      check('signed-out live load: the shell injected qa-math-corrections.js and the Premium gate into the engine frame',
        out.injected.includes('qa-math-corrections.js') && out.injected.includes('premium-calculator-gating.js') && out.gated === true, JSON.stringify(out));
      compareRegistries('signed-out live site', ref.snap, out.snap);
      compareSelfTest('signed-out live site', ref.snap, out.snap, ['setup', 'formula', 'alias', 'structure', 'roundtrip', 'safety']);
      check('signed-out live load: no page errors', !out.errors.length, out.errors.join(' | '));
    }

    /* D */
    const prem = await live(browser, port, true);
    if (prem.error) check('Premium live load', false, prem.error);
    else {
      check('Premium live load: qa-math-corrections.js injected and the gate passes the real calculators through',
        prem.injected.includes('qa-math-corrections.js') && prem.gated === true, JSON.stringify({ injected: prem.injected, gated: prem.gated }));
      compareRegistries('Premium live site', ref.snap, prem.snap);
      compareSelfTest('Premium live site', ref.snap, prem.snap, null);
      check('Premium live load: no page errors', !prem.errors.length, prem.errors.join(' | '));
    }
  } finally { await browser.close(); srv.close(); }

  lines.forEach(l => console.log(l));
  console.log(`\nlive-formula-parity: ${checks} checks, ${failures} failure(s)`);
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error('live-formula-parity crashed: ' + (e && e.stack || e)); process.exit(1); });
