import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { requestJson } from '../helpers/api.helper';
import { startServer, type RunningServer } from '../helpers/server.helper';

// Etapa 9: a aplicação sobe só com os repositórios em memória — sem Prisma.
// DATABASE_URL aponta para um caminho impossível: se o Prisma fosse usado, falharia.
describe('Etapa 9 — servidor com STORAGE_MODE=memory e canal WhatsApp ativo', () => {
  let server: RunningServer;

  beforeAll(async () => {
    server = await startServer({
      databaseUrl: 'file:/caminho/que/nao/existe/x.db',
      smsFailureRate: 0,
      env: { STORAGE_MODE: 'memory', CHANNELS: 'fake,sms,email,whatsapp' },
    });
  });

  afterAll(async () => {
    await server?.stop();
  });

  it('cria contato, envia por whatsapp e fake e consulta tudo pela API', async () => {
    const contact = await requestJson<any>(server.baseUrl, '/contacts', {
      method: 'POST',
      body: JSON.stringify({ name: 'Ana', phone: '+5551999998888' }),
    });
    expect(contact.status).toBe(201);

    const sent = await requestJson<any[]>(server.baseUrl, '/notifications', {
      method: 'POST',
      body: JSON.stringify({ contactId: contact.body.id, channels: ['whatsapp', 'fake'], message: 'Oi' }),
    });
    expect(sent.status).toBe(201);
    expect(sent.body.map((n) => [n.channel, n.status])).toEqual([
      ['whatsapp', 'SENT'],
      ['fake', 'SENT'],
    ]);

    const list = await requestJson<any[]>(server.baseUrl, '/notifications?channel=whatsapp');
    expect(list.body).toHaveLength(1);

    const inbox = await requestJson<any[]>(server.baseUrl, `/fake-inbox/${contact.body.id}`);
    expect(inbox.body).toHaveLength(1);
  });
});
