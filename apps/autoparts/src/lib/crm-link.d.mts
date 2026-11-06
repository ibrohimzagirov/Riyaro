export interface CrmStatus {
  schemaVersion: number;
  app: string | null;
  revision: string | null;
  startedAt: string;
  db: boolean;
  users: { total: number | null; active7d: number | null };
  errors24h: number;
  staleJobs: unknown[];
  pendingEvents: number;
}
export interface CrmLink {
  enabled: boolean;
  boot(): Promise<boolean>;
  status(): Promise<CrmStatus>;
}
export function sameToken(given: string, want: string): boolean;
export function createCrmLink(options: {
  app: string;
  revision?: string;
  db: () => Promise<boolean>;
  log: (message: string) => void;
}): CrmLink;
