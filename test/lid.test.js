import test from 'node:test';
import assert from 'node:assert/strict';
import { learnLid, learnParticipants, normNum } from '../src/lib/lid.js';

test('traduce IDs ocultos a su número real', () => {
  assert.equal(normNum('111@lid'), '111');
  learnLid('111@lid', '34600000001@s.whatsapp.net');
  learnParticipants([{ id: '222@lid', phoneNumber: '34600000002@s.whatsapp.net' }, { id: '34600000003@s.whatsapp.net', lid: '333@lid' }]);
  assert.deepEqual(['111:4@lid', '222@lid', '333@lid', '34600000009:2@s.whatsapp.net'].map(normNum), ['34600000001', '34600000002', '34600000003', '34600000009']);
});
