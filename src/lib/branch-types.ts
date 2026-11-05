export type BranchStatus='active'|'closing'|'archived';
export type BranchSummary={id:string;organizationId:string;name:string;city:string;address:string;latitude:number|null;longitude:number|null;workPhone:string;hours:string;pickupAvailable:boolean;status:BranchStatus;version:number;isPrimary:boolean};
export type WarehouseSummary={id:string;organizationId:string;name:string;status:'active'|'archived';version:number;branchIds:string[];locations:{id:string;name:string}[]};
export type TeamMember={id:string;userId:string;name:string;activity:'store'|'workshop';role:'owner'|'staff';permissions:string[];enabled:boolean;version:number;branchIds:string[]};
export type InvitationSummary={id:string;organizationId:string;organizationName:string;recipientUserId:string;recipientName:string;activity:'store'|'workshop';permissions:string[];branchIds:string[];branchNames:string[];status:'pending'|'accepted'|'revoked'|'expired';expiresAt:string;createdAt:string};
export type BranchState={selectedBranchId:string|null;branches:BranchSummary[];branchPermissions:string[];branchAccessLost?:true};

export const branchPermissions=['branches.read','branches.manage','stock.read','cost.read','price.edit','transfer.confirm','transfer.ship','transfer.receive','payment.record','stock.adjust'];
export const assignablePermissions=[...branchPermissions,'seller.orders','seller.inventory','seller.messages','seller.connector','workshop.crm'];
