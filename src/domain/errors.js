export class DomainError extends Error {
  constructor(code, message, statusCode) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.statusCode = statusCode ?? {
      VALIDATION: 400,
      FORBIDDEN: 403,
      NOT_FOUND: 404,
      SOLD_OUT: 409,
      INVALID_STATE: 400,
      UNAUTHENTICATED: 401,
      INVALID_TRANSITION: 400,
      PAYMENT_DECLINED: 402,
    }[code] ?? 400;
  }
}

export const DOMAIN_CODES = Object.freeze({
  VALIDATION: 'VALIDATION',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  SOLD_OUT: 'SOLD_OUT',
  INVALID_STATE: 'INVALID_STATE',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  PAYMENT_DECLINED: 'PAYMENT_DECLINED',
});
