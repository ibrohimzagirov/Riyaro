import type {PoolClient} from 'pg';
import type {DemoUser} from './server';
import {pool} from './db';
import {documentBranchIds} from './document-branch';
import {selectionUnreadSql} from './selection-unread';
import {TradingError} from './trading';

type Deps={currentUser:(r:Request,db:PoolClient,lock:boolean)=>Promise<DemoUser|null>};
export async function navigationNotifications(request:Request,deps:Deps){
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const user=await deps.currentUser(request,db,true);
  if(!user)throw new TradingError('AUTH_REQUIRED',401);
  const kind=user.workspace.kind,permissions=user.workspace.permissions;
  if(!['personal','store','workshop'].includes(kind))throw new TradingError('FORBIDDEN',403);
  const seller=kind==='store',workshop=kind==='workshop',side=seller?'seller':'buyer';
  const orderBranches=seller&&permissions.includes('seller.orders')?await documentBranchIds(db,user,'seller.orders'):[];
  const messageBranches=seller&&permissions.includes('seller.messages')?await documentBranchIds(db,user,'seller.messages'):[];
  const workshopBranches=workshop&&permissions.includes('workshop.purchase')?await documentBranchIds(db,user,'workshop.purchase'):[];
  const selectionBranches=messageBranches.filter(id=>orderBranches.includes(id));
  // Count all pending documents, not just the loaded page. Linked selections count once.
  const pendingOrders=seller?Number((await db.query(`SELECT
   (SELECT count(*) FROM trade_orders WHERE organization_id=$1 AND branch_id=ANY($2::text[]) AND status IN ('submitted','awaiting_customer')) +
   (SELECT count(*) FROM fitment_requests WHERE organization_id=$1 AND branch_id=ANY($2::text[]) AND linked_order_id IS NULL AND status IN ('submitted','need_info')) AS count`,[user.organizationId,orderBranches])).rows[0].count):0;
  const orderUnread=Number((await db.query(`SELECT count(*) AS count FROM order_messages m
   JOIN order_threads t ON t.id=m.thread_id JOIN trade_orders o ON o.id=t.order_id
   LEFT JOIN message_receipts receipt ON receipt.thread_id=t.id AND receipt.user_id=$1 AND receipt.context=$2
   WHERE m.sender_context<>$2 AND m.sender_id<>$1 AND m.id>COALESCE(receipt.read_up_to,0)
   AND (($3='personal' AND o.buyer_id=$1 AND o.buyer_organization_id IS NULL)
    OR ($3='store' AND o.organization_id=$4 AND o.branch_id=ANY($5::text[]))
    OR ($3='workshop' AND o.buyer_organization_id=$4 AND o.buyer_branch_id=ANY($6::text[])))`,
   [user.id,side,kind,user.workspace.organizationId,messageBranches,workshopBranches])).rows[0].count);
  let productUnread=0,selectionUnread=0;
  if(!workshop){
   productUnread=Number((await db.query(`SELECT count(*) AS count FROM product_messages m
    JOIN product_conversations c ON c.id=m.conversation_id
    LEFT JOIN product_message_reads receipt ON receipt.conversation_id=c.id AND receipt.user_id=$1 AND receipt.context=$2
    WHERE m.sender_context<>$2 AND m.id>COALESCE(receipt.read_up_to,0)
    AND (($2='buyer' AND c.buyer_id=$1) OR ($2='seller' AND c.organization_id=$3 AND c.branch_id=ANY($4::text[])))`,
    [user.id,side,user.organizationId,messageBranches])).rows[0].count);
   selectionUnread=Number((await db.query(`SELECT COALESCE(sum(${selectionUnreadSql}),0) AS count FROM fitment_requests f
    LEFT JOIN selection_message_reads receipt ON receipt.request_id=f.id AND receipt.user_id=$1 AND receipt.context=$2
    WHERE (($2='buyer' AND f.buyer_id=$1) OR ($2='seller' AND f.organization_id=$3 AND f.branch_id=ANY($4::text[])))`,
    [user.id,side,user.organizationId,selectionBranches])).rows[0].count);
  }
  await db.query('COMMIT');
  return {pendingOrders,unreadMessages:orderUnread+productUnread+selectionUnread};
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
