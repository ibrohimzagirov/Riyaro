import test from 'node:test';
import assert from 'node:assert/strict';
import {reservationDayEnd} from '../src/lib/reservation-stock';
test('Saudi day-end is exclusive local midnight, not rolling 24 hours',()=>{
 for(const [now,end] of [['2026-11-16T09:00:00Z','2026-11-16T21:00:00.000Z'],['2026-11-16T20:59:59Z','2026-11-16T21:00:00.000Z'],['2026-11-16T21:00:00Z','2026-11-17T21:00:00.000Z'],['2026-12-31T22:00:00Z','2027-01-01T21:00:00.000Z']])assert.equal(reservationDayEnd(new Date(now)).toISOString(),end);
});
