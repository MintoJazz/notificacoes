import { validateNewContact, type Contact } from '../../domain/contact.js';
import type { Channel } from '../../domain/types.js';
import type { ContactRepository } from '../ports/contact-repository.js';

export interface CreateContactInput {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  optOut?: unknown;
}

export class CreateContactUseCase {
  constructor(
    private readonly contactRepo: ContactRepository,
    private readonly knownChannels: readonly Channel[],
  ) {}

  async execute(input: CreateContactInput): Promise<Contact> {
    const valid = validateNewContact(input, this.knownChannels);
    return this.contactRepo.create(valid);
  }
}