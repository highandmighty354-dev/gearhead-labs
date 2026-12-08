/* Gearhead Labs Premium — PRODUCTION adapter for the approved Foundation/Premium schema.

   One client: this adapter never builds or loads a Supabase client. It uses window.GH_SUPABASE, the single
   client owned by the bootstrap layer (supabase-boot.js), and holds no keys or credentials of any kind.

   Every request is explicit:
     - reads name their columns (models TABLES[*].select), never a wildcard;
     - writes go through models.prepareInsert / prepareUpdate (column whitelists, no passthrough);
     - only the approved client RPCs (models RPC) are called;
     - tables without an approved browser write path (value_records, calculation_records, billing and
       entitlement tables) expose no write methods at all, and saved calculations cannot be created.
   The database stays the authority (RLS, grants, triggers); this layer only shapes requests and errors.

   Not loaded by index.html yet: wired in at the separately approved integration step. */
(function(){
  'use strict';
  const GHP = window.GHP = window.GHP || {};
  const M = GHP.models;
  const LIST_LIMIT = 500;

  function domReady() {
    if (typeof document === 'undefined' || document.readyState !== 'loading') return Promise.resolve();
    return new Promise(resolve => document.addEventListener('DOMContentLoaded', () => resolve(), { once: true }));
  }
  const unavailable = reason => new M.GHPError('not_provisioned', M.MESSAGES.not_provisioned, { noBackend: true, code: reason });

  function build(client) {
    const unavailableListeners = new Set();
    let status = 'ready';
    function markUnavailable(err) {
      if (status === 'not_provisioned') return;
      status = 'not_provisioned';
      unavailableListeners.forEach(cb => { try { cb(err); } catch (e) { console.error('Gearhead Labs adapter listener', e); } });
    }
    /* Run one request; map any failure (returned or thrown) to a GHPError. */
    async function run(request) {
      let res;
      try { res = await request; } catch (e) { const m = M.mapError(e); if (m.noBackend) markUnavailable(m); throw m; }
      if (res && res.error) { const m = M.mapError(res.error, { status: res.status }); if (m.noBackend) markUnavailable(m); throw m; }
      return res ? res.data : null;
    }
    const requireUuid = (v, what) => { if (!M.isUuid(v)) throw new M.ValidationError({ [what]: 'Not a valid reference.' }, 'invalid'); return v.toLowerCase(); };

    /* ---------------------------------------------------------------- tables */
    function tableApi(name) {
      const c = M.TABLES[name], cols = c.select.join(',');
      const t = { name, columns: c.select };
      t.list = async (filters) => {
        let q = client.from(name).select(cols);
        for (const [k, v] of M.prepareFilters(name, filters)) q = q.eq(k, v);
        if (c.order) q = q.order(c.order, { ascending: false });
        return (await run(q.limit(LIST_LIMIT))) || [];
      };
      t.get = async (key) => {
        const k = name === 'engineering_analyzers' ? (M.ANALYZER_IDS.has(key) ? key : null)
          : name === 'plans' || name === 'plan_prices' || name === 'subscriptions' ? (typeof key === 'string' && /^[A-Za-z0-9_]+$/.test(key) ? key : null)
          : (M.isUuid(key) ? key.toLowerCase() : null);
        if (k == null) throw new M.ValidationError({ [c.key]: 'Not a valid reference.' }, 'invalid');
        return run(client.from(name).select(cols).eq(c.key, k).maybeSingle());
      };
      if (c.insert.length) {
        t.insert = async (values) => {
          const row = M.prepareInsert(name, values);
          return run(client.from(name).insert(row).select(cols).single());
        };
      }
      if (c.update.length) {
        /* An update that matches no row is not an error in PostgREST (RLS hides the row, or it is gone).
           It is reported as not-found so the UI never treats a silent no-op as success. */
        t.update = async (key, patch) => {
          const k = requireUuid(key, c.key), row = M.prepareUpdate(name, patch);
          const data = await run(client.from(name).update(row).eq(c.key, k).select(cols));
          if (!Array.isArray(data) || data.length !== 1) throw M.notFound();
          return data[0];
        };
      }
      if (c.softDelete) {
        t.softDelete = async (key) => { await run(client.rpc(c.softDelete, { p_id: requireUuid(key, c.key) })); return true; };
      }
      return Object.freeze(t);
    }
    const tables = {};
    Object.keys(M.TABLES).forEach(n => { tables[n] = tableApi(n); });
    Object.freeze(tables);

    /* ---------------------------------------------------------------- auth (Supabase Auth, magic link) */
    const toUser = u => u ? Object.freeze({ id: u.id, email: u.email || null }) : null;
    /* Session diagnostics (2026-12-06): the last 25 auth events on this device - event name, time, whether a session was present, host.
       No tokens, no email. Read by the "sign in again" card so a dropped session on a phone can be traced. */
    const LOG_KEY = 'ghp_auth_log';
    const authLog = (ev, extra) => {
      try {
        const a = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
        a.push(Object.assign({ t: new Date().toISOString(), ev, host: location.host }, extra || {}));
        localStorage.setItem(LOG_KEY, JSON.stringify(a.slice(-25)));
      } catch (e) { /* storage blocked: nothing to record */ }
    };
    try { client.auth.onAuthStateChange((event, session) => authLog(event, { session: !!session })); } catch (e) { /* older client */ }
    const auth = Object.freeze({
      async getUser() {
        const { data, error } = await client.auth.getSession();
        if (error) throw M.mapError(error);
        return toUser(data && data.session && data.session.user);
      },
      async signIn({ email } = {}) {
        email = String(email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new M.ValidationError({ email: 'Enter a valid email address.' }, 'invalid');
        const redirect = (typeof location !== 'undefined') ? location.origin + location.pathname : undefined;
        const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (error) throw M.mapError(error, { status: error.status });
        return { pendingVerification: true };
      },
      /* Google sign-in (2026-12-06): leaves the page for Google, then Supabase returns here with the session in the URL,
         which the boot client (detectSessionInUrl) stores. No email, so no email rate limit and no browser switching. */
      async signInWithGoogle() {
        const redirectTo = (typeof location !== 'undefined') ? location.origin + location.pathname + '?view=profile' : undefined;
        authLog('google_start');
        const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
        if (error) throw M.mapError(error, { status: error.status });
        return { redirecting: true };
      },
      async signOut() {
        const { error } = await client.auth.signOut();
        if (error) throw M.mapError(error, { status: error.status });
        return true;
      },
      onChange(cb) {
        const { data } = client.auth.onAuthStateChange((event, session) => cb(toUser(session && session.user), event));
        return () => data.subscription.unsubscribe();
      },
      /* A request went out without the user's sign-in while the page still showed them signed in. Re-read the stored session;
         if it is there, refresh it so the next request carries a valid token. Returns the user, or null if the session is gone. */
      async recover() {
        try {
          const { data } = await client.auth.getSession();
          const s = data && data.session;
          authLog('recover', { stored: !!s });
          if (!s) return null;
          const r = await client.auth.refreshSession();
          const ok = r && r.data && r.data.session;
          authLog('recover-refresh', { ok: !!ok });
          return ok ? toUser(r.data.session.user) : null;
        } catch (e) { authLog('recover-error', { msg: String(e && e.message || e).slice(0, 80) }); return null; }
      },
      log: authLog,
      readLog() { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) { return []; } }
    });

    /* ---------------------------------------------------------------- entitlement (display only; the database enforces) */
    const entitlement = Object.freeze({
      async mine() {
        const user = await auth.getUser();
        if (!user) return M.ANONYMOUS_ENTITLEMENT;
        return M.entitlementFromRpc(await run(client.rpc(M.RPC.myEntitlement)));
      },
      async subscriptions() { return (await tables.subscriptions.list()).map(M.subscriptionView); }
    });

    /* ---------------------------------------------------------------- garage: one active garage per owner (frozen rule) */
    const garage = Object.freeze({
      async ensure(name) {
        const existing = await tables.garages.list();
        if (existing.length) return existing[0];
        try { return await tables.garages.insert({ name: name == null ? 'My Garage' : name }); }
        catch (e) {
          if (e.kind !== 'conflict') throw e;            // a concurrent first request created it
          const again = await tables.garages.list();
          if (again.length) return again[0];
          throw e;
        }
      }
    });

    /* ---------------------------------------------------------------- machines */
    const machines = Object.freeze({
      /* Primary: ONE write. The database moves the flag (0404 trigger), clearing it on every other machine of the
         owner, including deleted ones the client cannot see. No client-side clearing. */
      async setPrimary(machineId) {
        const id = requireUuid(machineId, 'machine_id');
        try { return await tables.machine_details.update(id, { is_primary: true }); }
        catch (e) {
          if (e.kind !== 'not_found') throw e;           // no details row yet: create it as primary
          return tables.machine_details.insert({ machine_id: id, is_primary: true });
        }
      }
    });

    /* ---------------------------------------------------------------- test setups (unlimited for every plan) */
    const testSetups = Object.freeze({
      async repinBaseline(id) { await run(client.rpc(M.RPC.repinTestSetupBaseline, { p_id: requireUuid(id, 'id') })); return true; }
    });

    /* ---------------------------------------------------------------- engineering analyses */
    const analyses = Object.freeze({
      /* Pins the analyzer version from the catalog when the caller does not supply it (0406 requires equality). */
      async create(values) {
        const v = Object.assign({}, values);
        if (v.analyzer_version == null) {
          const a = await tables.engineering_analyzers.get(v.analyzer_id);
          if (!a) throw new M.ValidationError({ analyzer_id: 'Unknown engineering analyzer.' }, 'invalid');
          v.analyzer_version = a.analyzer_version;
        }
        return tables.engineering_analyses.insert(v);
      }
    });

    /* Is the approved schema present? Signed-out callers get a permission error from a provisioned database, and a
       missing-relation error from an empty one. */
    async function probe() {
      const res = await Promise.resolve(client.from('plans').select('plan_key').limit(1)).catch(e => ({ error: e }));
      if (res && res.error) {
        const m = M.mapError(res.error, { status: res.status });
        if (m.noBackend || m.kind === 'network') { if (m.noBackend) markUnavailable(m); throw m; }
      }
      return true;
    }

    /* ---------------------------------------------------------------- billing (Stripe, through the Edge Functions)
       The functions decide everything that matters (price, trial, redirect URLs, account); the browser only asks and is
       redirected. No Stripe key or price id exists in the frontend. */
    async function invokeBilling(name, body) {
      const { data, error } = await client.functions.invoke(name, { body: body || {} });
      if (error) {
        let message = 'Billing is unavailable right now. Nothing was charged.';
        try { const j = await error.context.json(); if (j && typeof j.message === 'string') message = j.message; } catch (e) { /* keep the generic message */ }
        throw new M.GHPError('billing', message);
      }
      if (!data || typeof data.url !== 'string' || !/^https:\/\/(checkout|billing)\.stripe\.com\//.test(data.url)) throw new M.GHPError('billing', 'Billing returned an unexpected answer. Nothing was charged.');
      return data;
    }
    const billing = Object.freeze({
      checkout: (interval) => invokeBilling('billing-checkout', { interval }),
      portal: () => invokeBilling('billing-portal', {})
    });

    return Object.freeze({
      kind: 'foundation', isDevelopment: false,
      capabilities: Object.freeze({ magicLink: true, google: true, softDelete: true, savedCalculationCreate: false }),
      get status() { return status; },
      onUnavailable(cb) { unavailableListeners.add(cb); return () => unavailableListeners.delete(cb); },
      probe, auth, entitlement, tables, garage, machines, testSetups, analyses, billing
    });
  }

  /* Resolves once the bootstrap client exists and the schema is reachable; rejects with a GHPError whose noBackend
     flag tells the caller to fall back to no-backend mode. */
  async function create() {
    await domReady();
    const client = window.GH_SUPABASE;
    if (!client || typeof client.from !== 'function' || typeof client.rpc !== 'function' || !client.auth) throw unavailable('no_client');
    const adapter = build(client);
    await adapter.probe();
    return adapter;
  }

  GHP.adapters = GHP.adapters || {};
  GHP.adapters.foundation = Object.freeze({ create });
})();
