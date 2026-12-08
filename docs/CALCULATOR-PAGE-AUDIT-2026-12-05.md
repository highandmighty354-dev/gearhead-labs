# Calculator page audit — 2026-12-05

Every calculator page in the F1.12.4 page (745 calculator-kind tools; the Dashboard entry excluded) was rendered in headless Chromium
and checked for display and content problems. Read-only; script: a Playwright probe run against the page file (not committed).

## Owner direction

2026-12-05: go through every calculator page so each works at maximum simplicity and strength.

## Results

| Check | Before Stage 1 | After Stage 1 (this branch) |
|---|---|---|
| Related links: none from the same category | 636 | **0** |
| Related links: 6+ from the same category | 50 | **666** |
| Formula overflowing the Calculation basis card | 236 | **16** |
| Formula shown as raw code | 7 | 7 (Stage 2) |
| Page errors while rendering | 0 | 0 |
| Default result missing or NaN | 0 (12 simulator/special layouts to check by eye) | same |

Stage 1 is template-only: related tools ranked by topic, Calculation basis and Interpretation full width, and display-only symbol
clean-up (numbered or shared-tag field ids such as `stroke5`, `hp_p2`, `amps_wg` shown as `stroke`, `hp`, `amps` where unambiguous).
Engine, outputs, fingerprints unchanged.

## Stage 2 — Free pages (branch `feature/calculator-pages-stage2-free`)

Owner direction 2026-12-05: "Stage two, we get free perfect than tackle premium"; "Just fix it".

Re-audit of all 745 pages after Stage 2 (Free = 587):

| Check (Free pages) | After Stage 1 | After Stage 2 |
|---|---|---|
| Formula shown as code | 7 | **0** |
| Formula wider than its card | 15 | **0** |
| Formulas showing tag-coded symbols (`tsc_ow`, `cvc_q`, `wt_uw` …) | ~80 flagged | **0** (remaining subscripts are real: rpm₁/rpm₂, wt_old/wt_new …) |
| "How this is calculated" note where a formula exists | 8 | **0** (13 remain: lookups, heuristics, simulations, each saying so) |
| Worked example missing | 8 | **0** |
| Inputs listed as "Calculator-specific inputs" (all 745 pages) | every page without a registry formula (simulators, all 137 Premium expansion pages) | **0** |
| Generic intro / first FAQ answer | 745 | **0** (says what the tool calculates, from what) |
| Page errors | 0 | 0 |

### Calculation defects found and fixed (formula changes; migration 0412 PREPARED, NOT APPLIED)

| Defect | Calculator | Was | Now |
|---|---|---|---|
| GH-DEF-072 (Critical) | Wire Gauge | cut-offs at half the real wire areas; never above 6 AWG (200 A / 15 ft / 0.5 V → 6 AWG) | smallest AWG with area ≥ CM, 20 AWG to 4/0 (→ 3/0); ampacity note |
| GH-DEF-073 (High) | Lease vs Buy | bought car's end value a hidden 40 % of price | the residual % entered |
| GH-DEF-074 (Medium) | Stripe Win Margin | distance at a fixed ~60 mph; raw template label | trap speed input; Δt × mph × 5280 ÷ 3600 |
| GH-DEF-041 (Low, open since 2026-10-21) | Christmas Tree | registry 0.1 × 3 = 0.3 s | Pro 0.400 s / Sportsman 1.500 s, shown as results |
| GH-DEF-075 (Medium) | Universal Unit Converter | typing a value reset category/units and cleared the answer; unstyled | selection kept, converts as you type, styled |

### Template changes (display only; engine, outputs and every other fingerprint unchanged)

- Display-only formula lines (`display` on a registry row, `GH_METHOD_FORMULAS` for pages without one), with plain-text lookup lines.
- Symbol clean-up also drops tags built from the calculator's own initials, a whole id word or the start of an id word, but not
  quantity names (CCA, AFR, HP, RPM, ET …).
- Inputs list falls back to the page's own field labels.
- Intro and first FAQ answer generated from the formula's output and input labels.

### Retired: Insurance Premium Estimator (owner decision 2026-12-05)

