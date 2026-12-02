import type { Contact } from '../../domain/contact.js';
import { markAsFailed, markAsSent, type Notification } from '../../domain/notification.js';
import type { ChannelPolicy } from '../../domain/policies/channel.policy.js';
import type { Channel } from '../../domain/types.js';
import type { Clock } from '../ports/clock.js';
import type { NotificationRepository } from '../ports/notification-repository.js';
import type { NotificationSender } from '../ports/notification-sender.js';

export interface DeliveryResult {
  notification: Notification;
  delivered: boolean;
}

export class NotificationDeliverer {
  constructor(
    private readonly policies: Map<Channel, ChannelPolicy>,
    private readonly senders: Map<Channel, NotificationSender>,
    private readonly notificationRepo: NotificationRepository,
    private readonly clock: Clock,
  ) {}

  /** Canais suportados = canais com policy registrada no composition root. */
  supportedChannels(): Channel[] {
    return [...this.policies.keys()];
  }

  supports(channel: Channel): boolean {
    return this.policies.has(channel) && this.senders.has(channel);
  }

  validate(channel: Channel, contact: Contact, message: string, subject: string | null): string | null {
    const policy = this.policies.get(channel);
    if (!policy) return `canal desconhecido: ${channel}`;
    return policy.validate(contact, message, subject);
  }

  async deliver(notification: Notification, contact: Contact): Promise<DeliveryResult> {
    const sender = this.senders.get(notification.channel);
    if (!sender) {
      const failed = markAsFailed(notification, `canal desconhecido: ${notification.channel}`);
      const updated = await this.notificationRepo.update(notification.id, {
        status: failed.status,
        attempts: failed.attempts,
        lastError: failed.lastError,
      });
      return { notification: updated, delivered: false };
    }

    try {
      const { providerId } = await sender.send({
        contact,
        message: notification.message,
        subject: notification.subject,
      });

      const sent = markAsSent(notification, providerId, this.clock.now());
      const updated = await this.notificationRepo.update(notification.id, {
        status: sent.status,
        attempts: sent.attempts,
        providerId: sent.providerId,
        sentAt: sent.sentAt,
        lastError: sent.lastError,
      });

      return { notification: updated, delivered: true };
    } catch (err) {
      const failed = markAsFailed(
        notification,
        err instanceof Error ? err.message : String(err),
      );
      const updated = await this.notificationRepo.update(notification.id, {
        status: failed.status,
        attempts: failed.attempts,
        lastError: failed.lastError,
      });

      return { notification: updated, delivered: false };
    }
  }
}
