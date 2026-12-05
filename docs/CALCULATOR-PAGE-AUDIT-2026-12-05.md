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

## Remaining work (per calculator)

### Stage 2 — formulas shown as code (7)
`wire_gauge`, `loan_payment`, `lease_vs_buy`, `insurance_estimator`, `refinance_savings`, `bolt_torque_spec`, `stripe_win_margin`

### Stage 2 — formulas still too wide for the card (16)
`refinance_savings` (2197px), `wire_gauge` (1864px), `lease_vs_buy` (995px), `tire_size_comparison` (889px), `cranking_compression` (690px), `loan_payment` (665px), `wet_bulb` (662px), `bolt_stretch` (433px), `dynamic_compression` (337px), `bolt_torque_spec` (297px), `insurance_estimator` (284px), `piston_position` (144px), `air_density` (97px), `grains_water` (80px), `build_budget` (34px), `hydraulic_reservoir_sizing` (14px)

### Stage 2 — cryptic symbols left (prefix tags or one-off tags, e.g. `tsc_ow`, `tb_cid`, `disp_b`, `et_w`)
About 40 formulas; to be listed from the symbol check when Stage 2 starts. Numbered pairs that are real subscripts (rpm₁/rpm₂, r₁ r₂ r₃,
wt_old/wt_new) stay.

### Stage 3 — Premium expansion pages with no formula and template filler (137)
All 137 Premium Calculator Expansion calculators render with no Formula block, "Inputs: Calculator-specific inputs" and generic
"What it is for / Calculation basis / Interpretation" text, contrary to the 2026-10-17 decision that formulas stay visible on Premium
calculators. Each needs a registry row (display at least) and written content. Categories:
BRAKES, DRIVETRAIN & GEARING, EV / CHARGING & RANGE, EV / HYBRID & ALTERNATIVE ENERGY, EV / THERMAL, GASOLINE / ENGINE AIRFLOW & VALVETRAIN, GASOLINE / FORCED INDUCTION, GASOLINE / IGNITION, HYDRAULICS, TOWING / PHYSICS, UNIVERSAL / AERODYNAMICS, UNIVERSAL / ELECTRICAL, UNIVERSAL / ENGINE MECHANICAL DESIGN, UNIVERSAL / MANUFACTURING, UNIVERSAL / MATERIALS & STRUCTURES, UNIVERSAL / NVH, UNIVERSAL / THERMAL & HVAC, UNIVERSAL / VEHICLE DYNAMICS.

### Stage 3 — method note instead of a formula (27)
`resistor_color`, `ac_pressure`, `density_altitude`, `lsa_calc`, `nitrous_jet`, `octane_for_cr`, `ct_push_loose`, `drill_decimal`, `sheet_gauge`, `gear_shift_rpm_drag`, `trailer_sway`, `brake_controller_gain`, `sim_curve_editor`, `sim_acceleration`, `sim_braking`, `sim_cornering`, `sim_top_speed`, `sim_dragstrip`, `sim_gear_rpm`, `sim_weight_transfer`, `camshaft_duration`, `camshaft_ivc`, `camshaft_exhaust_events`, `camshaft_lsa`, `cam_card`, `head_flow_curve`, `universal_automotive_converter`

### Check by eye (12)
`ct_push_loose`, `christmas_tree`, `sim_curve_editor`, `sim_acceleration`, `sim_braking`, `sim_cornering`, `sim_top_speed`, `sim_dragstrip`, `sim_gear_rpm`, `sim_weight_transfer`, `cam_card`, `universal_automotive_converter`
