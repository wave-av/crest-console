// The player must speak the relay's MoQ draft 20. The bytes are written out here on purpose: the codec
// cannot confirm its own mistakes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeSubscribe, decodeObject } from '../console/moq-wire-browser.js';

const hex = (b) => Buffer.from(b).toString('hex');
const bytes = (h) => new Uint8Array(Buffer.from(h, 'hex'));

test('a subscribe request ends with the parameter count', () => {
  const sent = encodeSubscribe({ requestId: 1n, trackNamespace: ['ns'], trackName: 't' });
  // SUBSCRIBE, length 8, request 1, one namespace field "ns", track "t", 0 parameters
  assert.deepEqual(hex(sent), '03' + '0008' + '01' + '01026e73' + '0174' + '00');
});

test('a received object is read after its type byte', () => {
  // type 0x08 (default priority), alias 1, group 2, object 5, status normal, length 3, payload
  const o = decodeObject(bytes('08' + '01' + '02' + '05' + '00' + '03' + '010203'));
  assert.deepEqual([o.trackAlias, o.groupId, o.objectId, o.status, hex(o.payload)], [1n, 2n, 5n, 0, '010203']);
});

test('an object with an undefined type is refused', () => {
  // reserved bit, undefined bit, status together with end of group, more than one byte
  for (const type of ['10', '40', '22', '8080']) assert.throws(() => decodeObject(bytes(type + '01020500' + '03010203')), RangeError);
});
