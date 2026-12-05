-- PREMIUM-FOUNDATION 1.1.0 · 0411 formula_versions row for the registry formula corrected by GH-DEF-051 (Bolt Pattern (PCD))
--
-- Owner authorization (2026-12-03): repair GH-DEF-051 and prepare (not apply) the formula_versions row the corrected registry formula needs.
-- PREPARED, NOT APPLIED. Applying it to production is a separate authorization, and the provisioning workflow cannot apply it until it is
-- re-pinned under that authorization (same position as 0409 and 0410).
--
--   calculator     new fingerprint  registry            corrected by   original row (kept)
--   bolt_pattern   fv1-b346752d     GH_LEGACY_FORMULAS  GH-DEF-051     fv1-c7d41fe1
--
--   bolt_pattern: even lug count -> PCD = the measurement (across two opposite studs); odd lug count -> PCD = m / sin(pi / N) (two adjacent
--     studs), the measuring rule the page already states. The registry row was m / sin(pi/5) for every lug count; the renderer divided 4-lug
--     by sin 45 deg, 8-lug by sin 22.5 deg and every other count by 2 sin(pi/N). Valid only for a whole lug count >= 3 and a measurement > 0.
--
-- Additive only: 1 insert, no update, no delete. Formula versions are history (df_never_changed / df_no_truncate), so the original row and
-- every calculation_records row that references it stay exactly as they are. No rollback file by design: a formula_versions row cannot be
-- deleted; reverting the engine leaves the new row unreferenced, which is harmless.
-- Idempotent (ON CONFLICT DO NOTHING). Single transaction. The new row is checked against its own registry; any other state aborts the
-- whole transaction and writes nothing.
BEGIN;

INSERT INTO public.formula_versions (calculator_id, formula_version, engine_version, formula_registry, first_release) VALUES
  ('bolt_pattern', 'fv1-b346752d', '1.1.0', 'GH_LEGACY_FORMULAS', 'F1.12.4')
ON CONFLICT (calculator_id, formula_version) DO NOTHING;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.formula_versions
   WHERE calculator_id = 'bolt_pattern' AND formula_version = 'fv1-b346752d' AND formula_registry = 'GH_LEGACY_FORMULAS'
     AND engine_version = '1.1.0' AND first_release = 'F1.12.4';
  IF n <> 1 THEN
    RAISE EXCEPTION 'PF_0411_POSTCONDITION: expected the corrected bolt_pattern formula version with its own registry, found %', n;
  END IF;
  SELECT count(*) INTO n FROM public.formula_versions WHERE calculator_id = 'bolt_pattern' AND formula_version = 'fv1-c7d41fe1';
  IF n <> 1 THEN
    RAISE EXCEPTION 'PF_0411_POSTCONDITION: the original bolt_pattern formula version must remain, found %', n;
  END IF;
END $$;

COMMIT;