"We need to remove the insurance estimator: there are way too many factors involved now to be able to quote somewhat accurately."
`insurance_estimator` was a rule of thumb (3.5 % of value × age, horsepower and record factors), not a rating formula. Removed from the
page, the catalogue, the registry, the help content and the test snapshots. Its production seed row (0005) and formula version
(fv1-ef61f8ff) are kept as history, as every seed row is; `catalog/check-catalog.js` lists it as RETIRED and fails if it comes back.
Free 587 → **586**; calculator-kind tools 745 → 744; catalogue 759 → 758; Methodology "579 of 608" → "578 of 607", "531" → "530".
Saved calculations: none expected (the site is not public); any that exist stay in the database but can no longer be opened.

## Stage 3 — Premium expansion pages (done)

All 137 Premium Calculator Expansion pages now show a typeset **Formula** (top of the card, the "?" help panel and the
"Calculation basis" card) with a symbol legend, and their own **What it is for**, **Example** and **Interpretation** text. Display only:
no calculating code, registry expression, unit or fingerprint changed, so no formula_versions migration is needed.

- Formulas: `GH_METHOD_FORMULAS` (display lines + legend), written per calculator from its renderer code and checked against its
  header text. Multi-step models (coast-down CdA, DC fast charge, battery heat balance, motor thermal limit, regen) show their governing
  equations; the page's own notes still carry the full method and limits.
- Content: "What it is for" written per calculator; "Example" built from the page's own default inputs and the results it actually
  shows (captured by rendering each page, so it cannot disagree with the calculator); "Interpretation" written per calculator.
- The intro line now names what each of these tools calculates instead of "is part of the … Lab".
- `dynamic_compression` (337px too wide) has a display override: DCR = (V_c + V_eff) ÷ V_c with V_eff and V_c on their own lines.
- Renderer fix (all pages): a variable times a number keeps its multiplication dot. `N*2` used to typeset as "N2", which reads as N₂
  (it showed on Bolt Torque Spec as "σp0.75", Stripe Win Margin as "vtrap5280" and Hydraulic Reservoir Sizing as "L12"). Textbook juxtaposition with the number first ("2N") is unchanged.

Re-audit of all 744 pages after Stage 3: 0 raw code, 0 too-wide formulas, 0 page errors, 0 pages without written content, 0 unrelated
related-tool lists; 725 pages with a typeset formula. The 19 pages left with a method note are tools with no single formula and are
correct as they are: lookups (`resistor_color`, `drill_decimal`, `sheet_gauge`, `universal_automotive_converter`), rule-based guides
(`nitrous_jet`, `octane_for_cr`, `ct_push_loose`, `trailer_sway`, `brake_controller_gain`, `ac_pressure`), the measured
`head_flow_curve`, and the 8 simulators (step-by-step time simulations, documented in their own method text).

## Stage 4 — known wrong answers (done)

Owner direction 2026-12-05: fix the 17 known-answer cases that were allowed to fail (the known-open ledger). The ledger is now empty and
all 92 Critical/High known-answer cases pass. Owner decisions (2026-12-05): sway bar motion ratio measured, not assumed; Ackermann radius to the rear-axle centreline;
E85 refill with E0, stated on the page; blank boxes block the result.

| Register | Calculator | Was | Now |
|---|---|---|---|
| GH-DEF-049 | Sway Bar Rate Contribution | roll stiffness k_bar × arm² ÷ 2 per radian, labelled per degree; Track Width had no effect (18,378 at defaults) | k_bar × MR² × T² × π/180 per degree, motion ratio measured: independent (link distance from lower-arm pivot ÷ arm length) or solid axle (link spacing ÷ track); 26,519 at the new defaults |
| GH-DEF-052 | Ackermann Geometry | atan(L ÷ (R − L/2)): wheelbase where the track belongs, no track input | atan(L ÷ (R − T/2)), new Front Track Width box, R to the rear-axle centreline (stated on the label); outside angle shown too |
| GH-DEF-056 | E85 Blend | lowering ethanol gave an E85 dilution figure (10.67 gal for 16 gal E60 → E30) | drain V(c − t)/c and refill with E0 (8.00 gal), the E0 refill stated on the page; adding shows the fuel in the tank after |
| GH-DEF-058 | 416 calculators, 1,125 boxes | an empty or non-numeric box silently used the coded default and showed a normal result | every result withheld ("—") with a note naming the box (D4 taken as block) |
| GH-DEF-059 | every calculator | results of 1e12 and more shown as normal (3.1e40 on Sway Bar from a typo) | withheld with a note to check the inputs; on unit-conversion pages shown with the note |
| GH-DEF-076 (new) | Oil Clearance Flow (Premium) | diametral clearance used as the gap, one full-length leak path: 2× the model's value | radial gap, fed at mid-length leaving both sides: π D c³ Δp ÷ (24 μ L) |

