import type { Clock } from '../../../src/application/ports/clock.js';
import type { NotificationSender } from '../../../src/application/ports/notification-sender.js';
import type { Channel } from '../../../src/domain/types.js';

export { InMemoryContactRepository } from '../../../src/adapters/persistence/memory/in-memory-contact.repository.js';
export { InMemoryFakeInbox } from '../../../src/adapters/persistence/memory/in-memory-fake-inbox.js';
export { InMemoryNotificationRepository } from '../../../src/adapters/persistence/memory/in-memory-notification.repository.js';

export class FakeClock implements Clock {
  constructor(private current = new Date('2026-11-30T12:00:00Z')) {}

  now(): Date {
    return new Date(this.current.getTime());
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export class StubSender implements NotificationSender {
  shouldFail = false;
  errorMessage = 'provedor indisponível';

  constructor(public readonly channel: Channel) {}

  async send(): Promise<{ providerId: string }> {
    if (this.shouldFail) throw new Error(this.errorMessage);
    return { providerId: `${this.channel}-stub-1` };
  }
}
