import type {
  Contact as PrismaContact,
  Notification as PrismaNotification,
} from '@prisma/client';
import type { Contact } from '../../../domain/contact.js';
import type { Notification, NotificationWithContact } from '../../../domain/notification.js';
import type { Channel, NotificationStatus } from '../../../domain/types.js';

export function parseOptOut(raw: string): Channel[] {
  return raw ? (raw.split(',') as Channel[]) : [];
}

export function serializeOptOut(optOut: Channel[]): string {
  return optOut.join(',');
}

export function toDomainContact(row: PrismaContact): Contact {
  return {
    ...row,
    optOut: parseOptOut(row.optOut),
  };
}

export function toDomainNotification(row: PrismaNotification): Notification {
  return {
    ...row,
    channel: row.channel as Channel,
    status: row.status as NotificationStatus,
  };
}

export function toDomainNotificationWithContact(
  row: PrismaNotification & { contact: PrismaContact },
): NotificationWithContact {
  return {
    ...toDomainNotification(row),
    contact: toDomainContact(row.contact),
  };
}
