import { describe, expect, it } from 'vitest';
import {
  ChannelPolicyError,
  ConflictError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from '../../../src/domain/errors.js';
import {
  EmailChannelPolicy,
  FakeChannelPolicy,
  SmsChannelPolicy,
  type ChannelPolicy,
} from '../../../src/domain/policies/channel.policy.js';
import type { Channel } from '../../../src/domain/types.js';
import type { NotificationSender } from '../../../src/application/ports/notification-sender.js';
import { NotificationDeliverer } from '../../../src/application/services/notification-deliverer.js';
import { CreateContactUseCase } from '../../../src/application/use-cases/create-contact.js';
import { RetryNotificationUseCase } from '../../../src/application/use-cases/retry-notification.js';
import { SendNotificationUseCase } from '../../../src/application/use-cases/send-notification.js';
import {
  FakeClock,
  InMemoryContactRepository,
  InMemoryNotificationRepository,
  StubSender,
} from './fakes.helper.js';

function makeSut() {
  const clock = new FakeClock();
  const contactRepo = new InMemoryContactRepository();
  const notificationRepo = new InMemoryNotificationRepository(contactRepo, clock);

  const fakeSender = new StubSender('fake');
  const smsSender = new StubSender('sms');
  const emailSender = new StubSender('email');

  const policies = new Map<Channel, ChannelPolicy>([
    ['fake', new FakeChannelPolicy()],
    ['sms', new SmsChannelPolicy()],
    ['email', new EmailChannelPolicy()],
  ]);
  const senders = new Map<Channel, NotificationSender>([
    ['fake', fakeSender],
    ['sms', smsSender],
    ['email', emailSender],
  ]);

  const deliverer = new NotificationDeliverer(policies, senders, notificationRepo, clock);

  return {
    clock,
    smsSender,
    createContact: new CreateContactUseCase(contactRepo, ['fake', 'sms', 'email']),
    sendNotification: new SendNotificationUseCase(contactRepo, notificationRepo, deliverer, clock),
    retryNotification: new RetryNotificationUseCase(notificationRepo, deliverer),
  };
}

describe('Casos de uso (unitários com fakes em memória)', () => {
  it('envia notificação com sucesso e aplica rate limit na 6ª dentro de 1 minuto', async () => {
    const { createContact, sendNotification, clock } = makeSut();
    const contact = await createContact.execute({ name: 'Ana', email: 'ana@ifrs.edu.br' });

    for (let i = 0; i < 5; i++) {
      const [n] = await sendNotification.execute({
        contactId: contact.id,
        channels: ['fake'],
        message: `msg ${i}`,
      });
      expect(n.status).toBe('SENT');
      expect(n.attempts).toBe(1);
    }

    await expect(
      sendNotification.execute({ contactId: contact.id, channels: ['fake'], message: 'msg 6' }),
    ).rejects.toThrow(RateLimitError);

    clock.advanceMs(61_000);
    const [afterWindow] = await sendNotification.execute({
      contactId: contact.id,
      channels: ['fake'],
      message: 'msg 7',
    });
    expect(afterWindow.status).toBe('SENT');
  });

  it('retry reaplica as mesmas policies do envio (bloqueia e-mail sem subject e SMS > 160)', async () => {
    const { createContact, sendNotification, retryNotification } = makeSut();
    const contact = await createContact.execute({
      name: 'Ana',
      email: 'ana@ifrs.edu.br',
      phone: '+5551999998888',
    });

    const [emailFailed] = await sendNotification.execute({
      contactId: contact.id,
      channels: ['email'],
      message: 'sem assunto',
    });
    expect(emailFailed.status).toBe('FAILED');
    await expect(retryNotification.execute(emailFailed.id)).rejects.toThrow(ChannelPolicyError);

    const [smsFailed] = await sendNotification.execute({
      contactId: contact.id,
      channels: ['sms'],
      message: 'x'.repeat(161),
    });
    expect(smsFailed.status).toBe('FAILED');
    await expect(retryNotification.execute(smsFailed.id)).rejects.toThrow(ChannelPolicyError);
  });

  it('retry trata recuperação, falha do provedor, limite de 3 tentativas e 404/409', async () => {
    const { createContact, sendNotification, retryNotification, smsSender } = makeSut();
    const contact = await createContact.execute({ name: 'Ana', phone: '+5551999998888' });

    await expect(retryNotification.execute(999)).rejects.toThrow(NotFoundError);

    smsSender.shouldFail = true;
    const [n1] = await sendNotification.execute({
      contactId: contact.id,
      channels: ['sms'],
      message: 'oi',
    });
    expect(n1).toMatchObject({ status: 'FAILED', attempts: 1 });

    const r2 = await retryNotification.execute(n1.id);
    expect(r2.delivered).toBe(false);
    expect(r2.notification).toMatchObject({ status: 'FAILED', attempts: 2 });

    smsSender.shouldFail = false;
    const r3 = await retryNotification.execute(n1.id);
    expect(r3.delivered).toBe(true);
    expect(r3.notification).toMatchObject({ status: 'SENT', attempts: 3, lastError: null });

    await expect(retryNotification.execute(n1.id)).rejects.toThrow(ConflictError);
  });

  it('canais suportados vêm das policies registradas, não de uma lista fixa no domínio', async () => {
    const { createContact, sendNotification } = makeSut();
    const contact = await createContact.execute({ name: 'Ana', phone: '+5551999998888' });

    await expect(
      sendNotification.execute({ contactId: contact.id, channels: ['whatsapp'], message: 'oi' }),
    ).rejects.toThrow(new ValidationError('canal desconhecido: whatsapp'));

    await expect(
      createContact.execute({ name: 'Bia', phone: '+5551999998888', optOut: ['whatsapp'] }),
    ).rejects.toThrow(new ValidationError('optOut deve ser uma lista com: fake, sms, email'));
  });
});
