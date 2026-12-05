-- PREMIUM-FOUNDATION 1.1.0 · 0412 formula_versions rows for the registry formulas corrected in calculator-page Stage 2 (Free)
--
-- Owner direction (2026-12-05): make every Free calculator page right ("Stage two, we get free perfect"; "Just fix it").
-- PREPARED, NOT APPLIED. Applying it to production is a separate authorization; the provisioning workflow cannot apply it until it is
-- re-pinned under that authorization (same position as 0409, 0410 and 0411).
--
--   calculator          new fingerprint  registry            corrected by   original row (kept)
--   wire_gauge          fv1-1e515343     GH_LEGACY_FORMULAS  GH-DEF-072     fv1-fd58ce46
--   lease_vs_buy        fv1-db442be8     GH_LEGACY_FORMULAS  GH-DEF-073     fv1-8034efb4
--   stripe_win_margin   fv1-261ef320     GH_LEGACY_FORMULAS  GH-DEF-074     fv1-57ece34b
--
--   wire_gauge: smallest standard AWG (20 to 4/0) whose area is at least CM = 2 x 12.9 x I x L / Vdrop; was cut-offs at about half the
--     real areas and never above 6 AWG.
--   lease_vs_buy: Buy Net Cost subtracts the entered residual value; was a hidden fixed 40 % of price.
--   stripe_win_margin: adds the trailing car's trap speed as an input; distance = dt x mph x 5280/3600; was a fixed ~60 mph.
--
-- Additive only: 3 inserts, no update, no delete. Formula versions are history, so original rows and every calculation_records row that
-- references them stay as they are. No rollback file by design. Idempotent (ON CONFLICT DO NOTHING). Single transaction; any other state
-- aborts the whole transaction.
BEGIN;

INSERT INTO public.formula_versions (calculator_id, formula_version, engine_version, formula_registry, first_release) VALUES
  ('wire_gauge',        'fv1-1e515343', '1.1.0', 'GH_LEGACY_FORMULAS', 'F1.12.4'),
  ('lease_vs_buy',      'fv1-db442be8', '1.1.0', 'GH_LEGACY_FORMULAS', 'F1.12.4'),
  ('stripe_win_margin', 'fv1-261ef320', '1.1.0', 'GH_LEGACY_FORMULAS', 'F1.12.4')
ON CONFLICT (calculator_id, formula_version) DO NOTHING;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.formula_versions
   WHERE (calculator_id, formula_version) IN (('wire_gauge','fv1-1e515343'),('lease_vs_buy','fv1-db442be8'),('stripe_win_margin','fv1-261ef320'))
     AND formula_registry = 'GH_LEGACY_FORMULAS' AND engine_version = '1.1.0' AND first_release = 'F1.12.4';
  IF n <> 3 THEN
    RAISE EXCEPTION 'PF_0412_POSTCONDITION: expected the 3 corrected formula versions with their registry, found %', n;
  END IF;
  SELECT count(*) INTO n FROM public.formula_versions
   WHERE (calculator_id, formula_version) IN (('wire_gauge','fv1-fd58ce46'),('lease_vs_buy','fv1-8034efb4'),('stripe_win_margin','fv1-57ece34b'));
  IF n <> 3 THEN
    RAISE EXCEPTION 'PF_0412_POSTCONDITION: the 3 original formula versions must remain, found %', n;
  END IF;
END $$;

COMMIT;
