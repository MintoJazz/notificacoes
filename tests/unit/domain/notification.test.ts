import { describe, expect, it } from 'vitest';
import { ConflictError } from '../../../src/domain/errors.js';
import {
  assertCanRetry,
  markAsFailed,
  markAsSent,
  type Notification,
} from '../../../src/domain/notification.js';

function makeNotification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: 1,
    contactId: 10,
    channel: 'sms',
    subject: null,
    message: 'Olá',
    status: 'PENDING',
    attempts: 0,
    lastError: null,
    providerId: null,
    createdAt: new Date('2026-11-30T10:00:00Z'),
    sentAt: null,
    ...overrides,
  };
}

describe('Notification (transições de estado e invariantes)', () => {
  it('markAsSent muda status para SENT, incrementa attempts, grava providerId/sentAt e limpa lastError', () => {
    const sentAt = new Date('2026-11-30T10:01:00Z');
    const prev = makeNotification({ status: 'FAILED', attempts: 1, lastError: 'timeout' });

    const next = markAsSent(prev, 'sms-12345678', sentAt);

    expect(next).toEqual({
      ...prev,
      status: 'SENT',
      attempts: 2,
      providerId: 'sms-12345678',
      sentAt,
      lastError: null,
    });
    expect(prev.status).toBe('FAILED');
  });

  it('markAsFailed muda status para FAILED, incrementa attempts e registra lastError', () => {
    const prev = makeNotification({ status: 'PENDING', attempts: 0 });

    const next = markAsFailed(prev, 'operadora de SMS indisponível');

    expect(next).toEqual({
      ...prev,
      status: 'FAILED',
      attempts: 1,
      lastError: 'operadora de SMS indisponível',
    });
  });

  it('bloqueia retry e novas transições quando já enviada ou ao atingir 3 tentativas', () => {
    const alreadySent = makeNotification({ status: 'SENT', attempts: 1 });
    expect(() => assertCanRetry(alreadySent)).toThrow(ConflictError);
    expect(() => markAsSent(alreadySent, 'id', new Date())).toThrow(ConflictError);
    expect(() => markAsFailed(alreadySent, 'erro')).toThrow(ConflictError);

    const maxAttempts = makeNotification({ status: 'FAILED', attempts: 3 });
    expect(() => assertCanRetry(maxAttempts)).toThrow(ConflictError);
    expect(() => markAsSent(maxAttempts, 'id', new Date())).toThrow(ConflictError);
    expect(() => markAsFailed(maxAttempts, 'erro')).toThrow(ConflictError);
  });
});
