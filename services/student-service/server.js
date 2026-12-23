'use strict';

const crypto = require('node:crypto');
const { BIND_HOST, PORTS } = require('../../shared/config');
const { Router, createServiceServer, HttpError, status } = require('../../shared/http');
const { JsonStore } = require('../../shared/store');

const store = new JsonStore('students', { students: [] });
const router = new Router();

router.get('/health', () => ({
  service: 'StudentService',
  status: 'ok',
  port: PORTS.student,
  students: store.list('students').length,
  uptime: Math.round(process.uptime()),
}));

router.get('/api/students', ({ query, user }) => {
  let items = store.list('students');
  // Students can only view their own profile unless querying explicitly allowed summary
  if (user.role === 'student') {
    items = items.filter((s) => s.authUserId === user.sub || s.id === user.profileId);
  } else {
    if (query.departmentCode) {
      items = items.filter((s) => s.departmentCode === query.departmentCode);
    }
    if (query.semester) {
      items = items.filter((s) => Number(s.semester) === Number(query.semester));
    }
    if (query.status) {
      items = items.filter((s) => s.status === query.status);
    }
    if (query.search) {
      const q = query.search.toLowerCase();
      items = items.filter((s) =>
        (s.fullName || '').toLowerCase().includes(q) ||
        (s.rollNumber || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.departmentCode || '').toLowerCase().includes(q)
      );
    }
  }
  return { students: items, total: items.length };
}, { auth: true });

router.get('/api/students/me', ({ user }) => {
  const student = store.list('students').find(
    (s) => s.authUserId === user.sub || s.id === user.profileId || s.email === user.email
  );
  if (!student) throw new HttpError(404, 'Student profile not found for current account');
  return student;
}, { auth: true });

router.get('/api/students/:id', ({ params, user }) => {
  const student = store.findById('students', params.id)
    || store.list('students').find((s) => s.rollNumber === params.id || s.authUserId === params.id);
  if (!student) throw new HttpError(404, 'Student not found');
  if (user.role === 'student' && student.authUserId !== user.sub && student.id !== user.profileId) {
    throw new HttpError(403, 'Students can only view their own profile');
  }
  return student;
}, { auth: true });

router.post('/api/students', ({ body, user }) => {
  if (user.role !== 'admin' && user.role !== 'student') {
    throw new HttpError(403, 'Only admin or self-registering student can create a student profile');
  }
  if (user.role === 'student' && body.authUserId && body.authUserId !== user.sub) {
    throw new HttpError(403, 'Students can only create their own profile');
  }

  const fullName = String(body.fullName || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const rollNumber = String(body.rollNumber || '').trim().toUpperCase();
  if (!fullName || !email || !rollNumber) {
    throw new HttpError(400, 'fullName, email, and rollNumber are required');
  }

  const dup = store.list('students').find((s) => s.rollNumber === rollNumber || s.email === email);
  if (dup) throw new HttpError(409, 'Student with this roll number or email already exists');

  const doc = store.insert('students', {
    id: body.id || `stu-${crypto.randomUUID().slice(0, 8)}`,
    authUserId: body.authUserId || (user.role === 'student' ? user.sub : null),
    rollNumber,
    fullName,
    email,
    phone: String(body.phone || '').trim(),
    departmentCode: String(body.departmentCode || 'CSE').toUpperCase(),
    semester: Number(body.semester || 1),
    batch: String(body.batch || '2024-2028'),
    dateOfBirth: body.dateOfBirth || '',
    gender: body.gender || '',
    bloodGroup: body.bloodGroup || '',
    address: body.address || '',
    guardianName: body.guardianName || '',
    guardianPhone: body.guardianPhone || '',
    advisorName: body.advisorName || 'Dr. Priya Nair',
    cgpa: Number(body.cgpa || 0),
    status: body.status || 'Active',
  });

  return status(201, doc);
}, { auth: true });

router.put('/api/students/:id', ({ params, body, user }) => {
  const existing = store.findById('students', params.id);
  if (!existing) throw new HttpError(404, 'Student not found');

  const isSelf = user.role === 'student' && (existing.authUserId === user.sub || existing.id === user.profileId);
  if (user.role !== 'admin' && !isSelf) {
    throw new HttpError(403, 'Not authorized to update this student profile');
  }

  // Students can edit personal contact details, not academic roll/department/status
  const patch = isSelf
    ? {
        phone: body.phone ?? existing.phone,
        dateOfBirth: body.dateOfBirth ?? existing.dateOfBirth,
        gender: body.gender ?? existing.gender,
        bloodGroup: body.bloodGroup ?? existing.bloodGroup,
        address: body.address ?? existing.address,
        guardianName: body.guardianName ?? existing.guardianName,
        guardianPhone: body.guardianPhone ?? existing.guardianPhone,
      }
    : {
        fullName: body.fullName ?? existing.fullName,
        email: body.email ? String(body.email).toLowerCase() : existing.email,
        rollNumber: body.rollNumber ? String(body.rollNumber).toUpperCase() : existing.rollNumber,
        phone: body.phone ?? existing.phone,
        departmentCode: body.departmentCode ? String(body.departmentCode).toUpperCase() : existing.departmentCode,
        semester: body.semester !== undefined ? Number(body.semester) : existing.semester,
        batch: body.batch ?? existing.batch,
        dateOfBirth: body.dateOfBirth ?? existing.dateOfBirth,
        gender: body.gender ?? existing.gender,
        bloodGroup: body.bloodGroup ?? existing.bloodGroup,
        address: body.address ?? existing.address,
        guardianName: body.guardianName ?? existing.guardianName,
        guardianPhone: body.guardianPhone ?? existing.guardianPhone,
        advisorName: body.advisorName ?? existing.advisorName,
        cgpa: body.cgpa !== undefined ? Number(body.cgpa) : existing.cgpa,
        status: body.status ?? existing.status,
      };

  return store.update('students', existing.id, patch);
}, { auth: true });

router.delete('/api/students/:id', ({ params }) => {
  const removed = store.remove('students', params.id);
  if (!removed) throw new HttpError(404, 'Student not found');
  return { deleted: true, student: removed };
}, { roles: ['admin'] });

const { start } = createServiceServer({
  name: 'StudentService',
  port: PORTS.student,
  host: BIND_HOST,
  router,
});

if (require.main === module) start();

module.exports = router;
