export type WorkshopKind =
  "customer" | "vehicle" | "visit" | "service" | "need" | "file";
export type WorkshopRecord = {
  id: string;
  kind: WorkshopKind;
  branchId: string;
  data: Record<string, any>;
  version: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};
export type WorkshopEvent = {
  id: string;
  recordId: string;
  actorName: string;
  action: string;
  reason: string | null;
  previous: Record<string, any> | null;
  current: Record<string, any>;
  createdAt: string;
};
export type WorkshopState = {
  records: WorkshopRecord[];
  next: string | null;
  permissions: string[];
  members: { id: string; name: string }[];
};
