import type { Clock } from '../../../application/ports/clock.js';
import type { ContactRepository } from '../../../application/ports/contact-repository.js';
import type { Contact, NewContactProps } from '../../../domain/contact.js';

export class InMemoryContactRepository implements ContactRepository {
  private seq = 1;
  private readonly items: Contact[] = [];

  constructor(private readonly clock: Clock = { now: () => new Date() }) {}

  async create(data: NewContactProps): Promise<Contact> {
    const contact: Contact = {
      id: this.seq++,
      name: data.name,
      email: data.email,
      phone: data.phone,
      optOut: [...data.optOut],
      createdAt: this.clock.now(),
    };
    this.items.push(contact);
    return { ...contact, optOut: [...contact.optOut] };
  }

  async findAll(): Promise<Contact[]> {
    return [...this.items]
      .sort((a, b) => a.id - b.id)
      .map((c) => ({ ...c, optOut: [...c.optOut] }));
  }

  async findById(id: number): Promise<Contact | null> {
    const found = this.items.find((c) => c.id === id);
    return found ? { ...found, optOut: [...found.optOut] } : null;
  }
}
