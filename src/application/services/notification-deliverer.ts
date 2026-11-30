import type { Contact } from '../../domain/contact.js';
import type { Notification } from '../../domain/notification.js';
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

  validate(channel: Channel, contact: Contact, message: string, subject: string | null): string | null {
    const policy = this.policies.get(channel);
    if (!policy) return `canal desconhecido: ${channel}`;
    return policy.validate(contact, message, subject);
  }

  async deliver(notification: Notification, contact: Contact): Promise<DeliveryResult> {
    const sender = this.senders.get(notification.channel);
    if (!sender) {
      const updated = await this.notificationRepo.update(notification.id, {
        status: 'FAILED',
        attempts: notification.attempts + 1,
        lastError: `canal desconhecido: ${notification.channel}`,
      });
      return { notification: updated, delivered: false };
    }

    try {
      const { providerId } = await sender.send({
        contact,
        message: notification.message,
        subject: notification.subject,
      });

      const updated = await this.notificationRepo.update(notification.id, {
        status: 'SENT',
        attempts: notification.attempts + 1,
        providerId,
        sentAt: this.clock.now(),
        lastError: null,
      });

      return { notification: updated, delivered: true };
    } catch (err) {
      const updated = await this.notificationRepo.update(notification.id, {
        status: 'FAILED',
        attempts: notification.attempts + 1,
        lastError: err instanceof Error ? err.message : String(err),
      });

      return { notification: updated, delivered: false };
    }
  }
}
