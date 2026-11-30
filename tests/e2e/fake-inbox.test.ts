import { describe, expect, inject, it } from 'vitest';
import { createContact, requestJson } from '../helpers/api.helper';

describe('GET /fake-inbox/:contactId (HTTP caixa-preta)', () => {
  const baseUrl = inject('baseUrlSmsOk');

  it('retorna mensagens enviadas pelo canal fake para o contato', async () => {
    const contact = await createContact(baseUrl);

    await requestJson(baseUrl, '/notifications', {
      method: 'POST',
      body: JSON.stringify({
        contactId: contact.id,
        channels: ['fake'],
        subject: 'Aviso',
        message: 'Olá da fake inbox',
      }),
    });

    const { status, body } = await requestJson<any[]>(baseUrl, `/fake-inbox/${contact.id}`);

    expect(status).toBe(200);
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({
      contactId: contact.id,
      subject: 'Aviso',
      message: 'Olá da fake inbox',
    });
    expect(body[0].id).toMatch(/^fake-/);
    expect(body[0].receivedAt).toBeTruthy();
  });

  it('retorna lista vazia para contato inexistente', async () => {
    const { status, body } = await requestJson(baseUrl, '/fake-inbox/999999');

    expect(status).toBe(200);
    expect(body).toEqual([]);
  });
});