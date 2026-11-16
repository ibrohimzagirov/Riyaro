export type BranchStatus='active'|'closing'|'archived';
export type BranchSummary={id:string;organizationId:string;name:string;city:string;address:string;latitude:number|null;longitude:number|null;district:string;entranceNote:string;locationConfirmed:boolean;locationConfirmedAt:string|null;locationUpdatedAt:string|null;locationUpdatedBy:string|null;workPhone:string;hours:string;pickupAvailable:boolean;status:BranchStatus;version:number;isPrimary:boolean};
export type WarehouseSummary={id:string;organizationId:string;name:string;status:'active'|'archived';version:number;branchIds:string[];locations:{id:string;name:string}[]};
export type TeamMember={id:string;userId:string;name:string;activity:'store'|'workshop';role:'owner'|'staff';permissions:string[];enabled:boolean;version:number;branchIds:string[]};
export type InvitationSummary={id:string;organizationId:string;organizationName:string;recipientUserId:string;recipientName:string;activity:'store'|'workshop';permissions:string[];branchIds:string[];branchNames:string[];status:'pending'|'accepted'|'revoked'|'expired';expiresAt:string;createdAt:string};
export type BranchState={selectedBranchId:string|null;branches:BranchSummary[];branchPermissions:string[];branchAccessLost?:true};

export const branchPermissions=['branches.read','branches.manage','stock.read','cost.read','price.edit','transfer.confirm','transfer.ship','transfer.receive','payment.record','stock.adjust'];
export const assignablePermissions=[...branchPermissions,'seller.orders','seller.inventory','seller.messages','seller.connector','workshop.crm','workshop.work','workshop.purchase','workshop.partnership','workshop.finance','partnership.manage','partnership.finance'];

export type FirstBranchInput={name:string;address:string;pickupAvailable:boolean;workPhone?:string;hours?:string;district?:string;entranceNote?:string;latitude?:number|null;longitude?:number|null;locationConfirmed?:boolean};

export function groupTeamMembers(members:TeamMember[]){
 const people=new Map<string,{userId:string;name:string;memberships:TeamMember[]}>();
 for(const member of members){let person=people.get(member.userId);if(!person){person={userId:member.userId,name:member.name,memberships:[]};people.set(member.userId,person);}person.memberships.push(member);}
 return [...people.values()];
}
