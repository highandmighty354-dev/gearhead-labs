# Merge and release checklist

All of this happens in a web browser. No terminal, no typed SQL.

## 1. Before merging
- The PR description says what it changes and lists the checks it passed: fast gate, plus the full regression for any calculation change.
- A PR that changes a calculation also has a `supabase/migrations/04xx_formula_versions_….sql` file. Note its number for step 4.

## 2. Merging one PR
1. Open the PR. Use the small arrow on the green button to choose **Create a merge commit**. Never Squash or Rebase: they break any PR stacked on top.
2. Click **Confirm merge**.
3. The **Delete branch** button can be ignored. Leaving the branch is harmless.

## 3. Merging a stack (PRs built on top of each other)
- Merge them in the order the descriptions give, lowest number first.
- After each merge, the next PR still points at the branch that was just merged. Change it to `main`: click **Edit** next to the title, then the base drop-down, then `main`. Or ask Claude to do it.
- Before you merge, the next PR should show "merges into `main`" with no conflicts.

## 4. After the last merge
1. **Site:** GitHub → **Actions** → the top **pages build and deployment** run is green, usually within a minute or two. The live site now has the change; refresh the browser if it still shows the old version.
2. **Database:** if any merged PR added a `04xx_formula_versions` migration, ask Claude to apply it. Until it's applied, saving a result on that PR's calculators fails; everything else works. Migrations go in number order. They only add rows, nothing is changed or deleted, and they are safe to run twice.
3. **Spot-check on your phone:** one or two of the changed calculators, plus one Premium page.

## Notes
- Production database: **Gearhead Labs Premium**. Staging is **gearhead-labs-staging**.
- Applied so far: up to **0413** (2026-12-06).
- The "Provision Supabase" workflow is pinned to an older package that expects only 0409 to be pending. If it's run as it stands, it stops at its own safety check and changes nothing. It needs re-pinning before it's used again.
