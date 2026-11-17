import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
type Call=(method:string,path:string,body?:any)=>Promise<{status:number;data:any}>;
export async function vinFixture(call:Call){
 const listed=await call('GET','vehicles');assert.equal(listed.status,200,JSON.stringify(listed.data));
 let car=listed.data.vehicles.find((v:any)=>v.vin==='ZZZ00000000000001');
 if(!car){const r=await call('POST','vehicles',{vin:'ZZZ00000000000001',nickname:'QA sedan'});assert.equal(r.status,200,JSON.stringify(r.data));car=r.data.vehicle;}
 return {vehicleId:car.id,vehicleVersion:car.version};
}
export async function confirmFixture(buyer:Call,seller:Call,offerId:string){
 const vehicle=await vinFixture(buyer);
 const r=await buyer('POST','fitment/requests',{...vehicle,organizationId:'demo-riyadh',offerId,idempotencyKey:randomUUID()});assert.equal(r.status,200,JSON.stringify(r.data));
 const reply=await seller('POST',`fitment/requests/${r.data.request.id}/reply`,{expectedVersion:1,decision:'confirmed',offerId,message:'Exact synthetic test fixture checked'});assert.equal(reply.status,200,JSON.stringify(reply.data));
 return vehicle;
}
