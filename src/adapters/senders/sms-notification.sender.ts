import type { IdGenerator } from '../../application/ports/id-generator.js';
import type {
  NotificationSender,
  SendMessageInput,
} from '../../application/ports/notification-sender.js';
import type { Channel } from '../../domain/types.js';

export interface SmsSenderOptions {
  failureRate?: number;
  delayMs?: number;
  randomFn?: () => number;
}

export class SmsNotificationSender implements NotificationSender {
  readonly channel: Channel = 'sms';
  private readonly failureRate: number;
  private readonly delayMs: number;
  private readonly randomFn: () => number;

  constructor(
    private readonly idGenerator: IdGenerator,
    options: SmsSenderOptions = {},
  ) {
    this.failureRate = options.failureRate ?? 0.2;
    this.delayMs = options.delayMs ?? 150;
    this.randomFn = options.randomFn ?? Math.random;
  }

  async send(input: SendMessageInput): Promise<{ providerId: string }> {
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    if (this.randomFn() < this.failureRate) {
      throw new Error('operadora de SMS indisponível');
    }
    const providerId = `sms-${this.idGenerator.uuid().slice(0, 8)}`;
    console.log(`[SMS] para ${input.contact.phone}: ${input.message}`);
    return { providerId };
  }
}
