import { describe, expect, inject, it } from 'vitest';
import { requestJson, createContact } from '../helpers/api.helper';
import { createTempDatabase, startServer } from '../helpers/server.helper';

describe('POST /notifications/:id/retry (HTTP caixa-preta)', () => {
  const baseUrlOk = inject('baseUrlSmsOk');
  const baseUrlFail = inject('baseUrlSmsFail');

  it('retorna 404 para notificação inexistente', async () => {
    const { status, body } = await requestJson(baseUrlOk, '/notifications/999999/retry', {
      method: 'POST',
    });

    expect(status).toBe(404);
    expect(body).toEqual({ error: 'notificação não encontrada' });
  });

  it('retorna 409 quando a notificação já foi enviada', async () => {
    const contact = await createContact(baseUrlOk);
    const sent = await requestJson<any[]>(baseUrlOk, '/notifications', {
      method: 'POST',
      body: JSON.stringify({
        contactId: contact.id,
        channels: ['fake'],
        message: 'Já foi',
      }),
    });

    const { status, body } = await requestJson(baseUrlOk, `/notifications/${sent.body[0].id}/retry`, {
      method: 'POST',
    });

    expect(status).toBe(409);
    expect(body).toEqual({ error: 'notificação já foi enviada' });
  });

  it('retorna 422 quando contato tem opt-out do canal', async () => {
    const contact = await createContact(baseUrlOk, { optOut: ['sms'] });
    const created = await requestJson<any[]>(baseUrlOk, '/notifications', {
      method: 'POST',
      body: JSON.stringify({
        contactId: contact.id,
        channels: ['sms'],
        message: 'Bloqueado por opt-out',
      }),
    });

    const { status, body } = await requestJson(baseUrlOk, `/notifications/${created.body[0].id}/retry`, {
      method: 'POST',
    });

    expect(status).toBe(422);
    expect(body).toEqual({ error: 'contato optou por não receber sms' });
  });

  it('retorna 502 quando provedor falha novamente e 409 após 3 tentativas', async () => {
    const contact = await createContact(baseUrlFail);

    // Tentativa 1 (envio inicial)
    const created = await requestJson<any[]>(baseUrlFail, '/notifications', {
      method: 'POST',
      body: JSON.stringify({
        contactId: contact.id,
        channels: ['sms'],
        message: 'Falha persistente',
      }),
    });
    const id = created.body[0].id;
    expect(created.body[0]).toMatchObject({ status: 'FAILED', attempts: 1 });

    // Tentativa 2 (retry -> 502)
    const retry2 = await requestJson(baseUrlFail, `/notifications/${id}/retry`, { method: 'POST' });
    expect(retry2.status).toBe(502);
    expect(retry2.body).toMatchObject({
      id,
      status: 'FAILED',
      attempts: 2,
      lastError: 'operadora de SMS indisponível',
    });

    // Tentativa 3 (retry -> 502)
    const retry3 = await requestJson(baseUrlFail, `/notifications/${id}/retry`, { method: 'POST' });
    expect(retry3.status).toBe(502);
    expect(retry3.body).toMatchObject({
      id,
      status: 'FAILED',
      attempts: 3,
      lastError: 'operadora de SMS indisponível',
    });

    // Tentativa 4 (bloqueada -> 409)
    const retry4 = await requestJson(baseUrlFail, `/notifications/${id}/retry`, { method: 'POST' });
    expect(retry4.status).toBe(409);
    expect(retry4.body).toEqual({ error: 'número máximo de tentativas (3) atingido' });
  });

  it('retorna 200 e marca como SENT quando provedor se recupera no retry', async () => {
    const db = createTempDatabase('notificacoes-retry-recovery-');
    try {
      const failingServer = await startServer({ databaseUrl: db.databaseUrl, smsFailureRate: 1 });
      let notificationId: number;
      try {
        const contact = await createContact(failingServer.baseUrl);
        const created = await requestJson<any[]>(failingServer.baseUrl, '/notifications', {
          method: 'POST',
          body: JSON.stringify({
            contactId: contact.id,
            channels: ['sms'],
            message: 'Vai passar no retry',
          }),
        });
        expect(created.status).toBe(201);
        expect(created.body[0]).toMatchObject({ status: 'FAILED', attempts: 1 });
        notificationId = created.body[0].id;
      } finally {
        await failingServer.stop();
      }

      const recoveredServer = await startServer({ databaseUrl: db.databaseUrl, smsFailureRate: 0 });
      try {
        const retried = await requestJson(
          recoveredServer.baseUrl,
          `/notifications/${notificationId}/retry`,
          { method: 'POST' },
        );
        expect(retried.status).toBe(200);
        expect(retried.body).toMatchObject({
          id: notificationId,
          status: 'SENT',
          attempts: 2,
          lastError: null,
        });
        expect(retried.body.providerId).toMatch(/^sms-/);
        expect(retried.body.sentAt).toBeTruthy();
      } finally {
        await recoveredServer.stop();
      }
    } finally {
      db.cleanup();
    }
  });
});

