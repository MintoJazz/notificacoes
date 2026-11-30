import type { Contact, NewContactProps } from '../../../src/domain/contact.js';
import type { Notification, NotificationWithContact } from '../../../src/domain/notification.js';
import type { Channel } from '../../../src/domain/types.js';
import type { Clock } from '../../../src/application/ports/clock.js';
import type { ContactRepository } from '../../../src/application/ports/contact-repository.js';
import type { FakeInbox, FakeInboxMessage } from '../../../src/application/ports/fake-inbox.js';
import type {
  CreateNotificationData,
  NotificationFilters,
  NotificationRepository,
  UpdateNotificationData,
} from '../../../src/application/ports/notification-repository.js';
import type { NotificationSender } from '../../../src/application/ports/notification-sender.js';

export class FakeClock implements Clock {
  constructor(private current = new Date('2026-11-30T12:00:00Z')) {}
  now(): Date {
    return new Date(this.current.getTime());
  }
  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export class InMemoryContactRepository implements ContactRepository {
  private seq = 1;
  private items: Contact[] = [];

  async create(data: NewContactProps): Promise<Contact> {
    const contact: Contact = {
      id: this.seq++,
      ...data,
      optOut: [...data.optOut],
      createdAt: new Date(),
    };
    this.items.push(contact);
    return { ...contact, optOut: [...contact.optOut] };
  }

  async findAll(): Promise<Contact[]> {
    return [...this.items].sort((a, b) => a.id - b.id);
  }

  async findById(id: number): Promise<Contact | null> {
    return this.items.find((c) => c.id === id) ?? null;
  }
}

export class InMemoryNotificationRepository implements NotificationRepository {
  private seq = 1;
  private items: Notification[] = [];

  constructor(
    private readonly contactRepo: InMemoryContactRepository,
    private readonly clock: Clock,
  ) {}

  async create(data: CreateNotificationData): Promise<Notification> {
    const n: Notification = {
      id: this.seq++,
      ...data,
      attempts: 0,
      providerId: null,
      createdAt: this.clock.now(),
      sentAt: null,
    };
    this.items.push(n);
    return { ...n };
  }

  async update(id: number, data: UpdateNotificationData): Promise<Notification> {
    const idx = this.items.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error(`Notification ${id} not found`);
    const updated: Notification = { ...this.items[idx], ...data };
    this.items[idx] = updated;
    return { ...updated };
  }

  async findById(id: number): Promise<Notification | null> {
    return this.items.find((n) => n.id === id) ?? null;
  }

  async findByIdWithContact(id: number): Promise<NotificationWithContact | null> {
    const n = await this.findById(id);
    if (!n) return null;
    const contact = await this.contactRepo.findById(n.contactId);
    if (!contact) return null;
    return { ...n, contact };
  }

  async findMany(filters: NotificationFilters): Promise<Notification[]> {
    return this.items
      .filter((n) => {
        if (filters.status && n.status !== filters.status) return false;
        if (filters.channel && n.channel !== filters.channel) return false;
        if (filters.contactId !== undefined && n.contactId !== filters.contactId) return false;
        return true;
      })
      .sort((a, b) => b.id - a.id);
  }

  async countRecentByContact(contactId: number, since: Date): Promise<number> {
    return this.items.filter((n) => n.contactId === contactId && n.createdAt >= since).length;
  }
}

export class InMemoryFakeInbox implements FakeInbox {
  private messages: FakeInboxMessage[] = [];
  add(message: FakeInboxMessage): void {
    this.messages.push(message);
  }
  findByContactId(contactId: number): FakeInboxMessage[] {
    return this.messages.filter((m) => m.contactId === contactId);
  }
}

export class StubSender implements NotificationSender {
  shouldFail = false;
  errorMessage = 'provedor indisponível';

  constructor(public readonly channel: Channel) {}

  async send(): Promise<{ providerId: string }> {
    if (this.shouldFail) throw new Error(this.errorMessage);
    return { providerId: `${this.channel}-stub-1` };
  }
}