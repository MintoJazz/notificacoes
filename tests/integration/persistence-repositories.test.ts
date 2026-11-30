import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InMemoryContactRepository } from '../../src/adapters/persistence/memory/in-memory-contact.repository.js';
import { InMemoryNotificationRepository } from '../../src/adapters/persistence/memory/in-memory-notification.repository.js';
import { PrismaContactRepository } from '../../src/adapters/persistence/prisma/prisma-contact.repository.js';
import { PrismaNotificationRepository } from '../../src/adapters/persistence/prisma/prisma-notification.repository.js';
import type { ContactRepository } from '../../src/application/ports/contact-repository.js';
import type { NotificationRepository } from '../../src/application/ports/notification-repository.js';
import { createTempDatabase, type TempDatabase } from '../helpers/server.helper.js';

interface RepoBundle {
  contactRepo: ContactRepository;
  notificationRepo: NotificationRepository;
  cleanup?: () => Promise<void>;
}

function runContractSuite(label: string, setup: () => Promise<RepoBundle>) {
  describe(`Contrato de persistência — ${label}`, () => {
    let contactRepo: ContactRepository;
    let notificationRepo: NotificationRepository;
    let cleanup: (() => Promise<void>) | undefined;

    beforeAll(async () => {
      const bundle = await setup();
      contactRepo = bundle.contactRepo;
      notificationRepo = bundle.notificationRepo;
      cleanup = bundle.cleanup;
    });

    afterAll(async () => {
      await cleanup?.();
    });

    it('cria, busca por id e lista contatos ordenados por id asc com optOut como array', async () => {
      const c1 = await contactRepo.create({
        name: 'Ana',
        email: 'ana@ifrs.edu.br',
        phone: null,
        optOut: [],
      });
      const c2 = await contactRepo.create({
        name: 'Beto',
        email: null,
        phone: '+5551999998888',
        optOut: ['sms', 'email'],
      });

      expect(c1.optOut).toEqual([]);
      expect(c2.optOut).toEqual(['sms', 'email']);

      const found = await contactRepo.findById(c2.id);
      expect(found).toMatchObject({ id: c2.id, name: 'Beto', optOut: ['sms', 'email'] });
      expect(await contactRepo.findById(999_999)).toBeNull();

      const all = await contactRepo.findAll();
      expect(all.map((c) => c.id)).toEqual([c1.id, c2.id]);
    });

    it('cria, atualiza (incluindo lastError: null), busca com contact de domínio, filtra desc e conta recentes', async () => {
      const contact = await contactRepo.create({
        name: 'Clara',
        email: 'clara@ifrs.edu.br',
        phone: '+5551988887777',
        optOut: ['sms'],
      });

      const beforeCreate = new Date(Date.now() - 2_000);

      const n1 = await notificationRepo.create({
        contactId: contact.id,
        channel: 'sms',
        subject: null,
        message: 'Primeira',
        status: 'FAILED',
        lastError: 'erro temporário',
      });
      const n2 = await notificationRepo.create({
        contactId: contact.id,
        channel: 'fake',
        subject: 'Assunto',
        message: 'Segunda',
        status: 'PENDING',
        lastError: null,
      });

      const sentAt = new Date();
      const updated = await notificationRepo.update(n1.id, {
        status: 'SENT',
        attempts: 2,
        providerId: 'sms-abc12345',
        sentAt,
        lastError: null,
      });
      expect(updated).toMatchObject({
        id: n1.id,
        status: 'SENT',
        attempts: 2,
        providerId: 'sms-abc12345',
        lastError: null,
      });
      expect(updated.sentAt).toBeInstanceOf(Date);

      const withContact = await notificationRepo.findByIdWithContact(n1.id);
      expect(withContact?.contact).toMatchObject({
        id: contact.id,
        name: 'Clara',
        optOut: ['sms'],
      });

      const allForContact = await notificationRepo.findMany({ contactId: contact.id });
      expect(allForContact.map((n) => n.id)).toEqual([n2.id, n1.id]);

      const sentOnly = await notificationRepo.findMany({ contactId: contact.id, status: 'SENT' });
      expect(sentOnly.map((n) => n.id)).toEqual([n1.id]);

      const unknownStatus = await notificationRepo.findMany({
        contactId: contact.id,
        status: 'INEXISTENTE',
      });
      expect(unknownStatus).toEqual([]);

      const recentCount = await notificationRepo.countRecentByContact(contact.id, beforeCreate);
      expect(recentCount).toBe(2);

      const futureCount = await notificationRepo.countRecentByContact(
        contact.id,
        new Date(Date.now() + 60_000),
      );
      expect(futureCount).toBe(0);
    });
  });
}

runContractSuite('InMemory', async () => {
  const contactRepo = new InMemoryContactRepository();
  const notificationRepo = new InMemoryNotificationRepository(contactRepo);
  return { contactRepo, notificationRepo };
});

runContractSuite('Prisma (SQLite)', async () => {
  const db: TempDatabase = createTempDatabase('notificacoes-prisma-repo-');
  const prisma = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: db.databaseUrl }),
  });
  return {
    contactRepo: new PrismaContactRepository(prisma),
    notificationRepo: new PrismaNotificationRepository(prisma),
    cleanup: async () => {
      await prisma.$disconnect();
      db.cleanup();
    },
  };
});
