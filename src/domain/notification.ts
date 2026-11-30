import type { Contact } from './contact.js';
import { ConflictError } from './errors.js';
import type { Channel, NotificationStatus } from './types.js';

export const MAX_NOTIFICATION_ATTEMPTS = 3;
export const RATE_LIMIT_MAX_PER_MINUTE = 5;
export const RATE_LIMIT_WINDOW_MS = 60_000;

export interface Notification {
  id: number;
  contactId: number;
  channel: Channel;
  subject: string | null;
  message: string;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  providerId: string | null;
  createdAt: Date;
  sentAt: Date | null;
}

export interface NotificationWithContact extends Notification {
  contact: Contact;
}

export function assertCanRetry(notification: Notification): void {
  if (notification.status === 'SENT') {
    throw new ConflictError('notificação já foi enviada');
  }
  if (notification.attempts >= MAX_NOTIFICATION_ATTEMPTS) {
    throw new ConflictError(`número máximo de tentativas (${MAX_NOTIFICATION_ATTEMPTS}) atingido`);
  }
}

export function markAsSent(
  notification: Notification,
  providerId: string,
  sentAt: Date,
): Notification {
  assertCanRetry(notification);
  return {
    ...notification,
    status: 'SENT',
    attempts: notification.attempts + 1,
    providerId,
    sentAt,
    lastError: null,
  };
}

export function markAsFailed(notification: Notification, errorMessage: string): Notification {
  assertCanRetry(notification);
  return {
    ...notification,
    status: 'FAILED',
    attempts: notification.attempts + 1,
    lastError: errorMessage,
  };
}
