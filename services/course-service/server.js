'use strict';

const crypto = require('node:crypto');
const { BIND_HOST, PORTS } = require('../../shared/config');
const { Router, createServiceServer, HttpError, status } = require('../../shared/http');
const { JsonStore } = require('../../shared/store');

const store = new JsonStore('courses', {
  departments: [],
  courses: [],
  enrollments: [],
});
const router = new Router();

function withEnrollmentStats(course) {
  const enrolledCount = store.list('enrollments').filter(
    (e) => e.courseId === course.id && e.status === 'Enrolled'
  ).length;
  return {
    ...course,
    enrolledCount,
    seatsAvailable: Math.max(0, Number(course.capacity || 60) - enrolledCount),
  };
}

router.get('/health', () => ({
  service: 'CourseService',
  status: 'ok',
  port: PORTS.course,
  departments: store.list('departments').length,
  courses: store.list('courses').length,
  enrollments: store.list('enrollments').length,
  uptime: Math.round(process.uptime()),
}));

// ---- DEPARTMENTS ----
router.get('/api/departments', () => {
  const courses = store.list('courses');
  const departments = store.list('departments').map((d) => ({
    ...d,
    courseCount: courses.filter((c) => c.departmentCode === d.code).length,
  }));
  return { departments, total: departments.length };
});

router.post('/api/departments', ({ body }) => {
  const code = String(body.code || '').trim().toUpperCase();
  const name = String(body.name || '').trim();
  if (!code || !name) throw new HttpError(400, 'Department code and name are required');
  if (store.list('departments').find((d) => d.code === code)) {
    throw new HttpError(409, `Department ${code} already exists`);
  }
  const doc = store.insert('departments', {
    id: body.id || `dept-${code.toLowerCase()}`,
    code,
    name,
    hodName: body.hodName || '',
    building: body.building || '',
    description: body.description || '',
    establishedYear: Number(body.establishedYear || 2005),
  });
  return status(201, doc);
}, { roles: ['admin'] });

router.put('/api/departments/:id', ({ params, body }) => {
  const existing = store.findById('departments', params.id)
    || store.list('departments').find((d) => d.code === params.id.toUpperCase());
  if (!existing) throw new HttpError(404, 'Department not found');
  return store.update('departments', existing.id, {
    name: body.name ?? existing.name,
    hodName: body.hodName ?? existing.hodName,
    building: body.building ?? existing.building,
    description: body.description ?? existing.description,
    establishedYear: body.establishedYear !== undefined ? Number(body.establishedYear) : existing.establishedYear,
  });
}, { roles: ['admin'] });

router.delete('/api/departments/:id', ({ params }) => {
  const removed = store.remove('departments', params.id);
  if (!removed) throw new HttpError(404, 'Department not found');
  return { deleted: true, department: removed };
}, { roles: ['admin'] });

// ---- COURSES ----
router.get('/api/courses', ({ query }) => {
  let items = store.list('courses');
  if (query.departmentCode) items = items.filter((c) => c.departmentCode === query.departmentCode.toUpperCase());
  if (query.semester) items = items.filter((c) => Number(c.semester) === Number(query.semester));
  if (query.facultyId) items = items.filter((c) => c.facultyId === query.facultyId);
  if (query.search) {
    const q = query.search.toLowerCase();
    items = items.filter((c) =>
      (c.code || '').toLowerCase().includes(q) ||
      (c.title || '').toLowerCase().includes(q) ||
      (c.facultyName || '').toLowerCase().includes(q)
    );
  }
  return { courses: items.map(withEnrollmentStats), total: items.length };
}, { auth: true });

router.get('/api/courses/:id', ({ params }) => {
  const course = store.findById('courses', params.id)
    || store.list('courses').find((c) => c.code === params.id.toUpperCase());
  if (!course) throw new HttpError(404, 'Course not found');
  const enrollments = store.list('enrollments').filter((e) => e.courseId === course.id && e.status === 'Enrolled');
  return { ...withEnrollmentStats(course), enrollments };
}, { auth: true });

router.post('/api/courses', ({ body }) => {
  const code = String(body.code || '').trim().toUpperCase();
  const title = String(body.title || '').trim();
  const departmentCode = String(body.departmentCode || 'CSE').trim().toUpperCase();
  if (!code || !title) throw new HttpError(400, 'Course code and title are required');
  if (store.list('courses').find((c) => c.code === code)) {
    throw new HttpError(409, `Course ${code} already exists`);
  }
  const doc = store.insert('courses', {
    id: body.id || `crs-${code.toLowerCase()}`,
    code,
    title,
    departmentCode,
    semester: Number(body.semester || 1),
    credits: Number(body.credits || 3),
    type: body.type || 'Core',
    facultyId: body.facultyId || '',
    facultyName: body.facultyName || 'TBA',
    capacity: Number(body.capacity || 60),
    schedule: body.schedule || 'Mon / Wed / Fri 10:00 AM',
    room: body.room || 'Room 201',
    description: body.description || '',
    academicYear: body.academicYear || '2026-27',
  });
  return status(201, withEnrollmentStats(doc));
}, { roles: ['admin'] });

