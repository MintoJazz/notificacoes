export type Channel = 'fake' | 'sms' | 'email';

export const VALID_CHANNELS: readonly Channel[] = ['fake', 'sms', 'email'] as const;

export function isValidChannel(value: unknown): value is Channel {
  return typeof value === 'string' && (VALID_CHANNELS as readonly string[]).includes(value);
}

export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED';