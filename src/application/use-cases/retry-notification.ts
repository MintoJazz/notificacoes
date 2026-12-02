import { ChannelPolicyError, NotFoundError } from '../../domain/errors.js';
import { assertCanRetry, type Notification } from '../../domain/notification.js';
import type { NotificationRepository } from '../ports/notification-repository.js';
import type { NotificationDeliverer } from '../services/notification-deliverer.js';

export interface RetryNotificationResult {
  notification: Notification;
  delivered: boolean;
}

export class RetryNotificationUseCase {
  constructor(
    private readonly notificationRepo: NotificationRepository,
    private readonly deliverer: NotificationDeliverer,
  ) {}

  async execute(id: number): Promise<RetryNotificationResult> {
    const found = await this.notificationRepo.findByIdWithContact(id);
    if (!found) throw new NotFoundError('notificação não encontrada');

    assertCanRetry(found);

    const validationError = this.deliverer.validate(
      found.channel,
      found.contact,
      found.message,
      found.subject,
    );
    if (validationError) {
      throw new ChannelPolicyError(validationError);
    }

    return this.deliverer.deliver(found, found.contact);
  }
}
