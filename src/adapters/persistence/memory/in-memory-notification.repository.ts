import type { Clock } from '../../../application/ports/clock.js';
import type { ContactRepository } from '../../../application/ports/contact-repository.js';
import type {
  CreateNotificationData,
  NotificationFilters,
  NotificationRepository,
  UpdateNotificationData,
} from '../../../application/ports/notification-repository.js';
import type { Notification, NotificationWithContact } from '../../../domain/notification.js';

export class InMemoryNotificationRepository implements NotificationRepository {
  private seq = 1;
  private readonly items: Notification[] = [];

  constructor(
    private readonly contactRepo: ContactRepository,
    private readonly clock: Clock = { now: () => new Date() },
  ) {}

  async create(data: CreateNotificationData): Promise<Notification> {
    const notification: Notification = {
      id: this.seq++,
      contactId: data.contactId,
      channel: data.channel,
      subject: data.subject,
      message: data.message,
      status: data.status,
      attempts: 0,
      lastError: data.lastError,
      providerId: null,
      createdAt: this.clock.now(),
      sentAt: null,
    };
    this.items.push(notification);
    return { ...notification };
  }

  async update(id: number, data: UpdateNotificationData): Promise<Notification> {
    const idx = this.items.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error(`Notification ${id} not found`);
    const current = this.items[idx];
    const updated: Notification = {
      ...current,
      status: data.status,
      attempts: data.attempts,
      providerId: data.providerId !== undefined ? data.providerId : current.providerId,
      sentAt: data.sentAt !== undefined ? data.sentAt : current.sentAt,
      lastError: data.lastError !== undefined ? data.lastError : current.lastError,
    };
    this.items[idx] = updated;
    return { ...updated };
  }

  async findById(id: number): Promise<Notification | null> {
    const found = this.items.find((n) => n.id === id);
    return found ? { ...found } : null;
  }

  async findByIdWithContact(id: number): Promise<NotificationWithContact | null> {
    const notification = await this.findById(id);
    if (!notification) return null;
    const contact = await this.contactRepo.findById(notification.contactId);
    if (!contact) return null;
    return { ...notification, contact };
  }

  async findMany(filters: NotificationFilters): Promise<Notification[]> {
    return this.items
      .filter((n) => {
        if (filters.status && n.status !== filters.status) return false;
        if (filters.channel && n.channel !== filters.channel) return false;
        if (filters.contactId !== undefined && n.contactId !== filters.contactId) return false;
        return true;
      })
      .sort((a, b) => b.id - a.id)
      .map((n) => ({ ...n }));
  }

  async countRecentByContact(contactId: number, since: Date): Promise<number> {
    return this.items.filter(
      (n) => n.contactId === contactId && n.createdAt.getTime() >= since.getTime(),
    ).length;
  }
}
