import type { FakeInbox, FakeInboxMessage } from '../../../application/ports/fake-inbox.js';

export class InMemoryFakeInbox implements FakeInbox {
  private readonly messages: FakeInboxMessage[] = [];

  add(message: FakeInboxMessage): void {
    this.messages.push({ ...message });
  }

  findByContactId(contactId: number): FakeInboxMessage[] {
    return this.messages
      .filter((m) => m.contactId === contactId)
      .map((m) => ({ ...m }));
  }
}
