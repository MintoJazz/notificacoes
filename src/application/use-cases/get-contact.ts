import type { Contact } from '../../domain/contact.js';
import { NotFoundError } from '../../domain/errors.js';
import type { ContactRepository } from '../ports/contact-repository.js';

export class GetContactUseCase {
  constructor(private readonly contactRepo: ContactRepository) {}

  async execute(id: number): Promise<Contact> {
    const contact = await this.contactRepo.findById(id);
    if (!contact) throw new NotFoundError('contato não encontrado');
    return contact;
  }
}