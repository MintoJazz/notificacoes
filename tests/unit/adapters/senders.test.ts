import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemoryFakeInbox } from '../../../src/adapters/persistence/memory/in-memory-fake-inbox.js';
import { EmailNotificationSender } from '../../../src/adapters/senders/email-notification.sender.js';
import { FakeNotificationSender } from '../../../src/adapters/senders/fake-notification.sender.js';
import { SmsNotificationSender } from '../../../src/adapters/senders/sms-notification.sender.js';
import type { IdGenerator } from '../../../src/application/ports/id-generator.js';
import type { Contact } from '../../../src/domain/contact.js';
import { FakeClock } from '../application/fakes.helper.js';

const fixedIdGenerator: IdGenerator = {
  uuid: () => '12345678-aaaa-bbbb-cccc-1234567890ab',
};

const sampleContact: Contact = {
  id: 42,
  name: 'Ana',
  email: 'ana@ifrs.edu.br',
  phone: '+5551999998888',
  optOut: [],
  createdAt: new Date('2026-11-30T10:00:00Z'),
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Adaptadores de envio (senders)', () => {
  it('FakeNotificationSender gera providerId e grava mensagem na FakeInbox com hora do Clock', async () => {
    const inbox = new InMemoryFakeInbox();
    const clock = new FakeClock(new Date('2026-11-30T15:00:00Z'));
    const sender = new FakeNotificationSender(inbox, fixedIdGenerator, clock);

    const result = await sender.send({
      contact: sampleContact,
      subject: 'Aviso',
      message: 'Olá fake',
    });

    expect(result).toEqual({ providerId: 'fake-12345678-aaaa-bbbb-cccc-1234567890ab' });
    expect(inbox.findByContactId(42)).toEqual([
      {
        id: 'fake-12345678-aaaa-bbbb-cccc-1234567890ab',
        contactId: 42,
        subject: 'Aviso',
        message: 'Olá fake',
        receivedAt: new Date('2026-11-30T15:00:00Z'),
      },
    ]);
  });

  it('SmsNotificationSender envia com sucesso quando randomFn >= failureRate', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const sender = new SmsNotificationSender(fixedIdGenerator, {
      failureRate: 0.5,
      delayMs: 0,
      randomFn: () => 0.5,
    });

    const result = await sender.send({
      contact: sampleContact,
      subject: null,
      message: 'Oi SMS',
    });

    expect(result).toEqual({ providerId: 'sms-12345678' });
    expect(logSpy).toHaveBeenCalledWith('[SMS] para +5551999998888: Oi SMS');
  });

  it('SmsNotificationSender lança erro da operadora quando randomFn < failureRate', async () => {
    const sender = new SmsNotificationSender(fixedIdGenerator, {
      failureRate: 0.5,
      delayMs: 0,
      randomFn: () => 0.49,
    });

    await expect(
      sender.send({
        contact: sampleContact,
        subject: null,
        message: 'Vai falhar',
      }),
    ).rejects.toThrow('operadora de SMS indisponível');
  });

  it('EmailNotificationSender gera providerId no formato RFC e imprime e-mail formatado', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const sender = new EmailNotificationSender(fixedIdGenerator, { delayMs: 0 });

    const result = await sender.send({
      contact: sampleContact,
      subject: 'Matrícula',
      message: 'Confirmada',
    });

    expect(result).toEqual({
      providerId: '<12345678-aaaa-bbbb-cccc-1234567890ab@notificacoes.local>',
    });
    expect(logSpy).toHaveBeenCalledWith(
      '[EMAIL] From: no-reply@notificacoes.local\n        To: Ana <ana@ifrs.edu.br>\n        Subject: Matrícula\n\n        Confirmada',
    );
  });
});
