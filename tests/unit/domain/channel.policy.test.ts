import { describe, expect, it } from 'vitest';
import type { Contact } from '../../../src/domain/contact.js';
import {
  EmailChannelPolicy,
  FakeChannelPolicy,
  SmsChannelPolicy,
} from '../../../src/domain/policies/channel.policy.js';

function makeContact(overrides: Partial<Contact> = {}): Contact {
  return {
    id: 1,
    name: 'Ana',
    email: 'ana@ifrs.edu.br',
    phone: '+5551999998888',
    optOut: [],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('ChannelPolicies (domínio)', () => {
  it('FakeChannelPolicy valida opt-out e permite envio normal', () => {
    const policy = new FakeChannelPolicy();
    expect(policy.validate(makeContact())).toBeNull();
    expect(policy.validate(makeContact({ optOut: ['fake'] }))).toBe(
      'contato optou por não receber fake',
    );
  });

  it('SmsChannelPolicy valida opt-out, telefone e limite de 160 caracteres', () => {
    const policy = new SmsChannelPolicy();
    expect(policy.validate(makeContact(), 'a'.repeat(160))).toBeNull();
    expect(policy.validate(makeContact({ optOut: ['sms'] }), 'oi')).toBe(
      'contato optou por não receber sms',
    );
    expect(policy.validate(makeContact({ phone: null }), 'oi')).toBe(
      'contato não possui telefone',
    );
    expect(policy.validate(makeContact(), 'a'.repeat(161))).toBe(
      'mensagem de SMS não pode passar de 160 caracteres',
    );
  });

  it('EmailChannelPolicy valida opt-out, email e subject obrigatório', () => {
    const policy = new EmailChannelPolicy();
    expect(policy.validate(makeContact(), 'oi', 'Assunto')).toBeNull();
    expect(policy.validate(makeContact({ optOut: ['email'] }), 'oi', 'Assunto')).toBe(
      'contato optou por não receber email',
    );
    expect(policy.validate(makeContact({ email: null }), 'oi', 'Assunto')).toBe(
      'contato não possui email',
    );
    expect(policy.validate(makeContact(), 'oi', null)).toBe('email exige subject');
  });
});