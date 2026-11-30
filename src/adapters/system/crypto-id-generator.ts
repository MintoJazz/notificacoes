import crypto from 'node:crypto';
import type { IdGenerator } from '../../application/ports/id-generator.js';

export class CryptoIdGenerator implements IdGenerator {
  uuid(): string {
    return crypto.randomUUID();
  }
}
