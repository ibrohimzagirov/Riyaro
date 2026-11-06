import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registrationPhone } from '../src/lib/account-input';

test('registration requires a valid Saudi phone and normalizes national and international forms', () => {
  for (const input of ['050 000 0001', '+966 50 000 0001', '٠٥٠٠٠٠٠٠٠١']) {
    assert.equal(registrationPhone(input), '+966500000001');
  }
  for (const input of ['', 'name@example.test', 'reviewer', '123', 'x'.repeat(41)]) {
    assert.equal(registrationPhone(input), null);
  }
});
