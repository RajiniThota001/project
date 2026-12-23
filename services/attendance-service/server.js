'use strict';

const crypto = require('node:crypto');
const { BIND_HOST, PORTS } = require('../../shared/config');
const { Router, createServiceServer, HttpError, status } = require('../../shared/http');
const { JsonStore } = require('../../shared/store');

const store = new JsonStore('attendance', { records: [] });
const router = new Router();

function summarizeAttendance(records) {
  const byCourse = new Map();
  let totalClasses = 0;
  let totalPresent = 0;

  for (const r of records) {
    const key = r.courseId;
    if (!byCourse.has(key)) {
      byCourse.set(key, {
        courseId: r.courseId,
        courseCode: r.courseCode || r.courseId,
        courseTitle: r.courseTitle || '',
        semester: Number(r.semester || 0),
        total: 0,
        present: 0,
        absent: 0,
        late: 0,
        percentage: 0,
        eligible: true,
      });
    }
    const bucket = byCourse.get(key);
    bucket.total += 1;
    totalClasses += 1;
    if (r.status === 'Present') {
      bucket.present += 1;
      totalPresent += 1;
    } else if (r.status === 'Late') {
      bucket.late += 1;
      totalPresent += 1; // late counts as attended
    } else {
      bucket.absent += 1;
    }
  }

  const courses = Array.from(byCourse.values()).map((b) => {
    const attended = b.present + b.late;
    const percentage = b.total > 0 ? Number(((attended / b.total) * 100).toFixed(1)) : 0;
    return {
      ...b,
      attended,
      percentage,
      eligible: percentage >= 75,
      classesNeededFor75: percentage < 75
        ? Math.max(0, Math.ceil((0.75 * b.total - attended) / 0.25))
        : 0,
    };
  });

  const overallPercentage = totalClasses > 0
    ? Number(((totalPresent / totalClasses) * 100).toFixed(1))
    : 0;

  return {
    overall: {
      totalClasses,
      attended: totalPresent,
      absent: totalClasses - totalPresent,
      percentage: overallPercentage,
      eligible: overallPercentage >= 75,
    },
    courses: courses.sort((a, b) => a.courseCode.localeCompare(b.courseCode)),
  };
}

router.get('/health', () => ({
  service: 'AttendanceService',
  status: 'ok',
  port: PORTS.attendance,
  records: store.list('records').length,
  uptime: Math.round(process.uptime()),
}));

router.get('/api/attendance', ({ query, user }) => {
  let items = store.list('records');
  if (user.role === 'student') {
    items = items.filter((r) => r.studentId === user.profileId);
  } else {
    if (query.studentId) items = items.filter((r) => r.studentId === query.studentId);
  }
  if (query.courseId) items = items.filter((r) => r.courseId === query.courseId);
  if (query.date) items = items.filter((r) => r.date === query.date);
  if (query.semester) items = items.filter((r) => Number(r.semester) === Number(query.semester));

  const sorted = [...items].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return { records: sorted, total: sorted.length };
}, { auth: true });

router.get('/api/attendance/summary', ({ query, user }) => {
  let items = store.list('records');
  if (user.role === 'student') {
    items = items.filter((r) => r.studentId === user.profileId);
  } else if (query.studentId) {
    items = items.filter((r) => r.studentId === query.studentId);
  }
  if (query.courseId) items = items.filter((r) => r.courseId === query.courseId);
  if (query.semester) items = items.filter((r) => Number(r.semester) === Number(query.semester));
  return summarizeAttendance(items);
}, { auth: true });

router.get('/api/attendance/student/:studentId', ({ params, user }) => {
  if (user.role === 'student' && params.studentId !== user.profileId) {
    throw new HttpError(403, 'Students can only view their own attendance');
  }
  const items = store.list('records').filter((r) => r.studentId === params.studentId);
  return {
    studentId: params.studentId,
    ...summarizeAttendance(items),
    records: [...items].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
  };
}, { auth: true });

// Bulk or single attendance marking (faculty/admin)
router.post('/api/attendance/mark', ({ body, user }) => {
  const courseId = String(body.courseId || '').trim();
  const date = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const session = String(body.session || 'Lecture 1').trim();
  const entries = Array.isArray(body.entries)
    ? body.entries
    : body.studentId
      ? [{ studentId: body.studentId, studentName: body.studentName, studentRoll: body.studentRoll, status: body.status }]
      : [];

  if (!courseId || entries.length === 0) {
    throw new HttpError(400, 'courseId and non-empty entries array are required');
  }

  const saved = [];
  for (const entry of entries) {
    const st = ['Present', 'Absent', 'Late'].includes(entry.status) ? entry.status : 'Present';
    const existing = store.list('records').find(
      (r) =>
        r.studentId === entry.studentId &&
        r.courseId === courseId &&
        r.date === date &&
        r.session === session
    );
    if (existing) {
      saved.push(
        store.update('records', existing.id, {
          status: st,
          remarks: entry.remarks || existing.remarks || '',
          markedBy: user.name || user.email,
        })
      );
    } else {
      saved.push(
        store.insert('records', {
          id: `att-${crypto.randomUUID().slice(0, 8)}`,
          studentId: entry.studentId,
          studentName: entry.studentName || '',
          studentRoll: entry.studentRoll || '',
          courseId,
          courseCode: body.courseCode || courseId,
          courseTitle: body.courseTitle || '',
          semester: Number(body.semester || 1),
          date,
          session,
          status: st,
          remarks: entry.remarks || '',
          markedBy: user.name || user.email,
        })
      );
    }
  }

  return status(201, { saved: saved.length, records: saved });
}, { roles: ['faculty', 'admin'] });

router.delete('/api/attendance/:id', ({ params }) => {
  const removed = store.remove('records', params.id);
  if (!removed) throw new HttpError(404, 'Attendance record not found');
  return { deleted: true, record: removed };
}, { roles: ['admin', 'faculty'] });

const { start } = createServiceServer({
  name: 'AttendanceService',
  port: PORTS.attendance,
  host: BIND_HOST,
  router,
});

if (require.main === module) start();

module.exports = router;
