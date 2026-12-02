import { parseArgs } from 'node:util';
import type { CreateContactUseCase } from '../../application/use-cases/create-contact.js';
import type { ListContactsUseCase } from '../../application/use-cases/list-contacts.js';
import type { ListNotificationsUseCase } from '../../application/use-cases/list-notifications.js';
import type { RetryNotificationUseCase } from '../../application/use-cases/retry-notification.js';
import type { SendNotificationUseCase } from '../../application/use-cases/send-notification.js';
import { DomainError } from '../../domain/errors.js';

/**
 * Adaptador primário de linha de comando. Traduz argv para a entrada dos
 * MESMOS casos de uso usados pelo HTTP e a saída para JSON no stdout.
 */
export interface CliUseCases {
  createContact: Pick<CreateContactUseCase, 'execute'>;
  listContacts: Pick<ListContactsUseCase, 'execute'>;
  sendNotification: Pick<SendNotificationUseCase, 'execute'>;
  listNotifications: Pick<ListNotificationsUseCase, 'execute'>;
  retryNotification: Pick<RetryNotificationUseCase, 'execute'>;
}

export interface CliIO {
  out: (text: string) => void;
  err: (text: string) => void;
}

const USAGE = `Uso: npm run cli -- <comando> [opções]

Comandos:
  contact:create --name <nome> [--email <email>] [--phone <+55...>] [--opt-out <canal,canal>]
  contact:list
  send --contact <id> --channels <canal,canal> --message <texto> [--subject <assunto>]
  list [--status <status>] [--channel <canal>] [--contact <id>]
  retry --id <id>`;

const csv = (value: string | undefined) =>
  value === undefined ? undefined : value.split(',').map((v) => v.trim()).filter(Boolean);

export async function runCli(argv: string[], useCases: CliUseCases, io: CliIO): Promise<number> {
  const print = (data: unknown) => io.out(JSON.stringify(data, null, 2));

  try {
    const { positionals, values } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        name: { type: 'string' },
        email: { type: 'string' },
        phone: { type: 'string' },
        'opt-out': { type: 'string' },
        contact: { type: 'string' },
        channels: { type: 'string' },
        message: { type: 'string' },
        subject: { type: 'string' },
        status: { type: 'string' },
        channel: { type: 'string' },
        id: { type: 'string' },
      },
    });

    switch (positionals[0]) {
      case 'contact:create':
        print(
          await useCases.createContact.execute({
            name: values.name,
            email: values.email,
            phone: values.phone,
            optOut: csv(values['opt-out']),
          }),
        );
        return 0;

      case 'contact:list':
        print(await useCases.listContacts.execute());
        return 0;

      case 'send':
        print(
          await useCases.sendNotification.execute({
            contactId: values.contact,
            channels: csv(values.channels),
            message: values.message,
            subject: values.subject ?? null,
          }),
        );
        return 0;

      case 'list':
        print(
          await useCases.listNotifications.execute({
            status: values.status?.toUpperCase(),
            channel: values.channel,
            contactId: values.contact ? Number(values.contact) : undefined,
          }),
        );
        return 0;

      case 'retry': {
        const id = Number(values.id);
        if (!Number.isInteger(id) || id <= 0) {
          io.err('erro: --id deve ser um número inteiro positivo');
          return 1;
        }
        const { notification, delivered } = await useCases.retryNotification.execute(id);
        print(notification);
        return delivered ? 0 : 2;
      }

      default:
        io.err(USAGE);
        return positionals[0] ? 1 : 0;
    }
  } catch (err) {
    // Tradução de erros em um só lugar: erros de domínio viram mensagem; o resto é genérico.
    if (err instanceof DomainError) {
      io.err(`erro (${err.name}): ${err.message}`);
    } else if (err instanceof TypeError && 'code' in err && String(err.code).startsWith('ERR_PARSE_ARGS')) {
      io.err(`erro: ${err.message}\n\n${USAGE}`);
    } else {
      io.err('erro interno');
    }
    return 1;
  }
}