058 and 059 are one page guard (`ghResultGuard`, run by `renderCalc` after the page is built), so they cover every renderer however it
prints its numbers. `vd()` records an empty box of the page being re-rendered and still returns the default internally, so no calculator
code meets a NaN it was not written for. Sweep of all 744 calculators at their defaults: 0 false warnings, 0 page errors.

Registry changes (sway bar, Ackermann, E85) have new formula versions in migration **0413, PREPARED, NOT APPLIED**. Oil Clearance Flow is a
Premium expansion tool with no registry row, so it needs no migration.

## Remaining work (per calculator)

### Stage 2 — formulas shown as code (done, see above) (7)
`wire_gauge`, `loan_payment`, `lease_vs_buy`, `insurance_estimator`, `refinance_savings`, `bolt_torque_spec`, `stripe_win_margin`

### Stage 2 — formulas still too wide for the card (done, see above) (16)
`refinance_savings` (2197px), `wire_gauge` (1864px), `lease_vs_buy` (995px), `tire_size_comparison` (889px), `cranking_compression` (690px), `loan_payment` (665px), `wet_bulb` (662px), `bolt_stretch` (433px), `dynamic_compression` (337px), `bolt_torque_spec` (297px), `insurance_estimator` (284px), `piston_position` (144px), `air_density` (97px), `grains_water` (80px), `build_budget` (34px), `hydraulic_reservoir_sizing` (14px)

### Stage 2 — cryptic symbols left (done, see above) (prefix tags or one-off tags, e.g. `tsc_ow`, `tb_cid`, `disp_b`, `et_w`)
About 40 formulas; to be listed from the symbol check when Stage 2 starts. Numbered pairs that are real subscripts (rpm₁/rpm₂, r₁ r₂ r₃,
wt_old/wt_new) stay.

### Stage 3 — Premium expansion pages with no formula and template filler (done, see above) (137)
All 137 Premium Calculator Expansion calculators render with no Formula block, "Inputs: Calculator-specific inputs" and generic
"What it is for / Calculation basis / Interpretation" text, contrary to the 2026-10-17 decision that formulas stay visible on Premium
calculators. Each needs a registry row (display at least) and written content. Categories:
BRAKES, DRIVETRAIN & GEARING, EV / CHARGING & RANGE, EV / HYBRID & ALTERNATIVE ENERGY, EV / THERMAL, GASOLINE / ENGINE AIRFLOW & VALVETRAIN, GASOLINE / FORCED INDUCTION, GASOLINE / IGNITION, HYDRAULICS, TOWING / PHYSICS, UNIVERSAL / AERODYNAMICS, UNIVERSAL / ELECTRICAL, UNIVERSAL / ENGINE MECHANICAL DESIGN, UNIVERSAL / MANUFACTURING, UNIVERSAL / MATERIALS & STRUCTURES, UNIVERSAL / NVH, UNIVERSAL / THERMAL & HVAC, UNIVERSAL / VEHICLE DYNAMICS.

### Stage 3 — method note instead of a formula (done: 8 given formulas in Stage 2, 19 correct as method notes, see above) (27)
`resistor_color`, `ac_pressure`, `density_altitude`, `lsa_calc`, `nitrous_jet`, `octane_for_cr`, `ct_push_loose`, `drill_decimal`, `sheet_gauge`, `gear_shift_rpm_drag`, `trailer_sway`, `brake_controller_gain`, `sim_curve_editor`, `sim_acceleration`, `sim_braking`, `sim_cornering`, `sim_top_speed`, `sim_dragstrip`, `sim_gear_rpm`, `sim_weight_transfer`, `camshaft_duration`, `camshaft_ivc`, `camshaft_exhaust_events`, `camshaft_lsa`, `cam_card`, `head_flow_curve`, `universal_automotive_converter`

### Check by eye (12)
`ct_push_loose`, `christmas_tree`, `sim_curve_editor`, `sim_acceleration`, `sim_braking`, `sim_cornering`, `sim_top_speed`, `sim_dragstrip`, `sim_gear_rpm`, `sim_weight_transfer`, `cam_card`, `universal_automotive_converter`