describe('divergências do original', () => {
  const baseUrlOk = inject('baseUrlSmsOk');

  it('retry de e-mail criado sem subject consegue enviar (200) porque o retry não valida subject', async () => {
    const contact = await createContact(baseUrlOk);
    const created = await requestJson<any[]>(baseUrlOk, '/notifications', {
      method: 'POST',
      body: JSON.stringify({
        contactId: contact.id,
        channels: ['email'],
        message: 'Sem assunto',
      }),
    });
    expect(created.body[0]).toMatchObject({ status: 'FAILED', attempts: 0, lastError: 'email exige subject' });

    const retried = await requestJson(baseUrlOk, `/notifications/${created.body[0].id}/retry`, {
      method: 'POST',
    });
    expect(retried.status).toBe(200);
    expect(retried.body).toMatchObject({ status: 'SENT', attempts: 1, lastError: null });
  });

  it('retry de SMS com mais de 160 caracteres consegue enviar (200) porque o retry não valida tamanho', async () => {
    const contact = await createContact(baseUrlOk);
    const created = await requestJson<any[]>(baseUrlOk, '/notifications', {
      method: 'POST',
      body: JSON.stringify({
        contactId: contact.id,
        channels: ['sms'],
        message: 'x'.repeat(161),
      }),
    });
    expect(created.body[0]).toMatchObject({
      status: 'FAILED',
      attempts: 0,
      lastError: 'mensagem de SMS não pode passar de 160 caracteres',
    });

    const retried = await requestJson(baseUrlOk, `/notifications/${created.body[0].id}/retry`, {
      method: 'POST',
    });
    expect(retried.status).toBe(200);
    expect(retried.body).toMatchObject({ status: 'SENT', attempts: 1, lastError: null });
  });

  it('rate limit conta channels.length antes da deduplicação via Set', async () => {
    const contact = await createContact(baseUrlOk);
    const res = await requestJson(baseUrlOk, '/notifications', {
      method: 'POST',
      body: JSON.stringify({
        contactId: contact.id,
        channels: ['fake', 'fake', 'fake', 'fake', 'fake', 'fake'],
        message: '6 canais repetidos',
      }),
    });

    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: 'limite de 5 notificações por minuto para este contato' });
  });

  it('GET /notifications/:id retorna contact.optOut como string crua em vez de array', async () => {
    const contact = await createContact(baseUrlOk, { optOut: ['sms'] });
    const created = await requestJson<any[]>(baseUrlOk, '/notifications', {
      method: 'POST',
      body: JSON.stringify({
        contactId: contact.id,
        channels: ['fake'],
        message: 'Checando formato do contact',
      }),
    });

    const detail = await requestJson(baseUrlOk, `/notifications/${created.body[0].id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.contact.optOut).toBe('sms');
  });
});