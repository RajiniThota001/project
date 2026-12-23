'use strict';

const crypto = require('node:crypto');
const { BIND_HOST, PORTS, SERVICE_URLS } = require('../../shared/config');
const { Router, createServiceServer, HttpError, status, serviceFetch } = require('../../shared/http');
const { JsonStore } = require('../../shared/store');
const { enrichResult, computeGpa } = require('../../shared/grades');

const store = new JsonStore('results', { results: [] });
const router = new Router();

function groupBySemester(results) {
  const map = new Map();
  for (const raw of results) {
    const r = enrichResult(raw);
    const sem = Number(r.semester || 1);
    if (!map.has(sem)) map.set(sem, []);
    map.get(sem).push(r);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([semester, subjects]) => ({
      semester,
      sgpa: computeGpa(subjects),
      totalCredits: subjects.reduce((s, r) => s + Number(r.credits || 3), 0),
      totalMarks: Number(subjects.reduce((s, r) => s + r.totalMarks, 0).toFixed(2)),
      maxMarks: subjects.length * 100,
      percentage: subjects.length
        ? Number((subjects.reduce((s, r) => s + r.totalMarks, 0) / subjects.length).toFixed(1))
        : 0,
      passedAll: subjects.every((r) => r.passed),
      subjects: subjects.sort((a, b) => (a.courseCode || '').localeCompare(b.courseCode || '')),
    }));
}

router.get('/health', () => ({
  service: 'ResultService',
  status: 'ok',
  port: PORTS.result,
  results: store.list('results').length,
  uptime: Math.round(process.uptime()),
}));

router.get('/api/results', ({ query, user }) => {
  let items = store.list('results');
  if (user.role === 'student') {
    items = items.filter((r) => r.studentId === user.profileId && r.published !== false);
  } else {
    if (query.studentId) items = items.filter((r) => r.studentId === query.studentId);
  }
  if (query.courseId) items = items.filter((r) => r.courseId === query.courseId);
  if (query.semester) items = items.filter((r) => Number(r.semester) === Number(query.semester));

  const enriched = items.map(enrichResult);
  return {
    results: enriched,
    total: enriched.length,
    cgpa: computeGpa(enriched),
  };
}, { auth: true });

router.get('/api/results/student/:studentId', ({ params, user }) => {
  if (user.role === 'student' && params.studentId !== user.profileId) {
    throw new HttpError(403, 'Students can only view their own examination results');
  }
  const items = store.list('results')
    .filter((r) => r.studentId === params.studentId && (user.role !== 'student' || r.published !== false))
    .map(enrichResult);
  const semesters = groupBySemester(items);
  return {
    studentId: params.studentId,
    cgpa: computeGpa(items),
    totalCourses: items.length,
    passedCourses: items.filter((r) => r.passed).length,
    failedCourses: items.filter((r) => !r.passed).length,
    totalCredits: items.reduce((s, r) => s + Number(r.credits || 3), 0),
    semesters,
    results: items,
  };
}, { auth: true });

// Create or update internal/external marks entry
router.post('/api/results', ({ body, user }) => {
  const studentId = String(body.studentId || '').trim();
  const courseId = String(body.courseId || '').trim();
  if (!studentId || !courseId) {
    throw new HttpError(400, 'studentId and courseId are required');
  }
  const internalMarks = Number(body.internalMarks);
  const externalMarks = Number(body.externalMarks);
  if (Number.isNaN(internalMarks) || internalMarks < 0 || internalMarks > 40) {
    throw new HttpError(400, 'Internal marks must be between 0 and 40');
  }
  if (Number.isNaN(externalMarks) || externalMarks < 0 || externalMarks > 60) {
    throw new HttpError(400, 'External marks must be between 0 and 60');
  }

  const semester = Number(body.semester || 1);
  const existing = store.list('results').find(
    (r) => r.studentId === studentId && r.courseId === courseId && Number(r.semester || 1) === semester
  );

  const payload = {
    studentId,
    studentName: body.studentName || existing?.studentName || '',
    studentRoll: body.studentRoll || existing?.studentRoll || '',
    departmentCode: body.departmentCode || existing?.departmentCode || 'CSE',
    courseId,
    courseCode: body.courseCode || existing?.courseCode || courseId,
    courseTitle: body.courseTitle || existing?.courseTitle || '',
    credits: Number(body.credits || existing?.credits || 3),
    semester: Number(body.semester || existing?.semester || 1),
    academicYear: body.academicYear || existing?.academicYear || '2026-27',
    examType: body.examType || existing?.examType || 'Regular',
    internalMarks,
    externalMarks,
    published: body.published !== undefined ? Boolean(body.published) : true,
    enteredBy: user.name || user.email,
  };

  const enriched = enrichResult(payload);
  let doc;
  if (existing) {
    doc = store.update('results', existing.id, enriched);
    return { updated: true, result: doc };
  }
  doc = store.insert('results', {
    id: body.id || `res-${crypto.randomUUID().slice(0, 8)}`,
    ...enriched,
  });
  return status(201, { updated: false, result: doc });
}, { roles: ['faculty', 'admin'] });

