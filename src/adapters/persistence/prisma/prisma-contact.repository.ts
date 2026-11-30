import type { PrismaClient } from '@prisma/client';
import type { ContactRepository } from '../../../application/ports/contact-repository.js';
import type { Contact, NewContactProps } from '../../../domain/contact.js';
import { serializeOptOut, toDomainContact } from './mappers.js';

export class PrismaContactRepository implements ContactRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: NewContactProps): Promise<Contact> {
    const row = await this.prisma.contact.create({
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        optOut: serializeOptOut(data.optOut),
      },
    });
    return toDomainContact(row);
  }

  async findAll(): Promise<Contact[]> {
    const rows = await this.prisma.contact.findMany({ orderBy: { id: 'asc' } });
    return rows.map(toDomainContact);
  }

  async findById(id: number): Promise<Contact | null> {
    const row = await this.prisma.contact.findUnique({ where: { id } });
    return row ? toDomainContact(row) : null;
  }
}
