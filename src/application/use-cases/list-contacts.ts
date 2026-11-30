import type { Contact } from '../../domain/contact.js';
import type { ContactRepository } from '../ports/contact-repository.js';

export class ListContactsUseCase {
  constructor(private readonly contactRepo: ContactRepository) {}

  async execute(): Promise<Contact[]> {
    return this.contactRepo.findAll();
  }
}
