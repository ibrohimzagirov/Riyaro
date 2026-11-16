type ScrollStorage = Pick<Storage, 'getItem' | 'setItem'>;
const validPosition = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Scroll is tab-local data, not a History API mutation. Keep the latest value in
 * memory immediately; batch optional session persistence independently of routing. */
export function createNavigationScrollStore(storage: () => ScrollStorage | null) {
  const positions = new Map<string, number>();
  const dirty = new Set<string>();
  const keyFor = (account: string, entry: string) => 'nurtech.scroll.' + JSON.stringify([account, entry]);
  return {
    read(account: string, entry: string, legacyPosition: unknown = 0): number {
      const key = keyFor(account, entry);
      const cached = positions.get(key);
      if (cached !== undefined) return cached;
      try {
        const raw = storage()?.getItem(key);
        const saved: unknown = raw == null ? null : JSON.parse(raw);
        if (validPosition(saved)) { positions.set(key, saved); return saved; }
      } catch { /* Blocked or corrupt storage must not break navigation. */ }
      return validPosition(legacyPosition) ? legacyPosition : 0;
    },
    record(account: string, entry: string, y: number): void {
      if (!entry || !validPosition(y)) return;
      const key = keyFor(account, entry);
      if (positions.get(key) === y) return;
      positions.set(key, y);
      dirty.add(key);
    },
    flush(): void {
      for (const key of dirty) {
        try { storage()?.setItem(key, String(positions.get(key))); } catch { /* Memory restoration still works. */ }
      }
      dirty.clear();
    },
  };
}
