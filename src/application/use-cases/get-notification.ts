import { NotFoundError } from '../../domain/errors.js';
import type { NotificationWithContact } from '../../domain/notification.js';
import type { NotificationRepository } from '../ports/notification-repository.js';

export class GetNotificationUseCase {
  constructor(private readonly notificationRepo: NotificationRepository) {}

  async execute(id: number): Promise<NotificationWithContact> {
    const notification = await this.notificationRepo.findByIdWithContact(id);
    if (!notification) throw new NotFoundError('notificação não encontrada');
    return notification;
  }
}