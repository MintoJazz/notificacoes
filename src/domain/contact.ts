import { ValidationError } from './errors.js';
import type { Channel } from './types.js';

export interface Contact {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  optOut: Channel[];
  createdAt: Date;
}

export interface NewContactProps {
  name: string;
  email: string | null;
  phone: string | null;
  optOut: Channel[];
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_PHONE_REGEX = /^\+\d{10,15}$/;

export function validateNewContact(
  input: {
    name?: unknown;
    email?: unknown;
    phone?: unknown;
    optOut?: unknown;
  },
  knownChannels: readonly Channel[],
): NewContactProps {
  if (!input.name || typeof input.name !== 'string' || input.name.trim().length < 2) {
    throw new ValidationError('name é obrigatório (mínimo 2 caracteres)');
  }

  const email = input.email ? String(input.email) : null;
  if (email && !EMAIL_REGEX.test(email)) {
    throw new ValidationError('email inválido');
  }

  const phone = input.phone ? String(input.phone) : null;
  if (phone && !E164_PHONE_REGEX.test(phone)) {
    throw new ValidationError('phone deve estar no formato E.164 (ex.: +5551999998888)');
  }

  if (!email && !phone) {
    throw new ValidationError('informe ao menos email ou phone');
  }

  let optOut: Channel[] = [];
  if (input.optOut !== undefined) {
    if (
      !Array.isArray(input.optOut) ||
      input.optOut.some((c) => typeof c !== 'string' || !knownChannels.includes(c))
    ) {
      throw new ValidationError(`optOut deve ser uma lista com: ${knownChannels.join(', ')}`);
    }
    optOut = input.optOut;
  }

  return {
    name: input.name.trim(),
    email,
    phone,
    optOut,
  };
}