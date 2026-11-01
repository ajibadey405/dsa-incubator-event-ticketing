import { randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { createToken } from '../lib/token.js';
import { DomainError } from '../domain/errors.js';

const VALID_ROLES = new Set(['attendee', 'organizer', 'staff']);

export function createAuthService(repository) {
  return {
    async signup({ email, password, name, role = 'attendee' }) {
      if (typeof email !== 'string' || !email.includes('@')) {
        throw new DomainError('VALIDATION', 'A valid email is required.');
      }

      if (typeof password !== 'string' || password.length < 8) {
        throw new DomainError('VALIDATION', 'Password must be at least 8 characters long.');
      }

      if (!VALID_ROLES.has(role)) {
        throw new DomainError('VALIDATION', 'Role must be attendee, organizer, or staff.');
      }

      const trimmedEmail = email.trim().toLowerCase();
      const existing = await repository.getUserByEmail(trimmedEmail);
      if (existing) {
        throw Object.assign(new Error('An account with that email already exists.'), {
          code: 'EMAIL_TAKEN',
          statusCode: 409,
        });
      }

      const user = {
        id: randomUUID(),
        name: (name || trimmedEmail.split('@')[0]).trim() || 'User',
        email: trimmedEmail,
        passwordHash: await hashPassword(password),
        role,
      };

      const saved = await repository.createUser(user);
      const token = createToken({ id: saved.id, email: saved.email, role: saved.role });

      return { token, user: { id: saved.id, name: saved.name, email: saved.email, role: saved.role } };
    },

    async login({ email, password }) {
      if (typeof email !== 'string' || typeof password !== 'string') {
        throw Object.assign(new Error('Invalid credentials.'), { code: 'INVALID_CREDENTIALS', statusCode: 401 });
      }

      const trimmedEmail = email.trim().toLowerCase();
      const user = await repository.getUserByEmail(trimmedEmail);
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        throw Object.assign(new Error('Invalid credentials.'), { code: 'INVALID_CREDENTIALS', statusCode: 401 });
      }

      const token = createToken({ id: user.id, email: user.email, role: user.role });
      return { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
    },

    async me(userId) {
      const user = await repository.getUserById(userId);
      if (!user) {
        throw Object.assign(new Error('User not found.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
      }

      return { user: { id: user.id, name: user.name, email: user.email, role: user.role } };
    },
  };
}
