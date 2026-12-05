# Free calculator additions — 2026-12-03

Branch `feature/hp-eighth-mile-and-bolt-circle-layout`, stacked on `fix/gh-def-051-bolt-pattern` (PR #35).

## Authorization and scope

- **2026-12-03, owner:** build two calculators found missing when the 2025 RaceCalculatorPro prototype (93 calculators) was compared
  with the current catalogue: HP from 1/8 Mile and Bolt Circle Layout. 88 of the prototype's 93 were already present; Driveshaft Length was
  left out because it is a shop rule of thumb (a fixed 0.75 in slip-yoke allowance), not a formula.
- **Excluded:** Premium access, analytics, Supabase, Stripe, every other calculator.

## The two calculators

### HP from 1/8 Mile (`hp_eighth_mile`, PERFORMANCE, Gasoline Lab, Free)

- **Formula:** HP = W ÷ ((ET⅛ × 1.569) ÷ 6.290)³. It chains two formulas already on the site: the 1/8 to 1/4 Mile ET Converter's
  1.569 multiplier and the 1/4 mile ET formula used by HP from 1/4 Mile (Hale). The constant is deliberately **not** the prototype's 3.81,
  which implies an eighth-to-quarter ratio of 1.651 and would disagree with the site's own converter.
- **Outputs:** Estimated Flywheel Horsepower (primary), Equivalent 1/4 Mile ET.
- **Valid when:** weight > 0 and ET > 0.
- **Expected values (independent):** 3,420 lb, 7.97 s → 12.505 s equivalent, **435 HP** (agrees with HP from 1/4 Mile at a 12.505 s ET).
  3,000 lb, 6.5 s → 10.20 s equivalent.
- **No trap-speed mode:** there is no widely accepted eighth-mile trap constant to match the quarter mile's 234.

### Bolt Circle Layout (`bolt_circle_layout`, SHOP & MACHINING, Universal Lab, Free)

- **Formula:** hole k at angle θₖ = θ₀ + (k − 1) · 360°/n; Xₖ = r cos θₖ, Yₖ = r sin θₖ, r = D/2. Hole-to-hole spacing = D sin(π/n).
- **Convention:** origin at the bolt-circle centre, 0° = 3 o'clock, counter-clockwise positive (stated on the page and in the notes).
- **Outputs:** Hole-to-Hole Spacing (primary), Angular Spacing, Bolt Circle Radius, a table of every hole (angle, X, Y) and a diagram.
  The registry row carries spacing, angular spacing and hole 1 X/Y; the per-hole rule is in the "In plain language" notes.
- **Valid when:** D > 0, n a whole number from 2 to 36, start angle finite.
- **Expected values (independent):** 5 holes, 4.5 in, 90° → spacing 2.645 in, 72°, hole 1 at (0, 2.25), hole 2 at (−2.1399, 0.6953).
  6 holes, 5.5 in, 0° → 60°.
- **Companion:** Bolt Pattern (PCD) works backwards from a measured wheel; this works forwards from a known diameter.

## Saved calculations

Both are **save = "excluded"**, like the Premium expansion calculators and the 8 Free tools without a fingerprint. The catalogue rules
(`catalog/check-catalog.js`) allow a later migration to add versions only of calculators already in the 0005 production seed, so a new
calculator cannot get a `formula_versions` row without a separate decision on that rule. No migration in this change.

## Counts that change

Free 585 → **587** (universal 316, gasoline 163); calculator-kind tools 743 → **745**; catalogue 757 → **759** tools; Methodology text
"577 of 606" → "579 of 608", "529" → "531" (both calculators are checked by independent recomputation in the engine self-test).
Updated: `catalog/check-catalog.js` (FREE_BASELINE), the workflow step name, `premium/shell.js` (fallback only; the home page counts the
engine), `premium/tests/browser-smoke.js`, `premium/tests/search-authority.test.js`, `premium/tests/analytics-client.test.js`, and the
current-count lines of three docs. Catalogue and encyclopedia regenerated.

## Page design (2026-12-05 revision, after owner review)

- Both calculators carry a display-only `display` on their registry rows (renderer support added in #35): clean symbols (W, ET₈; D, n,
  k, θ₀) and the general per-hole formula Xₖ, Yₖ instead of hole 1 only. The engine and its outputs are unchanged.
- Bolt Circle Layout: 340 px diagram with X/Y axes inside the circle, numbered holes (hole 1 highlighted), the hole-to-hole spacing
  dimensioned between holes 1 and 2; restyled coordinate table; "Copy coordinates (CSV)" button.
- Related tools pinned: Bolt Circle Layout ↔ Bolt Pattern plus drill, tap, thread and bolt tools; HP from 1/8 Mile → the 1/8-to-1/4
  converter, HP from 1/4 Mile, 1/4 Mile ET & MPH Prediction.

## Verification (local)

Every fast-gate step passes (engine self-test 744/745, the one known ackermann_angle baseline; 4 new self-test rows pass), plus
`formula-fingerprints` (0 failures), `search-authority` 489/489 and `browser-smoke` 19/19. Not run: the 2.5-hour full browser regression.
