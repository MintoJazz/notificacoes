export abstract class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends DomainError {}
export class ValidationError extends DomainError {}
export class ChannelPolicyError extends DomainError {}
export class RateLimitError extends DomainError {}
export class ConflictError extends DomainError {}
