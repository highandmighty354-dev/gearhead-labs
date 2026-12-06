-- PREMIUM-FOUNDATION 1.1.0 · 0413 formula_versions rows for the registry formulas corrected in calculator-page Stage 4 (known wrong answers)
--
-- Owner direction (2026-12-05): fix the known wrong answers ("Let's do number 1").
-- PREPARED, NOT APPLIED. Applying it to production is a separate authorization; the provisioning workflow cannot apply it until it is
-- re-pinned under that authorization (same position as 0409, 0410, 0411 and 0412).
--
--   calculator        new fingerprint  registry            corrected by   original row (kept)
--   ct_sway_bar       fv1-1fe0b76a     GH_LEGACY_FORMULAS  GH-DEF-049     fv1-0ea4983f
--   ackermann_angle   fv1-408c3d9b     GH_E1_FORMULAS      GH-DEF-052     fv1-9cf285fb
--   e85_blend         fv1-97577f0f     GH_LEGACY_FORMULAS  GH-DEF-056     fv1-746ea6d9
--
--   ct_sway_bar: roll stiffness = bar rate x MR^2 x track width^2 x pi/180 per degree, with the motion ratio MEASURED (owner direction
--     2026-12-05): independent, link mount distance from the lower-arm pivot / lower-arm length; solid axle, end-link spacing / track
--     width. New inputs Suspension Type, the two arm measurements and End-Link Spacing; new output Motion Ratio. Was bar rate x arm^2 / 2
--     per radian labelled per degree, with track width cancelling out.
--   ackermann_angle: inside angle = atan(wheelbase / (turn radius - track width / 2)), turn radius to the rear-axle centreline, new
--     Front Track Width input; was atan(wheelbase / (turn radius - wheelbase / 2)).
--   e85_blend: lowering ethanol = drain V (current - target) / current and refill with E0; was the magnitude of an E85 dilution solve.
--     New output: fuel in the tank after adding E85.
--
-- Additive only: 3 inserts, no update, no delete. Formula versions are history, so original rows and every calculation_records row that
-- references them stay as they are. No rollback file by design. Idempotent (ON CONFLICT DO NOTHING). Single transaction; any other state
-- aborts the whole transaction.
BEGIN;

INSERT INTO public.formula_versions (calculator_id, formula_version, engine_version, formula_registry, first_release) VALUES
  ('ct_sway_bar',     'fv1-1fe0b76a', '1.1.0', 'GH_LEGACY_FORMULAS', 'F1.12.4'),
  ('ackermann_angle', 'fv1-408c3d9b', '1.1.0', 'GH_E1_FORMULAS',     'F1.12.4'),
  ('e85_blend',       'fv1-97577f0f', '1.1.0', 'GH_LEGACY_FORMULAS', 'F1.12.4')
ON CONFLICT (calculator_id, formula_version) DO NOTHING;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.formula_versions
   WHERE ((calculator_id, formula_version, formula_registry) IN (('ct_sway_bar','fv1-1fe0b76a','GH_LEGACY_FORMULAS'),('ackermann_angle','fv1-408c3d9b','GH_E1_FORMULAS'),('e85_blend','fv1-97577f0f','GH_LEGACY_FORMULAS')))
     AND engine_version = '1.1.0' AND first_release = 'F1.12.4';
  IF n <> 3 THEN
    RAISE EXCEPTION 'PF_0413_POSTCONDITION: expected the 3 corrected formula versions with their registry, found %', n;
  END IF;
  SELECT count(*) INTO n FROM public.formula_versions
   WHERE (calculator_id, formula_version) IN (('ct_sway_bar','fv1-0ea4983f'),('ackermann_angle','fv1-9cf285fb'),('e85_blend','fv1-746ea6d9'));
  IF n <> 3 THEN
    RAISE EXCEPTION 'PF_0413_POSTCONDITION: the 3 original formula versions must remain, found %', n;
  END IF;
END $$;

COMMIT;
