import type {PoolClient} from 'pg';
import type {DemoUser} from './server';
import {branchAccess} from './branches';
import {WorkspaceError} from './workspaces';
export async function documentBranchIds(db:PoolClient,user:DemoUser,permission:string){return (await branchAccess(db,user,{permission,allowNetwork:true})).branchIds;}
export async function requireDocumentBranch(db:PoolClient,user:DemoUser,branchId:string|null,permission:string,write=false){
 const access=await branchAccess(db,user,{permission,allowNetwork:!write});
 if(!branchId||!access.branchIds.includes(branchId))throw new WorkspaceError('BRANCH_NOT_FOUND',404);
 return access;
}