router.delete('/api/results/:id', ({ params }) => {
  const removed = store.remove('results', params.id);
  if (!removed) throw new HttpError(404, 'Result record not found');
  return { deleted: true, result: removed };
}, { roles: ['admin'] });

// ---- ACADEMIC PERFORMANCE REPORTS ----
router.get('/api/reports/overview', async ({ req }) => {
  const allResults = store.list('results').map(enrichResult);
  const authHeader = req.headers.authorization ? { Authorization: req.headers.authorization } : {};

  // Cross-service aggregation
  let students = [];
  let courses = [];
  let faculty = [];
  let attendanceRecords = [];
  try {
    const [stuRes, crsRes, facRes, attRes] = await Promise.all([
      serviceFetch(`${SERVICE_URLS.student}/api/students`, { headers: authHeader }),
      serviceFetch(`${SERVICE_URLS.course}/api/courses`, { headers: authHeader }),
      serviceFetch(`${SERVICE_URLS.faculty}/api/faculty`, { headers: authHeader }),
      serviceFetch(`${SERVICE_URLS.attendance}/api/attendance`, { headers: authHeader }),
    ]);
    if (stuRes.ok) students = stuRes.data.students || [];
    if (crsRes.ok) courses = crsRes.data.courses || [];
    if (facRes.ok) faculty = facRes.data.faculty || [];
    if (attRes.ok) attendanceRecords = attRes.data.records || [];
  } catch (err) {
    console.warn('[ResultService] Report aggregation partial:', err.message);
  }

  const gradeDistribution = { O: 0, 'A+': 0, A: 0, 'B+': 0, B: 0, C: 0, F: 0 };
  for (const r of allResults) {
    if (gradeDistribution[r.grade] !== undefined) gradeDistribution[r.grade] += 1;
  }

  const passedCount = allResults.filter((r) => r.passed).length;
  const passRate = allResults.length ? Number(((passedCount / allResults.length) * 100).toFixed(1)) : 0;
  const averageMarks = allResults.length
    ? Number((allResults.reduce((s, r) => s + r.totalMarks, 0) / allResults.length).toFixed(1))
    : 0;

  // Course-wise performance
  const byCourse = new Map();
  for (const r of allResults) {
    if (!byCourse.has(r.courseId)) {
      byCourse.set(r.courseId, {
        courseId: r.courseId,
        courseCode: r.courseCode,
        courseTitle: r.courseTitle,
        semester: r.semester,
        departmentCode: r.departmentCode,
        scores: [],
        passed: 0,
        failed: 0,
      });
    }
    const c = byCourse.get(r.courseId);
    c.scores.push(r.totalMarks);
    if (r.passed) c.passed += 1;
    else c.failed += 1;
  }
  const coursePerformance = Array.from(byCourse.values()).map((c) => ({
    courseId: c.courseId,
    courseCode: c.courseCode,
    courseTitle: c.courseTitle,
    semester: c.semester,
    departmentCode: c.departmentCode,
    studentsEvaluated: c.scores.length,
    averageMarks: Number((c.scores.reduce((a, b) => a + b, 0) / c.scores.length).toFixed(1)),
    highestMarks: Math.max(...c.scores),
    lowestMarks: Math.min(...c.scores),
    passRate: Number(((c.passed / c.scores.length) * 100).toFixed(1)),
  })).sort((a, b) => a.courseCode.localeCompare(b.courseCode));

  // Student leaderboard
  const byStudent = new Map();
  for (const r of allResults) {
    if (!byStudent.has(r.studentId)) {
      byStudent.set(r.studentId, {
        studentId: r.studentId,
        studentName: r.studentName,
        studentRoll: r.studentRoll,
        departmentCode: r.departmentCode,
        results: [],
      });
    }
    byStudent.get(r.studentId).results.push(r);
  }
  const topStudents = Array.from(byStudent.values())
    .map((s) => ({
      studentId: s.studentId,
      studentName: s.studentName,
      studentRoll: s.studentRoll,
      departmentCode: s.departmentCode,
      cgpa: computeGpa(s.results),
      averageMarks: Number((s.results.reduce((sum, r) => sum + r.totalMarks, 0) / s.results.length).toFixed(1)),
      coursesEvaluated: s.results.length,
    }))
    .sort((a, b) => b.cgpa - a.cgpa || b.averageMarks - a.averageMarks)
    .slice(0, 10);

  // Attendance summary
  const attendedCount = attendanceRecords.filter((a) => a.status === 'Present' || a.status === 'Late').length;
  const averageAttendance = attendanceRecords.length
    ? Number(((attendedCount / attendanceRecords.length) * 100).toFixed(1))
    : 0;

  return {
    metrics: {
      totalStudents: students.length,
      totalFaculty: faculty.length,
      totalCourses: courses.length,
      totalResults: allResults.length,
      passRate,
      averageMarks,
      averageAttendance,
      overallCgpa: computeGpa(allResults),
    },
    gradeDistribution,
    coursePerformance,
    topStudents,
  };
}, { roles: ['faculty', 'admin'] });

