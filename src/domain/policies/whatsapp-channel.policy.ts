import type { Contact } from '../contact.js';
import type { Channel } from '../types.js';
import type { ChannelPolicy } from './channel.policy.js';

export const WHATSAPP_MAX_LENGTH = 4096;

/** Regras do canal WhatsApp: respeita opt-out, exige telefone e limita o tamanho do texto. */
export class WhatsAppChannelPolicy implements ChannelPolicy {
  readonly channel: Channel = 'whatsapp';

  validate(contact: Contact, message: string): string | null {
    if (contact.optOut.includes('whatsapp')) {
      return 'contato optou por não receber whatsapp';
    }
    if (!contact.phone) {
      return 'contato não possui telefone';
    }
    if (message.length > WHATSAPP_MAX_LENGTH) {
      return `mensagem de WhatsApp não pode passar de ${WHATSAPP_MAX_LENGTH} caracteres`;
    }
    return null;
  }
}