router.put('/api/courses/:id', ({ params, body }) => {
  const existing = store.findById('courses', params.id);
  if (!existing) throw new HttpError(404, 'Course not found');
  const updated = store.update('courses', existing.id, {
    title: body.title ?? existing.title,
    departmentCode: body.departmentCode ? String(body.departmentCode).toUpperCase() : existing.departmentCode,
    semester: body.semester !== undefined ? Number(body.semester) : existing.semester,
    credits: body.credits !== undefined ? Number(body.credits) : existing.credits,
    type: body.type ?? existing.type,
    facultyId: body.facultyId ?? existing.facultyId,
    facultyName: body.facultyName ?? existing.facultyName,
    capacity: body.capacity !== undefined ? Number(body.capacity) : existing.capacity,
    schedule: body.schedule ?? existing.schedule,
    room: body.room ?? existing.room,
    description: body.description ?? existing.description,
    academicYear: body.academicYear ?? existing.academicYear,
  });
  return withEnrollmentStats(updated);
}, { roles: ['admin'] });

router.delete('/api/courses/:id', ({ params }) => {
  const removed = store.remove('courses', params.id);
  if (!removed) throw new HttpError(404, 'Course not found');
  // Remove associated enrollments
  store.data.enrollments = store.list('enrollments').filter((e) => e.courseId !== removed.id);
  store.commit();
  return { deleted: true, course: removed };
}, { roles: ['admin'] });

// ---- ENROLLMENTS ----
router.get('/api/enrollments', ({ query, user }) => {
  let items = store.list('enrollments');
  if (user.role === 'student') {
    const targetStudentId = user.profileId;
    items = items.filter((e) => e.studentId === targetStudentId);
  } else {
    if (query.studentId) items = items.filter((e) => e.studentId === query.studentId);
    if (query.courseId) items = items.filter((e) => e.courseId === query.courseId);
  }
  if (query.semester) items = items.filter((e) => Number(e.semester) === Number(query.semester));
  if (query.status) items = items.filter((e) => e.status === query.status);

  const courseMap = new Map(store.list('courses').map((c) => [c.id, c]));
  const enriched = items.map((e) => ({
    ...e,
    course: courseMap.get(e.courseId) || null,
  }));
  return { enrollments: enriched, total: enriched.length };
}, { auth: true });

router.post('/api/enrollments', ({ body, user }) => {
  const courseId = String(body.courseId || '').trim();
  const studentId = user.role === 'student' ? user.profileId : String(body.studentId || '').trim();
  if (!courseId || !studentId) {
    throw new HttpError(400, 'studentId and courseId are required');
  }
  const course = store.findById('courses', courseId)
    || store.list('courses').find((c) => c.code === courseId.toUpperCase());
  if (!course) throw new HttpError(404, 'Course not found');

  const existing = store.list('enrollments').find(
    (e) => e.studentId === studentId && e.courseId === course.id && e.status === 'Enrolled'
  );
  if (existing) throw new HttpError(409, `Already enrolled in ${course.code}`);

  const stats = withEnrollmentStats(course);
  if (stats.seatsAvailable <= 0) {
    throw new HttpError(409, `No seats available in ${course.code}`);
  }

  const doc = store.insert('enrollments', {
    id: body.id || `enr-${crypto.randomUUID().slice(0, 8)}`,
    studentId,
    studentName: body.studentName || user.name || '',
    studentRoll: body.studentRoll || '',
    courseId: course.id,
    courseCode: course.code,
    courseTitle: course.title,
    credits: course.credits,
    semester: Number(body.semester || course.semester),
    academicYear: body.academicYear || course.academicYear || '2026-27',
    status: 'Enrolled',
    enrolledOn: body.enrolledOn || new Date().toISOString().slice(0, 10),
  });
  return status(201, { ...doc, course: withEnrollmentStats(course) });
}, { roles: ['student', 'admin'] });

router.delete('/api/enrollments/:id', ({ params, user }) => {
  const existing = store.findById('enrollments', params.id);
  if (!existing) throw new HttpError(404, 'Enrollment not found');
  if (user.role === 'student' && existing.studentId !== user.profileId) {
    throw new HttpError(403, 'Students can only drop their own enrollments');
  }
  store.remove('enrollments', existing.id);
  return { deleted: true, enrollment: existing };
}, { roles: ['student', 'admin'] });

const { start } = createServiceServer({
  name: 'CourseService',
  port: PORTS.course,
  host: BIND_HOST,
  router,
});

if (require.main === module) start();

module.exports = router;
