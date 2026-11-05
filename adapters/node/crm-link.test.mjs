import test from 'node:test';
import assert from 'node:assert/strict';
import { alertKey, createCrmLink, sameToken } from './crm-link.mjs';

const TOKEN = 'ntl_' + 'a'.repeat(64);
const res = () => { const r = { statusCode: 0, headers: {}, body: '' }; r.setHeader = (k, v) => { r.headers[k] = v; }; r.end = (b) => { r.body = b; }; return r; };
const ok = (body = { ok: true }) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });

test('без ключа молчит, ручка статуса — 404', async () => {
  const calls = [];
  const crm = createCrmLink({ token: '', fetch: async (...a) => { calls.push(a); return ok(); } });
  assert.equal(await crm.boot(), false);
  const r = res(); await crm.handle({ headers: {} }, r);
  assert.equal(r.statusCode, 404);
  assert.equal(calls.length, 0);
});

test('событие уходит в канонический адрес CRM с ключом и без перенаправлений', async () => {
  const calls = [];
  const crm = createCrmLink({ token: TOKEN, app: 'Azkar', revision: 'r1', fetch: async (...a) => { calls.push(a); return ok(); } });
  assert.equal(await crm.boot(), true);
  const [url, init] = calls[0];
  assert.equal(url, 'https://crm.nurtech.dev/api/link/events');
  assert.equal(init.redirect, 'error');
  assert.equal(init.headers.authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(JSON.parse(init.body).data.revision, 'r1');
});

test('статус: только со своим ключом, договор schemaVersion 1', async () => {
  const crm = createCrmLink({ token: TOKEN, app: 'A', revision: 'r2', users: async () => ({ total: 7, active7d: 2 }), fetch: async () => ok() });
  const bad = res(); await crm.handle({ headers: { authorization: 'Bearer ntl_' + 'b'.repeat(64) } }, bad);
  assert.equal(bad.statusCode, 401);
  const good = res(); await crm.handle({ headers: { authorization: `Bearer ${TOKEN}` } }, good);
  const s = JSON.parse(good.body);
  assert.equal(good.statusCode, 200);
  assert.deepEqual({ v: s.schemaVersion, rev: s.revision, users: s.users, db: s.db }, { v: 1, rev: 'r2', users: { total: 7, active7d: 2 }, db: true });
  crm.stop();
});

test('ошибки склеиваются за 10 минут, не дошедшее событие уходит повтором', async () => {
  let fail = true;
  const sent = [];
  const crm = createCrmLink({ token: TOKEN, fetch: async (u, i) => { if (fail) return { ok: false, status: 502, text: async () => '' }; sent.push(JSON.parse(i.body)); return ok(); }, log: () => {} });
  assert.equal(await crm.feedback('привет'), false);
  assert.equal(crm.pending(), 1);
  fail = false;
  await crm.flush();
  assert.equal(crm.pending(), 0);
  assert.equal(await crm.alert(new Error('нет заказа 15'), { where: 'GET /o/15' }, 1000), true);
  assert.equal(await crm.alert(new Error('нет заказа 16'), { where: 'GET /o/16' }, 2000), false);
  assert.equal(sent.filter((x) => x.kind === 'alert').length, 1);
  assert.equal(alertKey(new Error('a 1'), '/x/5'), alertKey(new Error('a 2'), '/x/9'));
  assert.ok(sameToken(TOKEN, TOKEN) && !sameToken('', ''));
  crm.stop();
});
