import type { IdGenerator } from '../../application/ports/id-generator.js';
import type {
  NotificationSender,
  SendMessageInput,
} from '../../application/ports/notification-sender.js';
import type { Channel } from '../../domain/types.js';

export interface WhatsAppSenderOptions {
  delayMs?: number;
}

/** Provedor de WhatsApp simulado: imprime no console e devolve um id no formato "wamid-…". */
export class WhatsAppNotificationSender implements NotificationSender {
  readonly channel: Channel = 'whatsapp';
  private readonly delayMs: number;

  constructor(
    private readonly idGenerator: IdGenerator,
    options: WhatsAppSenderOptions = {},
  ) {
    this.delayMs = options.delayMs ?? 100;
  }

  async send(input: SendMessageInput): Promise<{ providerId: string }> {
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    const providerId = `wamid-${this.idGenerator.uuid()}`;
    console.log(`[WHATSAPP] para ${input.contact.phone}: ${input.message}`);
    return { providerId };
  }
}
