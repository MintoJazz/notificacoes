import nodemailer, { type Transporter } from 'nodemailer';
import type {
  NotificationSender,
  SendMessageInput,
} from '../../application/ports/notification-sender.js';
import type { Channel } from '../../domain/types.js';

export interface NodemailerEmailSenderOptions {
  from?: string;
}

/**
 * Provedor de e-mail real via SMTP (Nodemailer). O transporter é criado de
 * forma preguiçosa por uma fábrica injetada — assim o composition root decide
 * se é Ethereal, Mailtrap ou outro SMTP, e os testes injetam um transporte sem rede.
 */
export class NodemailerEmailSender implements NotificationSender {
  readonly channel: Channel = 'email';
  private readonly from: string;
  private transporter?: Promise<Transporter>;

  constructor(
    private readonly transportFactory: () => Promise<Transporter>,
    options: NodemailerEmailSenderOptions = {},
  ) {
    this.from = options.from ?? 'Notificações <no-reply@notificacoes.local>';
  }

  async send(input: SendMessageInput): Promise<{ providerId: string }> {
    this.transporter ??= this.transportFactory();
    const transporter = await this.transporter;

    const info = await transporter.sendMail({
      from: this.from,
      to: `${input.contact.name} <${input.contact.email}>`,
      subject: input.subject ?? '',
      text: input.message,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`[EMAIL] enviado via SMTP — preview: ${previewUrl}`);
    }

    return { providerId: String(info.messageId) };
  }
}

/** Cria uma conta de teste no Ethereal (https://ethereal.email) e um transporter SMTP para ela. */
export async function createEtherealTransport(): Promise<Transporter> {
  const account = await nodemailer.createTestAccount();
  console.log(`[EMAIL] conta Ethereal criada: ${account.user}`);
  return nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    auth: { user: account.user, pass: account.pass },
  });
}
