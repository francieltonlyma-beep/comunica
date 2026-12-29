import test from 'node:test';
import assert from 'node:assert/strict';
import { candidateWhatsAppUrl } from '../src/careerContact.js';

test('normalizes Brazilian phones with DDD and optional international prefix', () => {
  for (const phone of ['(45) 99999-0000', '45 99999-0000', '+55 (45) 99999-0000', '5545999990000', '0055 45 99999-0000']) {
    assert.equal(candidateWhatsAppUrl(phone), 'https://wa.me/5545999990000');
  }
  assert.equal(candidateWhatsAppUrl('(45) 3333-0000'), 'https://wa.me/554533330000');
});

test('preserves explicit international numbers and does not guess a missing country code', () => {
  assert.equal(candidateWhatsAppUrl('+595 981 123456'), 'https://wa.me/595981123456');
  assert.equal(candidateWhatsAppUrl('0054 9 11 1234-5678'), 'https://wa.me/5491112345678');
  assert.equal(candidateWhatsAppUrl('5491112345678'), null);
});

test('does not generate links for missing, malformed or incomplete phone numbers', () => {
  for (const phone of [null, undefined, '', '99999-0000', 'telefone', '(45) 99999-0000 ramal 2', 'https://wa.me/123456789', '+55 45 1234-5678', '00000000000', '+1234567890123456']) {
    assert.equal(candidateWhatsAppUrl(phone), null, String(phone));
  }
});
