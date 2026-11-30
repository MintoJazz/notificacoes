export interface FakeInboxMessage {
  id: string;
  contactId: number;
  subject: string | null;
  message: string;
  receivedAt: Date;
}

export interface FakeInbox {
  add(message: FakeInboxMessage): void;
  findByContactId(contactId: number): FakeInboxMessage[];
}
