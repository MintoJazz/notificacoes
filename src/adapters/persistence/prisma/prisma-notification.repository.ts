import type { PrismaClient } from '@prisma/client';
import type {
  CreateNotificationData,
  NotificationFilters,
  NotificationRepository,
  UpdateNotificationData,
} from '../../../application/ports/notification-repository.js';
import type { Notification, NotificationWithContact } from '../../../domain/notification.js';
import { toDomainNotification, toDomainNotificationWithContact } from './mappers.js';

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: CreateNotificationData): Promise<Notification> {
    const row = await this.prisma.notification.create({
      data: {
        contactId: data.contactId,
        channel: data.channel,
        subject: data.subject,
        message: data.message,
        status: data.status,
        lastError: data.lastError,
      },
    });
    return toDomainNotification(row);
  }

  async update(id: number, data: UpdateNotificationData): Promise<Notification> {
    const row = await this.prisma.notification.update({
      where: { id },
      data: {
        status: data.status,
        attempts: data.attempts,
        providerId: data.providerId,
        sentAt: data.sentAt,
        lastError: data.lastError,
      },
    });
    return toDomainNotification(row);
  }

  async findById(id: number): Promise<Notification | null> {
    const row = await this.prisma.notification.findUnique({ where: { id } });
    return row ? toDomainNotification(row) : null;
  }

  async findByIdWithContact(id: number): Promise<NotificationWithContact | null> {
    const row = await this.prisma.notification.findUnique({
      where: { id },
      include: { contact: true },
    });
    return row ? toDomainNotificationWithContact(row) : null;
  }

  async findMany(filters: NotificationFilters): Promise<Notification[]> {
    const where: { status?: string; channel?: string; contactId?: number } = {};
    if (filters.status) where.status = filters.status;
    if (filters.channel) where.channel = filters.channel;
    if (filters.contactId !== undefined) where.contactId = filters.contactId;

    const rows = await this.prisma.notification.findMany({
      where,
      orderBy: { id: 'desc' },
    });
    return rows.map(toDomainNotification);
  }

  async countRecentByContact(contactId: number, since: Date): Promise<number> {
    return this.prisma.notification.count({
      where: { contactId, createdAt: { gte: since } },
    });
  }
}
