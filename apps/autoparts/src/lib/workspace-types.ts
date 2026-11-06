import type {BranchState} from './branch-types';
export type Participant = 'vehicle_owner' | 'store' | 'workshop';
export type Activity = 'store' | 'workshop';
export type WorkspaceKind = 'personal' | 'store' | 'workshop' | 'operator';
export type OrganizationStatus = 'draft' | 'in_review' | 'active' | 'changes_requested' | 'suspended';
export type Workspace = {
  key: string; kind: WorkspaceKind; organizationId: string | null; membershipId: string | null;
  name: string; status: OrganizationStatus | null; permissions: string[]; accessLost?: true;
} & Partial<BranchState>;
export type AccountProfile = { id: string; name: string; initialPath: Participant | null; loginContact: string | null; contactVerified: false };
export type WorkspaceState = { account: AccountProfile; active: Workspace; workspaces: Workspace[] };
export type OrganizationEvent = { id: string; action: string; fromStatus: OrganizationStatus | null; toStatus: OrganizationStatus; reason: string | null; actorName: string; createdAt: string };
export type OrganizationProfile = {
  id: string; name: string; city: string; workPhone: string; description: string;
  activities: Activity[]; status: OrganizationStatus; version: number; contactPublished: false;
  history: OrganizationEvent[]; accountingMode:'nurtech'|'external'|null;
};
