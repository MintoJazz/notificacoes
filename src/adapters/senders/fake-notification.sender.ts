import type { Clock } from '../../application/ports/clock.js';
import type { FakeInbox } from '../../application/ports/fake-inbox.js';
import type { IdGenerator } from '../../application/ports/id-generator.js';
import type {
  NotificationSender,
  SendMessageInput,
} from '../../application/ports/notification-sender.js';
import type { Channel } from '../../domain/types.js';

export class FakeNotificationSender implements NotificationSender {
  readonly channel: Channel = 'fake';

  constructor(
    private readonly fakeInbox: FakeInbox,
    private readonly idGenerator: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async send(input: SendMessageInput): Promise<{ providerId: string }> {
    const providerId = `fake-${this.idGenerator.uuid()}`;
    this.fakeInbox.add({
      id: providerId,
      contactId: input.contact.id,
      subject: input.subject,
      message: input.message,
      receivedAt: this.clock.now(),
    });
    return { providerId };
  }
}
