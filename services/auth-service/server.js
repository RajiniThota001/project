'use strict';

const crypto = require('node:crypto');
const { BIND_HOST, PORTS, SERVICE_URLS } = require('../../shared/config');
const { Router, createServiceServer, HttpError, status, serviceFetch } = require('../../shared/http');
const { JsonStore } = require('../../shared/store');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('../../shared/auth');

const store = new JsonStore('auth', { users: [] });

function sanitizeUser(u) {
  if (!u) return null;
  const { passwordHash, ...safe } = u;
  return safe;
}

const router = new Router();

router.get('/health', () => ({
  service: 'AuthService',
  status: 'ok',
  port: PORTS.auth,
  users: store.list('users').length,
  uptime: Math.round(process.uptime()),
}));

// Register new user (defaults to student role for self-registration)
router.post('/api/auth/register', async ({ body, user: caller }) => {
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const fullName = String(body.fullName || body.name || '').trim();
  const requestedRole = String(body.role || 'student').toLowerCase();

  if (!email || !email.includes('@')) throw new HttpError(400, 'Valid email address is required');
  if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  if (!fullName) throw new HttpError(400, 'Full name is required');

  const allowedRole = caller && caller.role === 'admin'
    ? (['student', 'faculty', 'admin'].includes(requestedRole) ? requestedRole : 'student')
    : 'student';

  const existing = store.list('users').find((u) => u.email === email);
  if (existing) throw new HttpError(409, 'An account with this email already exists');

  const userId = body.id || `usr-${crypto.randomUUID().slice(0, 8)}`;
  const profileId = body.profileId || (allowedRole === 'student' ? `stu-${crypto.randomUUID().slice(0, 8)}` : allowedRole === 'faculty' ? `fac-${crypto.randomUUID().slice(0, 8)}` : null);

  const newUser = store.insert('users', {
    id: userId,
    email,
    fullName,
    role: allowedRole,
    profileId,
    passwordHash: hashPassword(password),
    active: true,
  });

  const token = signToken({
    sub: newUser.id,
    email: newUser.email,
    name: newUser.fullName,
    role: newUser.role,
    profileId: newUser.profileId,
  });

  // Auto-provision student profile in StudentService when registering a student
  let profile = null;
  if (allowedRole === 'student' && body.skipProfileSync !== true) {
    const rollNumber = body.rollNumber || `SMS${new Date().getFullYear().toString().slice(-2)}-${Math.floor(100 + Math.random() * 900)}`;
    try {
      const resp = await serviceFetch(`${SERVICE_URLS.student}/api/students`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          id: profileId,
          authUserId: newUser.id,
          rollNumber,
          fullName,
          email,
          phone: body.phone || '',
          departmentCode: body.departmentCode || 'CSE',
          semester: Number(body.semester || 1),
          batch: body.batch || `${new Date().getFullYear()}-${new Date().getFullYear() + 4}`,
          dateOfBirth: body.dateOfBirth || '',
          gender: body.gender || '',
          address: body.address || '',
          guardianName: body.guardianName || '',
          guardianPhone: body.guardianPhone || '',
          status: 'Active',
        }),
      });
      if (resp.ok) {
        profile = resp.data;
      }
    } catch (err) {
      console.warn('[AuthService] Could not sync student profile:', err.message);
    }
  }

  return status(201, {
    token,
    user: sanitizeUser(newUser),
    profile,
  });
});

router.post('/api/auth/login', ({ body }) => {
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!email || !password) {
    throw new HttpError(400, 'Email and password are required');
  }

  const user = store.list('users').find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new HttpError(401, 'Invalid email or password');
  }
  if (!user.active) {
    throw new HttpError(403, 'Account is deactivated. Contact administrator.');
  }

  const token = signToken({
    sub: user.id,
    email: user.email,
    name: user.fullName,
    role: user.role,
    profileId: user.profileId,
  });

  return {
    token,
    user: sanitizeUser(user),
  };
});

router.get('/api/auth/me', ({ user }) => {
  const record = store.findById('users', user.sub);
  if (!record) throw new HttpError(404, 'User not found');
  return { user: sanitizeUser(record) };
}, { auth: true });

router.post('/api/auth/verify', ({ body }) => {
  const decoded = verifyToken(body.token);
  if (!decoded) return status(401, { valid: false, error: 'Invalid or expired token' });
  return { valid: true, claims: decoded };
});

router.post('/api/auth/change-password', ({ user, body }) => {
  const currentPassword = String(body.currentPassword || '');
  const newPassword = String(body.newPassword || '');
  if (newPassword.length < 6) throw new HttpError(400, 'New password must be at least 6 characters');

  const record = store.findById('users', user.sub);
  if (!record) throw new HttpError(404, 'User not found');
  if (!verifyPassword(currentPassword, record.passwordHash)) {
    throw new HttpError(401, 'Current password is incorrect');
  }
  store.update('users', record.id, { passwordHash: hashPassword(newPassword) });
  return { ok: true, message: 'Password updated successfully' };
}, { auth: true });

router.get('/api/auth/users', ({ query }) => {
  let users = store.list('users').map(sanitizeUser);
  if (query.role) users = users.filter((u) => u.role === query.role);
  return { users };
}, { roles: ['admin'] });

router.patch('/api/auth/users/:id', ({ params, body }) => {
  const patch = {};
  if (typeof body.active === 'boolean') patch.active = body.active;
  if (body.fullName) patch.fullName = String(body.fullName).trim();
  if (body.profileId !== undefined) patch.profileId = body.profileId;
  if (body.password && String(body.password).length >= 6) {
    patch.passwordHash = hashPassword(body.password);
  }
  const updated = store.update('users', params.id, patch);
  if (!updated) throw new HttpError(404, 'User not found');
  return { user: sanitizeUser(updated) };
}, { roles: ['admin'] });

const { start } = createServiceServer({
  name: 'AuthService',
  port: PORTS.auth,
  host: BIND_HOST,
  router,
});

if (require.main === module) start();

module.exports = router;