router.get('/api/reports/student/:studentId', async ({ params, user, req }) => {
  if (user.role === 'student' && params.studentId !== user.profileId) {
    throw new HttpError(403, 'Students can only view their own academic report');
  }
  const authHeader = req.headers.authorization ? { Authorization: req.headers.authorization } : {};
  const results = store.list('results')
    .filter((r) => r.studentId === params.studentId && (user.role !== 'student' || r.published !== false))
    .map(enrichResult);

  let student = null;
  let attendance = null;
  let enrollments = [];
  try {
    const [stuRes, attRes, enrRes] = await Promise.all([
      serviceFetch(`${SERVICE_URLS.student}/api/students/${encodeURIComponent(params.studentId)}`, { headers: authHeader }),
      serviceFetch(`${SERVICE_URLS.attendance}/api/attendance/student/${encodeURIComponent(params.studentId)}`, { headers: authHeader }),
      serviceFetch(`${SERVICE_URLS.course}/api/enrollments?studentId=${encodeURIComponent(params.studentId)}`, { headers: authHeader }),
    ]);
    if (stuRes.ok) student = stuRes.data;
    if (attRes.ok) attendance = attRes.data;
    if (enrRes.ok) enrollments = enrRes.data.enrollments || [];
  } catch (err) {
    console.warn('[ResultService] Student report partial:', err.message);
  }

  return {
    generatedAt: new Date().toISOString(),
    student,
    cgpa: computeGpa(results),
    totalCredits: results.reduce((s, r) => s + Number(r.credits || 3), 0),
    passedCourses: results.filter((r) => r.passed).length,
    failedCourses: results.filter((r) => !r.passed).length,
    semesters: groupBySemester(results),
    attendance: attendance ? { overall: attendance.overall, courses: attendance.courses } : null,
    enrollmentsCount: enrollments.length,
  };
}, { auth: true });

const { start } = createServiceServer({
  name: 'ResultService',
  port: PORTS.result,
  host: BIND_HOST,
  router,
});

if (require.main === module) start();

module.exports = router;
