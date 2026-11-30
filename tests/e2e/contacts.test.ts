import { describe, expect, inject, it } from 'vitest';
import { requestJson, createContact } from '../helpers/api.helper';

describe('Contatos (HTTP caixa-preta)', () => {
  const baseUrl = inject('baseUrlSmsOk');

  describe('POST /contacts', () => {
    it('cria contato válido com optOut vazio como array e aplica trim no name', async () => {
      const { status, body } = await requestJson(baseUrl, '/contacts', {
        method: 'POST',
        body: JSON.stringify({
          name: '  Ana Silva  ',
          email: 'ana@ifrs.edu.br',
          phone: '+5551999998888',
        }),
      });

      expect(status).toBe(201);
      expect(body).toMatchObject({
        name: 'Ana Silva',
        email: 'ana@ifrs.edu.br',
        phone: '+5551999998888',
        optOut: [],
      });
      expect(typeof body.id).toBe('number');
    });

    it('cria contato com optOut preenchido e retorna como array', async () => {
      const { status, body } = await requestJson(baseUrl, '/contacts', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Beto',
          email: 'beto@ifrs.edu.br',
          optOut: ['sms', 'email'],
        }),
      });

      expect(status).toBe(201);
      expect(body.optOut).toEqual(['sms', 'email']);
      expect(body.phone).toBeNull();
    });

    it('retorna 400 quando name está ausente ou tem menos de 2 caracteres após trim', async () => {
      for (const invalidName of [undefined, '', '   ', 'A', ' A ', 123]) {
        const { status, body } = await requestJson(baseUrl, '/contacts', {
          method: 'POST',
          body: JSON.stringify({ name: invalidName, email: 'a@b.com' }),
        });

        expect(status).toBe(400);
        expect(body).toEqual({ error: 'name é obrigatório (mínimo 2 caracteres)' });
      }
    });

    it('retorna 400 quando email é inválido', async () => {
      const { status, body } = await requestJson(baseUrl, '/contacts', {
        method: 'POST',
        body: JSON.stringify({ name: 'Ana', email: 'email-sem-arroba' }),
      });

      expect(status).toBe(400);
      expect(body).toEqual({ error: 'email inválido' });
    });

    it('retorna 400 quando phone não está no formato E.164', async () => {
      for (const invalidPhone of ['51999998888', '+12345', '+5551999998888123456', '+55-51-99999']) {
        const { status, body } = await requestJson(baseUrl, '/contacts', {
          method: 'POST',
          body: JSON.stringify({ name: 'Ana', phone: invalidPhone }),
        });

        expect(status).toBe(400);
        expect(body).toEqual({ error: 'phone deve estar no formato E.164 (ex.: +5551999998888)' });
      }
    });

    it('retorna 400 quando nem email nem phone são informados', async () => {
      const { status, body } = await requestJson(baseUrl, '/contacts', {
        method: 'POST',
        body: JSON.stringify({ name: 'Ana' }),
      });

      expect(status).toBe(400);
      expect(body).toEqual({ error: 'informe ao menos email ou phone' });
    });

    it('retorna 400 quando optOut não é lista ou contém canal inválido', async () => {
      for (const invalidOptOut of ['sms', ['push'], ['sms', 'whatsapp']]) {
        const { status, body } = await requestJson(baseUrl, '/contacts', {
          method: 'POST',
          body: JSON.stringify({ name: 'Ana', email: 'ana@ifrs.edu.br', optOut: invalidOptOut }),
        });

        expect(status).toBe(400);
        expect(body).toEqual({ error: 'optOut deve ser uma lista com: fake, sms, email' });
      }
    });
  });

  describe('GET /contacts e GET /contacts/:id', () => {
    it('lista contatos ordenados por id ascendente com optOut como array', async () => {
      const c1 = await createContact(baseUrl, { name: 'Primeiro', optOut: ['sms'] });
      const c2 = await createContact(baseUrl, { name: 'Segundo', optOut: [] });

      const { status, body } = await requestJson<any[]>(baseUrl, '/contacts');

      expect(status).toBe(200);
      const ids = body.map((c) => c.id);
      expect(ids).toEqual([...ids].sort((a, b) => a - b));

      const found1 = body.find((c) => c.id === c1.id);
      const found2 = body.find((c) => c.id === c2.id);
      expect(found1.optOut).toEqual(['sms']);
      expect(found2.optOut).toEqual([]);
    });

    it('retorna detalhe de um contato existente', async () => {
      const created = await createContact(baseUrl, { name: 'Detalhe', optOut: ['email'] });

      const { status, body } = await requestJson(baseUrl, `/contacts/${created.id}`);

      expect(status).toBe(200);
      expect(body).toMatchObject({
        id: created.id,
        name: 'Detalhe',
        optOut: ['email'],
      });
    });

    it('retorna 404 para contato inexistente', async () => {
      const { status, body } = await requestJson(baseUrl, '/contacts/999999');

      expect(status).toBe(404);
      expect(body).toEqual({ error: 'contato não encontrado' });
    });
  });
});