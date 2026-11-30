import type { IdGenerator } from '../../application/ports/id-generator.js';
import type {
  NotificationSender,
  SendMessageInput,
} from '../../application/ports/notification-sender.js';
import type { Channel } from '../../domain/types.js';

export interface EmailSenderOptions {
  delayMs?: number;
}

export class EmailNotificationSender implements NotificationSender {
  readonly channel: Channel = 'email';
  private readonly delayMs: number;

  constructor(
    private readonly idGenerator: IdGenerator,
    options: EmailSenderOptions = {},
  ) {
    this.delayMs = options.delayMs ?? 300;
  }

  async send(input: SendMessageInput): Promise<{ providerId: string }> {
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    const providerId = `<${this.idGenerator.uuid()}@notificacoes.local>`;
    console.log(
      `[EMAIL] From: no-reply@notificacoes.local\n        To: ${input.contact.name} <${input.contact.email}>\n        Subject: ${input.subject}\n\n        ${input.message}`,
    );
    return { providerId };
  }
}
