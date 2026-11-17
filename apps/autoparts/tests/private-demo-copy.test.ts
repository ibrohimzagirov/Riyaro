import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privateDemoIdentity,privateDemoMessageCopy,privateDemoMessages} from '../src/lib/private-demo-copy';
test('demo translations cannot translate manual messages or unrelated identities',()=>{
 const id='private-demo-v1-order-02',text=privateDemoMessages.ask.en;
 assert.equal(privateDemoMessageCopy(id,id+'-seed-ask',text)?.ar,privateDemoMessages.ask.ar);
 assert.equal(privateDemoMessageCopy(id,'manual-message',text),undefined);
 assert.equal(privateDemoMessageCopy('real-order',id+'-seed-ask',text),undefined);
 assert.equal(privateDemoMessageCopy(id,id+'-seed-ask','Edited by user'),undefined);
 assert.equal(privateDemoIdentity('Ahmad · demo','ar',id),'أحمد · تجريبي');
 assert.equal(privateDemoIdentity('Ahmad · demo','ar','other-order'),'Ahmad · demo');
 assert.equal(privateDemoIdentity('Real name','ar',id),'Real name');
});
