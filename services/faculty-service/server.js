'use strict';

const crypto = require('node:crypto');
const { BIND_HOST, PORTS } = require('../../shared/config');
const { Router, createServiceServer, HttpError, status } = require('../../shared/http');
const { JsonStore } = require('../../shared/store');

const store = new JsonStore('faculty', { faculty: [] });
const router = new Router();

router.get('/health', () => ({
  service: 'FacultyService',
  status: 'ok',
  port: PORTS.faculty,
  faculty: store.list('faculty').length,
  uptime: Math.round(process.uptime()),
}));

router.get('/api/faculty', ({ query }) => {
  let items = store.list('faculty');
  if (query.departmentCode) {
    items = items.filter((f) => f.departmentCode === query.departmentCode);
  }
  if (query.search) {
    const q = query.search.toLowerCase();
    items = items.filter((f) =>
      (f.fullName || '').toLowerCase().includes(q) ||
      (f.employeeId || '').toLowerCase().includes(q) ||
      (f.email || '').toLowerCase().includes(q) ||
      (f.specialization || '').toLowerCase().includes(q)
    );
  }
  return { faculty: items, total: items.length };
}, { auth: true });

router.get('/api/faculty/:id', ({ params }) => {
  const member = store.findById('faculty', params.id)
    || store.list('faculty').find((f) => f.employeeId === params.id || f.authUserId === params.id);
  if (!member) throw new HttpError(404, 'Faculty member not found');
  return member;
}, { auth: true });

router.post('/api/faculty', ({ body }) => {
  const fullName = String(body.fullName || '').trim();
  const employeeId = String(body.employeeId || '').trim().toUpperCase();
  const email = String(body.email || '').trim().toLowerCase();
  if (!fullName || !employeeId || !email) {
    throw new HttpError(400, 'fullName, employeeId, and email are required');
  }
  const dup = store.list('faculty').find((f) => f.employeeId === employeeId || f.email === email);
  if (dup) throw new HttpError(409, 'Faculty with this employee ID or email already exists');

  const doc = store.insert('faculty', {
    id: body.id || `fac-${crypto.randomUUID().slice(0, 8)}`,
    authUserId: body.authUserId || null,
    employeeId,
    fullName,
    email,
    phone: String(body.phone || '').trim(),
    departmentCode: String(body.departmentCode || 'CSE').toUpperCase(),
    designation: body.designation || 'Assistant Professor',
    qualification: body.qualification || 'Ph.D.',
    specialization: body.specialization || '',
    officeRoom: body.officeRoom || '',
    officeHours: body.officeHours || 'Mon–Wed 2:00 PM – 4:00 PM',
    joiningYear: Number(body.joiningYear || new Date().getFullYear()),
    status: body.status || 'Active',
  });
  return status(201, doc);
}, { roles: ['admin'] });

router.put('/api/faculty/:id', ({ params, body, user }) => {
  const existing = store.findById('faculty', params.id);
  if (!existing) throw new HttpError(404, 'Faculty member not found');
  const isSelf = user.role === 'faculty' && (existing.authUserId === user.sub || existing.id === user.profileId);
  if (user.role !== 'admin' && !isSelf) {
    throw new HttpError(403, 'Not authorized to update this faculty profile');
  }

  const patch = {
    fullName: user.role === 'admin' ? (body.fullName ?? existing.fullName) : existing.fullName,
    employeeId: user.role === 'admin' && body.employeeId ? String(body.employeeId).toUpperCase() : existing.employeeId,
    email: user.role === 'admin' && body.email ? String(body.email).toLowerCase() : existing.email,
    phone: body.phone ?? existing.phone,
    departmentCode: user.role === 'admin' && body.departmentCode ? String(body.departmentCode).toUpperCase() : existing.departmentCode,
    designation: user.role === 'admin' ? (body.designation ?? existing.designation) : existing.designation,
    qualification: body.qualification ?? existing.qualification,
    specialization: body.specialization ?? existing.specialization,
    officeRoom: body.officeRoom ?? existing.officeRoom,
    officeHours: body.officeHours ?? existing.officeHours,
    joiningYear: user.role === 'admin' && body.joiningYear !== undefined ? Number(body.joiningYear) : existing.joiningYear,
    status: user.role === 'admin' ? (body.status ?? existing.status) : existing.status,
  };
  return store.update('faculty', existing.id, patch);
}, { auth: true });

router.delete('/api/faculty/:id', ({ params }) => {
  const removed = store.remove('faculty', params.id);
  if (!removed) throw new HttpError(404, 'Faculty member not found');
  return { deleted: true, faculty: removed };
}, { roles: ['admin'] });

const { start } = createServiceServer({
  name: 'FacultyService',
  port: PORTS.faculty,
  host: BIND_HOST,
  router,
});

if (require.main === module) start();

module.exports = router;
