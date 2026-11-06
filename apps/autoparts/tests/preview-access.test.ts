import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previewAccess } from '../src/lib/preview-access';
const origin = 'https://autoparts.nurtech.dev';
const password = 'test-only-password-at-least-24-chars';
const valid = 'Basic ' + Buffer.from('reviewer:' + password).toString('base64');
test('private preview fails closed and enforces password, canonical host and mutation origin', () => {
  const saved = { ...process.env };
  try {
    const request = (method = 'GET', headers: Record<string, string> = {}) => new Request(origin + '/api/session', { method, headers: { host: 'autoparts.nurtech.dev', authorization: valid, ...headers } });
    delete process.env.NURTECH_PREVIEW_MODE;
    assert.equal(previewAccess(request())?.status, 503);
    Object.assign(process.env, { NURTECH_PREVIEW_MODE: 'closed-demo', PREVIEW_ORIGIN: origin, PREVIEW_USER: 'reviewer', PREVIEW_PASSWORD: password });
    assert.equal(previewAccess(request()), null);
    assert.equal(previewAccess(request('GET', { authorization: '' }))?.status, 401);
    assert.equal(previewAccess(request('GET', { authorization: 'Basic invalid' }))?.status, 401);
    assert.equal(previewAccess(request('GET', { host: 'evil.example', 'x-forwarded-host': 'autoparts.nurtech.dev' }))?.status, 403);
    assert.equal(previewAccess(request('POST'))?.status, 403);
    assert.equal(previewAccess(request('POST', { origin: 'https://evil.example' }))?.status, 403);
    assert.equal(previewAccess(request('POST', { origin })), null);
    process.env.PREVIEW_PASSWORD = 'short';
    assert.equal(previewAccess(request())?.status, 503);
  } finally { for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]; Object.assign(process.env, saved); }
});
