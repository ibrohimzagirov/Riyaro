import assert from 'node:assert/strict';
import test from 'node:test';
import {unifiedConversations,mergeInboxRows,type OrderConversation} from '../src/lib/unified-messages';
import type {ProductConversation} from '../src/lib/product-message-types';
const product=(id:string,time:string,messageId='900'):ProductConversation=>({id,buyerName:'Test buyer',createdAt:time,snapshot:{} as ProductConversation['snapshot'],latest:{id:messageId,text:'Hello',senderName:'Test buyer',context:'buyer',createdAt:time},unreadCount:2});
const order=(id:string,time:string):OrderConversation=>({orderId:id,context:'seller',buyerName:'Test buyer',storeName:{ru:'Store',ar:'Store',en:'Store'},latestMessage:{id:'1',text:'Reply',createdAt:time},unreadCount:1});
test('mixed inbox sorts by time, not unrelated message sequences, and preserves colliding IDs',()=>{
 const rows=unifiedConversations([product('same','2026-11-16T10:00:00Z')],[order('same','2026-11-16T11:00:00Z')]);
 assert.deepEqual(rows.map(r=>r.kind),['order','product']);assert.equal(new Set(rows.map(r=>r.key)).size,2);
 assert.deepEqual(rows.map(r=>r.row.unreadCount),[1,2]);
});
test('paging and refresh merge existing threads without losing older ones or duplicating updated rows',()=>{
 const old=[product('a','2026-11-16T10:00:00Z'),product('b','2026-11-16T09:00:00Z')];
 const merged=mergeInboxRows(old,[{...old[0],unreadCount:0},product('c','2026-11-16T08:00:00Z')],r=>r.id);
 assert.equal(merged.length,3);assert.equal(merged.find(r=>r.id==='a')?.unreadCount,0);assert.ok(merged.some(r=>r.id==='b'));
});
test('equal timestamps have stable ordering and empty sources remain valid',()=>{
 const time='2026-11-16T10:00:00Z';
 assert.deepEqual(unifiedConversations([],[]),[]);
 assert.deepEqual(unifiedConversations([product('b',time),product('a',time)],[]).map(r=>r.key),['product:a','product:b']);
});
