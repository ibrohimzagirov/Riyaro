import {randomUUID} from 'node:crypto';
/** Do not pass exception objects, URLs, headers, SQL or user data to this logger. */
export function unexpectedErrorResponse(method:string,write:(line:string)=>void=console.error){
 const requestId=randomUUID();
 write(JSON.stringify({event:'api.unexpected',requestId,method:['GET','POST','PATCH','DELETE'].includes(method)?method:'OTHER'}));
 return Response.json({error:{code:'INTERNAL_ERROR',requestId}},{status:500,headers:{'X-Request-Id':requestId,'Cache-Control':'no-store'}});
}
