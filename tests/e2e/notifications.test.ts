import { describe, expect, inject, it } from 'vitest';
import { requestJson, createContact } from '../helpers/api.helper';

describe('Notificações (HTTP caixa-preta)', () => {
  const baseUrlOk = inject('baseUrlSmsOk');
  const baseUrlFail = inject('baseUrlSmsFail');

  describe('POST /notifications — validações de entrada e lookup', () => {
    it('retorna 400 quando contactId, channels ou message estão ausentes/inválidos', async () => {
      const payloads = [
        {},
        { contactId: 1, channels: [], message: 'oi' },
        { contactId: 1, channels: 'sms', message: 'oi' },
        { contactId: 1, channels: ['fake'] },
        { channels: ['fake'], message: 'oi' },
      ];

      for (const payload of payloads) {
        const { status, body } = await requestJson(baseUrlOk, '/notifications', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        expect(status).toBe(400);
        expect(body).toEqual({ error: 'contactId, channels (lista) e message são obrigatórios' });
      }
    });

    it('retorna 400 para canal desconhecido', async () => {
      const contact = await createContact(baseUrlOk);

      const { status, body } = await requestJson(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['fake', 'push'],
          message: 'Olá',
        }),
      });

      expect(status).toBe(400);
      expect(body).toEqual({ error: 'canal desconhecido: push' });
    });

    it('retorna 404 quando contato não existe', async () => {
      const { status, body } = await requestJson(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: 999999,
          channels: ['fake'],
          message: 'Olá',
        }),
      });

      expect(status).toBe(404);
      expect(body).toEqual({ error: 'contato não encontrado' });
    });
  });

  describe('POST /notifications — envio com sucesso e deduplicação', () => {
    it('envia nos 3 canais retornando 201 com SENT e providerId', async () => {
      const contact = await createContact(baseUrlOk);

      const { status, body } = await requestJson<any[]>(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['fake', 'sms', 'email'],
          subject: 'Matrícula',
          message: 'Sua matrícula foi confirmada',
        }),
      });

      expect(status).toBe(201);
      expect(body).toHaveLength(3);

      const byChannel = Object.fromEntries(body.map((n) => [n.channel, n]));

      expect(byChannel.fake).toMatchObject({ status: 'SENT', attempts: 1, lastError: null });
      expect(byChannel.fake.providerId).toMatch(/^fake-/);
      expect(byChannel.fake.sentAt).toBeTruthy();

      expect(byChannel.sms).toMatchObject({ status: 'SENT', attempts: 1, lastError: null });
      expect(byChannel.sms.providerId).toMatch(/^sms-[a-f0-9-]{8}$/i);
      expect(byChannel.sms.sentAt).toBeTruthy();

      expect(byChannel.email).toMatchObject({ status: 'SENT', attempts: 1, lastError: null });
      expect(byChannel.email.providerId).toMatch(/^<.+@notificacoes\.local>$/);
      expect(byChannel.email.sentAt).toBeTruthy();
    });

    it('deduplica canais repetidos no mesmo envio', async () => {
      const contact = await createContact(baseUrlOk);

      const { status, body } = await requestJson<any[]>(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['fake', 'fake', 'fake'],
          message: 'Sem duplicar',
        }),
      });

      expect(status).toBe(201);
      expect(body).toHaveLength(1);
      expect(body[0]).toMatchObject({ channel: 'fake', status: 'SENT', attempts: 1 });
    });
  });

  describe('POST /notifications — regras por canal e falha de provedor', () => {
    it('registra FAILED (attempts 0) quando contato tem opt-out do canal', async () => {
      const contact = await createContact(baseUrlOk, { optOut: ['sms'] });

      const { status, body } = await requestJson<any[]>(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['sms'],
          message: 'Oi',
        }),
      });

      expect(status).toBe(201);
      expect(body[0]).toMatchObject({
        status: 'FAILED',
        attempts: 0,
        lastError: 'contato optou por não receber sms',
        providerId: null,
        sentAt: null,
      });
    });

    it('registra FAILED (attempts 0) para SMS quando contato não possui telefone', async () => {
      const contact = await createContact(baseUrlOk, { phone: undefined });

      const { status, body } = await requestJson<any[]>(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['sms'],
          message: 'Oi',
        }),
      });

      expect(status).toBe(201);
      expect(body[0]).toMatchObject({
        status: 'FAILED',
        attempts: 0,
        lastError: 'contato não possui telefone',
      });
    });

    it('registra FAILED (attempts 0) para SMS com mais de 160 caracteres', async () => {
      const contact = await createContact(baseUrlOk);

      const { status, body } = await requestJson<any[]>(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['sms'],
          message: 'a'.repeat(161),
        }),
      });

      expect(status).toBe(201);
      expect(body[0]).toMatchObject({
        status: 'FAILED',
        attempts: 0,
        lastError: 'mensagem de SMS não pode passar de 160 caracteres',
      });
    });

    it('registra FAILED (attempts 0) para email quando contato não possui email', async () => {
      const contact = await createContact(baseUrlOk, { email: undefined });

      const { status, body } = await requestJson<any[]>(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['email'],
          subject: 'Assunto',
          message: 'Oi',
        }),
      });

      expect(status).toBe(201);
      expect(body[0]).toMatchObject({
        status: 'FAILED',
        attempts: 0,
        lastError: 'contato não possui email',
      });
    });

    it('registra FAILED (attempts 0) para email sem subject', async () => {
      const contact = await createContact(baseUrlOk);

      const { status, body } = await requestJson<any[]>(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['email'],
          message: 'Sem assunto',
        }),
      });

      expect(status).toBe(201);
      expect(body[0]).toMatchObject({
        status: 'FAILED',
        attempts: 0,
        lastError: 'email exige subject',
      });
    });

    it('registra FAILED (attempts 1) quando provedor de SMS falha', async () => {
      const contact = await createContact(baseUrlFail);

      const { status, body } = await requestJson<any[]>(baseUrlFail, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['sms'],
          message: 'Vai falhar na operadora',
        }),
      });

      expect(status).toBe(201);
      expect(body[0]).toMatchObject({
        status: 'FAILED',
        attempts: 1,
        lastError: 'operadora de SMS indisponível',
        providerId: null,
        sentAt: null,
      });
    });
  });

  describe('POST /notifications — rate limit', () => {
    it('retorna 429 ao ultrapassar 5 notificações por minuto para o mesmo contato', async () => {
      const contact = await createContact(baseUrlOk);

      for (let i = 0; i < 5; i++) {
        const res = await requestJson(baseUrlOk, '/notifications', {
          method: 'POST',
          body: JSON.stringify({
            contactId: contact.id,
            channels: ['fake'],
            message: `Msg ${i + 1}`,
          }),
        });
        expect(res.status).toBe(201);
      }

      const blocked = await requestJson(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['fake'],
          message: 'Msg 6',
        }),
      });

      expect(blocked.status).toBe(429);
      expect(blocked.body).toEqual({ error: 'limite de 5 notificações por minuto para este contato' });
    });
  });

  describe('GET /notifications e GET /notifications/:id', () => {
    it('filtra por status (minúsculo), channel e contactId ordenando por id desc', async () => {
      const contact = await createContact(baseUrlOk, { optOut: ['sms'] });

      await requestJson(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['fake', 'sms'],
          message: 'Teste filtros',
        }),
      });

      const failedOnly = await requestJson<any[]>(
        baseUrlOk,
        `/notifications?status=failed&contactId=${contact.id}`,
      );
      expect(failedOnly.status).toBe(200);
      expect(failedOnly.body).toHaveLength(1);
      expect(failedOnly.body[0]).toMatchObject({ channel: 'sms', status: 'FAILED', contactId: contact.id });

      const fakeOnly = await requestJson<any[]>(
        baseUrlOk,
        `/notifications?channel=fake&contactId=${contact.id}`,
      );
      expect(fakeOnly.status).toBe(200);
      expect(fakeOnly.body).toHaveLength(1);
      expect(fakeOnly.body[0]).toMatchObject({ channel: 'fake', status: 'SENT', contactId: contact.id });

      const allForContact = await requestJson<any[]>(
        baseUrlOk,
        `/notifications?contactId=${contact.id}`,
      );
      expect(allForContact.body).toHaveLength(2);
      expect(allForContact.body[0].id).toBeGreaterThan(allForContact.body[1].id);
    });

    it('retorna detalhe da notificação com contact embutido', async () => {
      const contact = await createContact(baseUrlOk, { name: 'Clara' });

      const created = await requestJson<any[]>(baseUrlOk, '/notifications', {
        method: 'POST',
        body: JSON.stringify({
          contactId: contact.id,
          channels: ['fake'],
          message: 'Detalhe',
        }),
      });
      const notificationId = created.body[0].id;

      const { status, body } = await requestJson(baseUrlOk, `/notifications/${notificationId}`);

      expect(status).toBe(200);
      expect(body.id).toBe(notificationId);
      expect(body.contact).toMatchObject({ id: contact.id, name: 'Clara' });
    });

    it('retorna 404 para notificação inexistente', async () => {
      const { status, body } = await requestJson(baseUrlOk, '/notifications/999999');

      expect(status).toBe(404);
      expect(body).toEqual({ error: 'notificação não encontrada' });
    });
  });
});