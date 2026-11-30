import type { Notification, NotificationWithContact } from '../../domain/notification.js';
import type { Channel, NotificationStatus } from '../../domain/types.js';

export interface CreateNotificationData {
  contactId: number;
  channel: Channel;
  subject: string | null;
  message: string;
  status: NotificationStatus;
  lastError: string | null;
}

export interface UpdateNotificationData {
  status: NotificationStatus;
  attempts: number;
  providerId?: string | null;
  sentAt?: Date | null;
  lastError?: string | null;
}

export interface NotificationFilters {
  status?: NotificationStatus;
  channel?: Channel;
  contactId?: number;
}

export interface NotificationRepository {
  create(data: CreateNotificationData): Promise<Notification>;
  update(id: number, data: UpdateNotificationData): Promise<Notification>;
  findById(id: number): Promise<Notification | null>;
  findByIdWithContact(id: number): Promise<NotificationWithContact | null>;
  findMany(filters: NotificationFilters): Promise<Notification[]>;
  countRecentByContact(contactId: number, since: Date): Promise<number>;
}
