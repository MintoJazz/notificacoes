import 'dotenv/config';
import { createHttpApp, type HttpUseCases } from './adapters/http/app.js';
import { InMemoryContactRepository } from './adapters/persistence/memory/in-memory-contact.repository.js';
import { InMemoryFakeInbox } from './adapters/persistence/memory/in-memory-fake-inbox.js';
import { InMemoryNotificationRepository } from './adapters/persistence/memory/in-memory-notification.repository.js';
import { EmailNotificationSender } from './adapters/senders/email-notification.sender.js';
import {
  createEtherealTransport,
  NodemailerEmailSender,
} from './adapters/senders/nodemailer-email.sender.js';
import { FakeNotificationSender } from './adapters/senders/fake-notification.sender.js';
import { SmsNotificationSender } from './adapters/senders/sms-notification.sender.js';
import { WhatsAppNotificationSender } from './adapters/senders/whatsapp-notification.sender.js';
import { CryptoIdGenerator } from './adapters/system/crypto-id-generator.js';
import { SystemClock } from './adapters/system/system-clock.js';
import type { ContactRepository } from './application/ports/contact-repository.js';
import type { NotificationRepository } from './application/ports/notification-repository.js';
import type { Clock } from './application/ports/clock.js';
import type { FakeInbox } from './application/ports/fake-inbox.js';
import type { IdGenerator } from './application/ports/id-generator.js';
import type { NotificationSender } from './application/ports/notification-sender.js';
import { NotificationDeliverer } from './application/services/notification-deliverer.js';
import { CreateContactUseCase } from './application/use-cases/create-contact.js';
import { GetContactUseCase } from './application/use-cases/get-contact.js';
import { GetFakeInboxUseCase } from './application/use-cases/get-fake-inbox.js';
import { GetNotificationUseCase } from './application/use-cases/get-notification.js';
import { ListContactsUseCase } from './application/use-cases/list-contacts.js';
import { ListNotificationsUseCase } from './application/use-cases/list-notifications.js';
import { RetryNotificationUseCase } from './application/use-cases/retry-notification.js';
import { SendNotificationUseCase } from './application/use-cases/send-notification.js';
import {
  EmailChannelPolicy,
  FakeChannelPolicy,
  SmsChannelPolicy,
  type ChannelPolicy,
} from './domain/policies/channel.policy.js';
import { WhatsAppChannelPolicy } from './domain/policies/whatsapp-channel.policy.js';
import type { Channel } from './domain/types.js';

export interface AppConfig {
  port: number;
  smsFailureRate: number;
  storageMode: 'prisma' | 'memory';
  databaseUrl?: string;
  /** Provedor do canal email: "console" (simulado, padrão) ou "ethereal" (SMTP real de teste). */
  emailProvider?: 'console' | 'ethereal';
  /** Canais ativos, na ordem em que aparecem nas mensagens de erro. */
  channels?: Channel[];
}

/** Dependências compartilhadas que as fábricas de canal podem usar. */
interface ChannelDeps {
  config: AppConfig;
  clock: Clock;
  idGenerator: IdGenerator;
  fakeInbox: FakeInbox;
}

interface ChannelModule {
  policy: ChannelPolicy;
  sender: NotificationSender;
}

/**
 * Catálogo de canais conhecidos pela aplicação. Adicionar um canal novo é
 * adicionar uma entrada aqui (policy + sender) — domínio e casos de uso não mudam.
 */
const CHANNEL_CATALOG: Record<string, (deps: ChannelDeps) => ChannelModule> = {
  fake: ({ fakeInbox, idGenerator, clock }) => ({
    policy: new FakeChannelPolicy(),
    sender: new FakeNotificationSender(fakeInbox, idGenerator, clock),
  }),
  sms: ({ idGenerator, config }) => ({
    policy: new SmsChannelPolicy(),
    sender: new SmsNotificationSender(idGenerator, { failureRate: config.smsFailureRate }),
  }),
  email: ({ idGenerator, config }) => ({
    policy: new EmailChannelPolicy(),
    sender:
      config.emailProvider === 'ethereal'
        ? new NodemailerEmailSender(createEtherealTransport)
        : new EmailNotificationSender(idGenerator),
  }),
  whatsapp: ({ idGenerator }) => ({
    policy: new WhatsAppChannelPolicy(),
    sender: new WhatsAppNotificationSender(idGenerator),
  }),
};

