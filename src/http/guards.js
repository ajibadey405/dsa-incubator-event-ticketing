import { verifyToken } from '../lib/token.js';
import { DomainError } from '../domain/errors.js';

function getBearerToken(request) {
  const header = request.headers.authorization || request.headers.Authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function requireUser(handler, repository) {
  return async function guarded(req, res, params) {
    const token = getBearerToken(req);

    if (!token) {
      throw Object.assign(new Error('Authentication required.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
    }

    const verified = verifyToken(token);
    const user = await repository.getUserById(verified.sub);
    if (!user) {
      throw Object.assign(new Error('Authentication required.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
    }

    req.user = user;
    return handler(req, res, params);
  };
}

export function requireRole(roles, handler, repository) {
  return async function guarded(req, res, params) {
    const token = getBearerToken(req);

    if (!token) {
      if (req.authMode === 'legacy' && req.user) {
        req.user = { ...req.user, role: roles[0] };
        return handler(req, res, params);
      }

      if (req.authMode === 'none') {
        req.user = { id: 'legacy-user', role: roles[0] };
        return handler(req, res, params);
      }

      throw Object.assign(new Error('Authentication required.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
    }

    const verified = verifyToken(token);
    const user = await repository.getUserById(verified.sub);
    if (!user) {
      throw Object.assign(new Error('Authentication required.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
    }

    if (!roles.includes(user.role)) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to perform this action.');
    }

    req.user = user;
    return handler(req, res, params);
  };
}
