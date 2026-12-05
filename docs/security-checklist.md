# Security Checklist

- [x] Passwords are hashed with scrypt and random per-password salts.
- [x] Login tokens use HS256 and expire.
- [x] Ticket tokens use a separate HMAC-SHA256 secret and contain no personal data.
- [x] Protected operations require bearer authentication and server-side role checks.
- [x] Ticket check-in uses one atomic database status update.
- [x] Repeated scans are rejected and the first check-in timestamp is retained.
- [x] Cancelled and refunded bookings cannot be checked in.
- [x] Login and check-in attempts are rate limited by IP.
- [x] Security headers include CSP, nosniff and strict referrer policy.
- [x] Secrets are provided through environment variables and excluded from Git.
- [ ] Production secrets should be stored in a secrets manager rather than `.env` files.
- [ ] QR scanning camera access should be tested with HTTPS and browser permissions.
