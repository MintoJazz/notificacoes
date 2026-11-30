import type { Contact } from '../contact.js';
import type { Channel } from '../types.js';

export interface ChannelPolicy {
  readonly channel: Channel;
  validate(contact: Contact, message: string, subject: string | null): string | null;
}

export class FakeChannelPolicy implements ChannelPolicy {
  readonly channel: Channel = 'fake';

  validate(contact: Contact): string | null {
    if (contact.optOut.includes('fake')) {
      return 'contato optou por não receber fake';
    }
    return null;
  }
}

export class SmsChannelPolicy implements ChannelPolicy {
  readonly channel: Channel = 'sms';

  validate(contact: Contact, message: string): string | null {
    if (contact.optOut.includes('sms')) {
      return 'contato optou por não receber sms';
    }
    if (!contact.phone) {
      return 'contato não possui telefone';
    }
    if (message.length > 160) {
      return 'mensagem de SMS não pode passar de 160 caracteres';
    }
    return null;
  }
}

export class EmailChannelPolicy implements ChannelPolicy {
  readonly channel: Channel = 'email';

  validate(contact: Contact, _message: string, subject: string | null): string | null {
    if (contact.optOut.includes('email')) {
      return 'contato optou por não receber email';
    }
    if (!contact.email) {
      return 'contato não possui email';
    }
    if (!subject) {
      return 'email exige subject';
    }
    return null;
  }
}