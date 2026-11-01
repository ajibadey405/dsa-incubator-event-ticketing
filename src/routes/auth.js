import { createAuthService } from '../services/authService.js';

export function createAuthRoutes(repository) {
  const authService = createAuthService(repository);

  return {
    async signup(req, res) {
      try {
        const body = req.body || {};
        const result = await authService.signup({
          email: body.email,
          password: body.password,
          name: body.name,
          role: body.role,
        });
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (error) {
        sendError(res, error);
      }
    },

    async login(req, res) {
      try {
        const body = req.body || {};
        const result = await authService.login({
          email: body.email,
          password: body.password,
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (error) {
        sendError(res, error);
      }
    },

    async me(req, res) {
      try {
        const result = await authService.me(req.user.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (error) {
        sendError(res, error);
      }
    },
  };
}

function sendError(response, error) {
  const statusCode = error?.statusCode || 400;
  const code = error?.code || 'VALIDATION';
  const message = error?.message || 'Request failed.';
  response.writeHead(statusCode, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ error: { code, message } }));
}
