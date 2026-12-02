import express, { type Express } from 'express';
import type { NotificationFilters } from '../../application/ports/notification-repository.js';
import type { CreateContactUseCase } from '../../application/use-cases/create-contact.js';
import type { GetContactUseCase } from '../../application/use-cases/get-contact.js';
import type { GetFakeInboxUseCase } from '../../application/use-cases/get-fake-inbox.js';
import type { GetNotificationUseCase } from '../../application/use-cases/get-notification.js';
import type { ListContactsUseCase } from '../../application/use-cases/list-contacts.js';
import type { ListNotificationsUseCase } from '../../application/use-cases/list-notifications.js';
import type { RetryNotificationUseCase } from '../../application/use-cases/retry-notification.js';
import type { SendNotificationUseCase } from '../../application/use-cases/send-notification.js';
import { ValidationError } from '../../domain/errors.js';
import { errorHandler } from './error-handler.js';

export interface HttpUseCases {
  createContact: CreateContactUseCase;
  listContacts: ListContactsUseCase;
  getContact: GetContactUseCase;
  sendNotification: SendNotificationUseCase;
  listNotifications: ListNotificationsUseCase;
  getNotification: GetNotificationUseCase;
  retryNotification: RetryNotificationUseCase;
  getFakeInbox: GetFakeInboxUseCase;
}

function parsePositiveInt(raw: unknown, fieldName: string): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ValidationError(`${fieldName} deve ser um número inteiro positivo`);
  }
  return parsed;
}

export function createHttpApp(useCases: HttpUseCases): Express {
  const app = express();
  app.use(express.json());

  app.post('/contacts', async (req, res) => {
    const contact = await useCases.createContact.execute(req.body ?? {});
    res.status(201).json(contact);
  });

  app.get('/contacts', async (_req, res) => {
    const contacts = await useCases.listContacts.execute();
    res.json(contacts);
  });

  app.get('/contacts/:id', async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const contact = await useCases.getContact.execute(id);
    res.json(contact);
  });

  app.post('/notifications', async (req, res) => {
    const body = req.body ?? {};
    const contactId = body.contactId
      ? parsePositiveInt(body.contactId, 'contactId')
      : body.contactId;

    const results = await useCases.sendNotification.execute({
      contactId,
      channels: body.channels,
      subject: body.subject,
      message: body.message,
    });
    res.status(201).json(results);
  });

  app.get('/notifications', async (req, res) => {
    const filters: NotificationFilters = {};
    if (req.query.status) filters.status = String(req.query.status).toUpperCase();
    if (req.query.channel) filters.channel = String(req.query.channel);
    if (req.query.contactId) {
      filters.contactId = parsePositiveInt(req.query.contactId, 'contactId');
    }

    const list = await useCases.listNotifications.execute(filters);
    res.json(list);
  });

  app.get('/notifications/:id', async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const notification = await useCases.getNotification.execute(id);
    res.json(notification);
  });

  app.post('/notifications/:id/retry', async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const { notification, delivered } = await useCases.retryNotification.execute(id);
    res.status(delivered ? 200 : 502).json(notification);
  });

  app.get('/fake-inbox/:contactId', (req, res) => {
    const contactId = parsePositiveInt(req.params.contactId, 'contactId');
    res.json(useCases.getFakeInbox.execute(contactId));
  });

  app.use(errorHandler);

  return app;
}