const DEFAULT_CHANNELS: Channel[] = ['fake', 'sms', 'email'];

export interface AppContainer {
  useCases: HttpUseCases;
  close: () => Promise<void>;
}

export function loadConfig(): AppConfig {
  const port = process.env.PORT ? Number(process.env.PORT) : 3007;
  const smsFailureRate = process.env.SMS_FAILURE_RATE
    ? Number(process.env.SMS_FAILURE_RATE)
    : 0.2;
  const storageMode = process.env.STORAGE_MODE === 'memory' ? 'memory' : 'prisma';
  const databaseUrl = process.env.DATABASE_URL;
  const emailProvider = process.env.EMAIL_PROVIDER === 'ethereal' ? 'ethereal' : 'console';
  const channels = process.env.CHANNELS
    ? process.env.CHANNELS.split(',').map((c) => c.trim()).filter(Boolean)
    : DEFAULT_CHANNELS;

  if (storageMode === 'prisma' && !databaseUrl) {
    throw new Error('DATABASE_URL não definida');
  }

  return { port, smsFailureRate, storageMode, databaseUrl, emailProvider, channels };
}

export async function createContainer(config: AppConfig): Promise<AppContainer> {
  const clock = new SystemClock();
  const idGenerator = new CryptoIdGenerator();
  const fakeInbox = new InMemoryFakeInbox();

  let contactRepo: ContactRepository;
  let notificationRepo: NotificationRepository;
  let close = async () => {};

  if (config.storageMode === 'memory') {
    contactRepo = new InMemoryContactRepository(clock);
    notificationRepo = new InMemoryNotificationRepository(contactRepo, clock);
  } else {
    // Import dinâmico: no modo memória o Prisma nem chega a ser carregado.
    const [{ PrismaClient }, { PrismaBetterSqlite3 }, { PrismaContactRepository }, { PrismaNotificationRepository }] =
      await Promise.all([
        import('@prisma/client'),
        import('@prisma/adapter-better-sqlite3'),
        import('./adapters/persistence/prisma/prisma-contact.repository.js'),
        import('./adapters/persistence/prisma/prisma-notification.repository.js'),
      ]);
    const prisma = new PrismaClient({
      adapter: new PrismaBetterSqlite3({ url: config.databaseUrl! }),
    });
    contactRepo = new PrismaContactRepository(prisma);
    notificationRepo = new PrismaNotificationRepository(prisma);
    close = async () => {
      await prisma.$disconnect();
    };
  }

  const channels = config.channels ?? DEFAULT_CHANNELS;
  const policies = new Map<Channel, ChannelPolicy>();
  const senders = new Map<Channel, NotificationSender>();
  for (const name of channels) {
    const factory = CHANNEL_CATALOG[name];
    if (!factory) {
      throw new Error(
        `canal "${name}" não existe no catálogo (disponíveis: ${Object.keys(CHANNEL_CATALOG).join(', ')})`,
      );
    }
    const { policy, sender } = factory({ config, clock, idGenerator, fakeInbox });
    policies.set(name, policy);
    senders.set(name, sender);
  }

  const deliverer = new NotificationDeliverer(policies, senders, notificationRepo, clock);

  const useCases: HttpUseCases = {
    createContact: new CreateContactUseCase(contactRepo, channels),
    listContacts: new ListContactsUseCase(contactRepo),
    getContact: new GetContactUseCase(contactRepo),
    sendNotification: new SendNotificationUseCase(contactRepo, notificationRepo, deliverer, clock),
    listNotifications: new ListNotificationsUseCase(notificationRepo),
    getNotification: new GetNotificationUseCase(notificationRepo),
    retryNotification: new RetryNotificationUseCase(notificationRepo, deliverer),
    getFakeInbox: new GetFakeInboxUseCase(fakeInbox),
  };

  return { useCases, close };
}

export async function startServer() {
  const config = loadConfig();
  const container = await createContainer(config);
  const app = createHttpApp(container.useCases);

  const server = app.listen(config.port, () => {
    console.log(
      `Aula 07 - notificações rodando em http://localhost:${config.port} (storage=${config.storageMode})`,
    );
  });

  const shutdown = async () => {
    server.close();
    await container.close();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  return { server, container };
}
