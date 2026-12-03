import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from './test-database';
test('isolated database names reject production names and invalid or missing run identifiers',()=>{
 const base = ['nurtech','autoparts','test'].join('_');
 assert.notEqual(testDatabase(base,'123456abcdef'),testDatabase(base,'abcdef123456'));
 for(const name of ['postgres','nurtech_autoparts_review','nurtech_autoparts_local','test; DROP DATABASE postgres']) assert.throws(()=>testDatabase(name,'123456abcdef'));
 for(const id of ['', 'old_run', '123456abcdef;']) assert.throws(()=>testDatabase(base,id));
 assert.throws(()=>testDatabase(base+'x'.repeat(64),'123456abcdef'));
});
