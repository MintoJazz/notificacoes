import type { NextFunction, Request, Response } from 'express';
import {
  ChannelPolicyError,
  ConflictError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from '../../domain/errors.js';

function isJsonSyntaxError(err: unknown): boolean {
  return (
    err instanceof SyntaxError &&
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as { status?: number }).status === 400
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (isJsonSyntaxError(err)) {
    res.status(400).json({ error: 'JSON inválido' });
    return;
  }

  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }

  if (err instanceof NotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }

  if (err instanceof ConflictError) {
    res.status(409).json({ error: err.message });
    return;
  }

  if (err instanceof ChannelPolicyError) {
    res.status(422).json({ error: err.message });
    return;
  }

  if (err instanceof RateLimitError) {
    res.status(429).json({ error: err.message });
    return;
  }

  console.error('[HTTP] Erro interno não tratado:', err);
  res.status(500).json({ error: 'erro interno do servidor' });
}
