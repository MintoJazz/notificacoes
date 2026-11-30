import type { Contact, NewContactProps } from '../../domain/contact.js';

export interface ContactRepository {
  create(data: NewContactProps): Promise<Contact>;
  findAll(): Promise<Contact[]>;
  findById(id: number): Promise<Contact | null>;
}