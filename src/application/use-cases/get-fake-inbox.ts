import type { FakeInbox, FakeInboxMessage } from '../ports/fake-inbox.js';

export class GetFakeInboxUseCase {
  constructor(private readonly fakeInbox: FakeInbox) {}

  execute(contactId: number): FakeInboxMessage[] {
    return this.fakeInbox.findByContactId(contactId);
  }
}