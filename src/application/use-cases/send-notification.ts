import { NotFoundError, RateLimitError, ValidationError } from '../../domain/errors.js';
import {
  RATE_LIMIT_MAX_PER_MINUTE,
  RATE_LIMIT_WINDOW_MS,
  type Notification,
} from '../../domain/notification.js';
import type { Channel } from '../../domain/types.js';
import type { Clock } from '../ports/clock.js';
import type { ContactRepository } from '../ports/contact-repository.js';
import type { NotificationRepository } from '../ports/notification-repository.js';
import type { NotificationDeliverer } from '../services/notification-deliverer.js';

export interface SendNotificationInput {
  contactId?: unknown;
  channels?: unknown;
  subject?: string | null;
  message?: unknown;
}

export class SendNotificationUseCase {
  constructor(
    private readonly contactRepo: ContactRepository,
    private readonly notificationRepo: NotificationRepository,
    private readonly deliverer: NotificationDeliverer,
    private readonly clock: Clock,
  ) {}

  async execute(input: SendNotificationInput): Promise<Notification[]> {
    const { contactId, channels, subject, message } = input;

    if (
      !contactId ||
      !Array.isArray(channels) ||
      channels.length === 0 ||
      typeof message !== 'string' ||
      !message
    ) {
      throw new ValidationError('contactId, channels (lista) e message são obrigatórios');
    }

    for (const ch of channels) {
      if (typeof ch !== 'string' || !this.deliverer.supports(ch)) {
        throw new ValidationError(`canal desconhecido: ${ch}`);
      }
    }

    const contact = await this.contactRepo.findById(Number(contactId));
    if (!contact) throw new NotFoundError('contato não encontrado');

    const oneMinuteAgo = new Date(this.clock.now().getTime() - RATE_LIMIT_WINDOW_MS);
    const recent = await this.notificationRepo.countRecentByContact(contact.id, oneMinuteAgo);
    if (recent + channels.length > RATE_LIMIT_MAX_PER_MINUTE) {
      throw new RateLimitError('limite de 5 notificações por minuto para este contato');
    }

    const results: Notification[] = [];
    const normalizedSubject = subject ?? null;

    for (const channel of new Set<Channel>(channels)) {
      const validationError = this.deliverer.validate(
        channel,
        contact,
        message,
        normalizedSubject,
      );

      let notification = await this.notificationRepo.create({
        contactId: contact.id,
        channel,
        subject: normalizedSubject,
        message,
        status: validationError ? 'FAILED' : 'PENDING',
        lastError: validationError,
      });

      if (!validationError) {
        const result = await this.deliverer.deliver(notification, contact);
        notification = result.notification;
      }

      results.push(notification);
    }

    return results;
  }
}
