import { describe, expect, it, vi } from 'vitest';
import { runCli } from '../../../src/adapters/cli/cli.js';
import { createContainer } from '../../../src/main.js';

async function makeCli() {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const container = await createContainer({
    port: 0,
    smsFailureRate: 0,
    storageMode: 'memory',
    channels: ['fake', 'sms', 'email', 'whatsapp'],
  });
  const out: string[] = [];
  const err: string[] = [];
  const run = (...argv: string[]) =>
    runCli(argv, container.useCases, { out: (t) => out.push(t), err: (t) => err.push(t) });
  return { run, out, err, container };
}

describe('Adaptador primário CLI (reusa os mesmos casos de uso do HTTP)', () => {
  it('cria contato, envia por fake e whatsapp e lista as notificações', async () => {
    const { run, out } = await makeCli();

    expect(await run('contact:create', '--name', 'Ana', '--phone', '+5551999998888')).toBe(0);
    const contact = JSON.parse(out.pop()!);
    expect(contact).toMatchObject({ id: 1, name: 'Ana', optOut: [] });

    expect(
      await run('send', '--contact', '1', '--channels', 'fake,whatsapp', '--message', 'Olá'),
    ).toBe(0);
    const sent = JSON.parse(out.pop()!);
    expect(sent.map((n: { channel: string; status: string }) => [n.channel, n.status])).toEqual([
      ['fake', 'SENT'],
      ['whatsapp', 'SENT'],
    ]);

    expect(await run('list', '--channel', 'whatsapp')).toBe(0);
    expect(JSON.parse(out.pop()!)).toHaveLength(1);
  });

  it('traduz erros de domínio para stderr com exit code 1', async () => {
    const { run, err } = await makeCli();
    expect(await run('send', '--contact', '99', '--channels', 'fake', '--message', 'x')).toBe(1);
    expect(err.pop()).toBe('erro (NotFoundError): contato não encontrado');

    expect(await run('contact:create', '--name', 'A')).toBe(1);
    expect(err.pop()).toBe('erro (ValidationError): name é obrigatório (mínimo 2 caracteres)');
  });

  it('mostra uso para comando desconhecido e opção inválida', async () => {
    const { run, err } = await makeCli();
    expect(await run('voar')).toBe(1);
    expect(err.pop()).toContain('Uso: npm run cli');
    expect(await run('list', '--nao-existe')).toBe(1);
    expect(err.pop()).toContain('Uso: npm run cli');
  });
});
