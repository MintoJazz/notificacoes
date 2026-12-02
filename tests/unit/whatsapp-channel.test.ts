import { afterEach, describe, expect, it, vi } from 'vitest';
import { WhatsAppNotificationSender } from '../../src/adapters/senders/whatsapp-notification.sender.js';
import type { Contact } from '../../src/domain/contact.js';
import { WhatsAppChannelPolicy } from '../../src/domain/policies/whatsapp-channel.policy.js';
import { createContainer } from '../../src/main.js';

const contact: Contact = {
  id: 1,
  name: 'Ana',
  email: null,
  phone: '+5551999998888',
  optOut: [],
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Etapa 9 — canal WhatsApp (adicionado sem alterar domínio nem casos de uso)', () => {
  it('WhatsAppChannelPolicy valida opt-out, telefone e limite de 4096 caracteres', () => {
    const policy = new WhatsAppChannelPolicy();
    expect(policy.validate(contact, 'oi')).toBeNull();
    expect(policy.validate({ ...contact, optOut: ['whatsapp'] }, 'oi')).toBe(
      'contato optou por não receber whatsapp',
    );
    expect(policy.validate({ ...contact, phone: null }, 'oi')).toBe('contato não possui telefone');
    expect(policy.validate(contact, 'x'.repeat(4097))).toBe(
      'mensagem de WhatsApp não pode passar de 4096 caracteres',
    );
  });

  it('WhatsAppNotificationSender devolve providerId "wamid-…"', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const sender = new WhatsAppNotificationSender({ uuid: () => 'abc' }, { delayMs: 0 });
    await expect(sender.send({ contact, message: 'oi', subject: null })).resolves.toEqual({
      providerId: 'wamid-abc',
    });
  });

  it('com CHANNELS incluindo whatsapp, os mesmos casos de uso enviam pelo canal novo', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const { useCases, close } = await createContainer({
      port: 0,
      smsFailureRate: 0,
      storageMode: 'memory',
      channels: ['fake', 'sms', 'email', 'whatsapp'],
    });

    const created = await useCases.createContact.execute({
      name: 'Ana',
      phone: '+5551999998888',
      optOut: ['whatsapp'],
    });
    const [blocked] = await useCases.sendNotification.execute({
      contactId: created.id,
      channels: ['whatsapp'],
      message: 'oi',
    });
    expect(blocked).toMatchObject({ status: 'FAILED', lastError: 'contato optou por não receber whatsapp' });

    const other = await useCases.createContact.execute({ name: 'Beto', phone: '+5551988887777' });
    const [sent] = await useCases.sendNotification.execute({
      contactId: other.id,
      channels: ['whatsapp'],
      message: 'Olá pelo WhatsApp',
    });
    expect(sent).toMatchObject({ channel: 'whatsapp', status: 'SENT', attempts: 1 });
    expect(sent.providerId).toMatch(/^wamid-/);

    await close();
  });
});
