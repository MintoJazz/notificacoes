import type { Notification } from '../../domain/notification.js';
import type {
  NotificationFilters,
  NotificationRepository,
} from '../ports/notification-repository.js';

export class ListNotificationsUseCase {
  constructor(private readonly notificationRepo: NotificationRepository) {}

  async execute(filters: NotificationFilters): Promise<Notification[]> {
    return this.notificationRepo.findMany(filters);
  }
}