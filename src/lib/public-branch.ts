export type PublicBranch={id:string;name:string;city:string;address:string|null;pickupAvailable:boolean;hours:string;workPhone:string};
/** SQL expression for a concrete offer branch. Internal warehouses are intentionally absent. */
export const publicBranchSql=`jsonb_build_object('id',b.id,'name',b.name,'city',b.city,'address',CASE WHEN b.pickup_available THEN NULLIF(b.address,'') ELSE NULL END,'pickupAvailable',b.pickup_available,'hours',b.hours,'workPhone',b.work_phone)`;
export function samePublicBranch(a:PublicBranch|null|undefined,b:PublicBranch|null|undefined){if(!a||!b)return !a&&!b;return a.id===b.id&&a.name===b.name&&a.city===b.city&&a.address===b.address&&a.pickupAvailable===b.pickupAvailable&&a.hours===b.hours&&a.workPhone===b.workPhone;}
