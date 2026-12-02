import nodemailer from 'nodemailer';
import { describe, expect, it } from 'vitest';
import { NodemailerEmailSender } from '../../../src/adapters/senders/nodemailer-email.sender.js';
import type { Contact } from '../../../src/domain/contact.js';

const contact: Contact = {
  id: 1,
  name: 'Ana',
  email: 'ana@ifrs.edu.br',
  phone: null,
  optOut: [],
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

describe('NodemailerEmailSender (e-mail real, testado sem rede)', () => {
  it('monta o e-mail a partir do contato e devolve o messageId como providerId', async () => {
    let created = 0;
    const transport = nodemailer.createTransport({ jsonTransport: true });
    const sender = new NodemailerEmailSender(async () => {
      created++;
      return transport;
    });

    const first = await sender.send({ contact, subject: 'Aviso', message: 'Olá!' });
    await sender.send({ contact, subject: 'Outro', message: 'De novo' });

    expect(first.providerId).toMatch(/^<.+>$/);
    expect(created).toBe(1);
  });

  it('propaga a falha do SMTP para virar FAILED no caso de uso', async () => {
    const sender = new NodemailerEmailSender(async () => {
      throw new Error('SMTP indisponível');
    });
    await expect(sender.send({ contact, subject: 'x', message: 'y' })).rejects.toThrow(
      'SMTP indisponível',
    );
  });
});
