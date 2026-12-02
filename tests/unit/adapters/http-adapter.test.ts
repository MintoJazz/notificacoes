import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHttpApp } from '../../../src/adapters/http/app.js';
import { createContainer } from '../../../src/main.js';

describe('Adaptador HTTP (validação de borda e tratamento de erros internos)', () => {
  let server: Server;
  let baseUrl: string;
  let container: Awaited<ReturnType<typeof createContainer>>;

  beforeAll(async () => {
    container = await createContainer({
      port: 0,
      smsFailureRate: 0,
      storageMode: 'memory',
    });
    const app = createHttpApp({
      ...container.useCases,
      listContacts: {
        execute: async () => {
          throw new Error('PrismaClientKnownRequestError: SQLITE_CORRUPT secret path');
        },
      } as any,
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await container.close();
  });

  it('retorna 400 para :id não numérico sem deixar vazar erro do Prisma', async () => {
    const res = await fetch(`${baseUrl}/contacts/abc`);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toEqual({ error: 'id deve ser um número inteiro positivo' });
  });

  it('retorna 400 para JSON malformado', async () => {
    const res = await fetch(`${baseUrl}/contacts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name": ',
    });
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toEqual({ error: 'JSON inválido' });
  });

  it('retorna 500 genérico sem vazar mensagem interna nem stack trace em erro inesperado', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await fetch(`${baseUrl}/contacts`);
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: 'erro interno do servidor' });
    expect(JSON.stringify(body)).not.toContain('Prisma');
    expect(JSON.stringify(body)).not.toContain('SQLITE');
    expect(errSpy).toHaveBeenCalled();
  });
});
