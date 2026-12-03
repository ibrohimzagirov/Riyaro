export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    if (process.env.NEXT_PHASE === 'phase-production-build' || !/^ntl_[0-9a-f]{64}$/.test(process.env.CRM_LINK_TOKEN ?? '')) return;
    const globals = globalThis as typeof globalThis & { __autopartsCrmBooted?: boolean };
    if (globals.__autopartsCrmBooted) return;
    globals.__autopartsCrmBooted = true;
    try {
      const { crm } = await import('./lib/crm-runtime');
      // CRM retries on its own; unavailable CRM must never hold up app startup.
      void crm.boot().catch(() => console.warn('[crm-link] Startup notification unavailable'));
    } catch {
      console.warn('[crm-link] Startup integration unavailable');
    }
  }
}
