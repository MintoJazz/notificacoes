import type { TestProject } from 'vitest/node';
import { createTempDatabase, startServer } from '../helpers/server.helper';

declare module 'vitest' {
  export interface ProvidedContext {
    baseUrlSmsOk: string;
    baseUrlSmsFail: string;
  }
}

export default async function globalSetup(project: TestProject) {
  const dbOk = createTempDatabase('notificacoes-sms-ok-');
  const dbFail = createTempDatabase('notificacoes-sms-fail-');

  const serverOk = await startServer({ databaseUrl: dbOk.databaseUrl, smsFailureRate: 0 });
  const serverFail = await startServer({ databaseUrl: dbFail.databaseUrl, smsFailureRate: 1 });

  project.provide('baseUrlSmsOk', serverOk.baseUrl);
  project.provide('baseUrlSmsFail', serverFail.baseUrl);

  return async () => {
    await Promise.all([serverOk.stop(), serverFail.stop()]);
    dbOk.cleanup();
    dbFail.cleanup();
  };
}