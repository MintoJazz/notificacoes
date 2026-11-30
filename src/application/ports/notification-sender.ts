import type { Contact } from '../../domain/contact.js';
import type { Channel } from '../../domain/types.js';

export interface SendMessageInput {
  contact: Contact;
  message: string;
  subject: string | null;
}

export interface NotificationSender {
  readonly channel: Channel;
  send(input: SendMessageInput): Promise<{ providerId: string }>;
}