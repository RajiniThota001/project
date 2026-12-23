'use strict';

const assert = require('node:assert/strict');
const { HOST, PORTS } = require('../shared/config');

const BASE = `http://${HOST}:${PORTS.gateway}`;

async function api(method, path, body = null, token = null) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, ok: res.ok, data };
}

async function run() {
  console.log('[verify] Checking aggregated microservice health...');
  const health = await api('GET', '/api/health');
  assert.equal(health.status, 200, `Expected 200 from /api/health, got ${health.status}`);
  assert.equal(health.data.healthyCount, 6, 'All 6 microservices should be healthy');
  console.log('  OK:', health.data.services.map((s) => `${s.name}:${s.port}`).join(', '));

  // Case study flow: Student login -> profile -> enroll -> attendance -> results
  console.log('[verify] 1. Student Login (Aarav Sharma)...');
  const stuLogin = await api('POST', '/api/auth/login', {
    email: 'aarav.sharma@campus.edu',
    password: 'student123',
  });
  assert.equal(stuLogin.status, 200);
  const stuToken = stuLogin.data.token;
  assert.ok(stuToken, 'JWT token expected');

  console.log('[verify] 2. Student Profile Management...');
  const stuProfile = await api('GET', '/api/students/me', null, stuToken);
  assert.equal(stuProfile.status, 200);
  assert.equal(stuProfile.data.rollNumber, 'CSE24-101');

  console.log('[verify] 3. Courses & Student Enrollment (register + drop CS504)...');
  const courses = await api('GET', '/api/courses', null, stuToken);
  assert.equal(courses.status, 200);
  assert.ok(courses.data.courses.length >= 6);

  const enroll = await api('POST', '/api/enrollments', {
    courseId: 'crs-cs504',
    studentName: stuProfile.data.fullName,
    studentRoll: stuProfile.data.rollNumber,
  }, stuToken);
  assert.equal(enroll.status, 201, `Enroll CS504 failed: ${JSON.stringify(enroll.data)}`);
  const createdEnrId = enroll.data.id;

  const drop = await api('DELETE', `/api/enrollments/${createdEnrId}`, null, stuToken);
  assert.equal(drop.status, 200);

  console.log('[verify] 4. Attendance Percentage Check...');
  const attSummary = await api('GET', '/api/attendance/summary', null, stuToken);
  assert.equal(attSummary.status, 200);
  assert.ok(attSummary.data.courses.length >= 4);
  assert.ok(attSummary.data.overall.percentage > 0);
  console.log(`  OK: Overall attendance = ${attSummary.data.overall.percentage}%`);

  console.log('[verify] 5. Semester Examination Results & Academic Report...');
  const stuResults = await api('GET', `/api/results/student/${stuProfile.data.id}`, null, stuToken);
  assert.equal(stuResults.status, 200);
  assert.ok(stuResults.data.cgpa > 0);
  assert.ok(stuResults.data.semesters.length >= 2);
  console.log(`  OK: CGPA = ${stuResults.data.cgpa}, Semesters = ${stuResults.data.semesters.length}`);

  const stuReport = await api('GET', `/api/reports/student/${stuProfile.data.id}`, null, stuToken);
  assert.equal(stuReport.status, 200);
  assert.ok(stuReport.data.student);

  console.log('[verify] 6. Faculty Login, Attendance Mark & Marks Entry...');
  const facLogin = await api('POST', '/api/auth/login', {
    email: 'priya.nair@campus.edu',
    password: 'faculty123',
  });
  assert.equal(facLogin.status, 200);
  const facToken = facLogin.data.token;

  const facReport = await api('GET', '/api/reports/overview', null, facToken);
  assert.equal(facReport.status, 200);
  assert.ok(facReport.data.metrics.totalStudents >= 6);
  assert.ok(facReport.data.topStudents.length > 0);

  const markAtt = await api('POST', '/api/attendance/mark', {
    courseId: 'crs-cs501',
    courseCode: 'CS501',
    courseTitle: 'Software Engineering & Microservices',
    semester: 5,
    date: '2026-12-23',
    session: 'Verify Session',
    entries: [{ studentId: 'stu-01', studentName: 'Aarav Sharma', studentRoll: 'CSE24-101', status: 'Present' }],
  }, facToken);
  assert.equal(markAtt.status, 201);
  // Cleanup synthetic attendance record
  await api('DELETE', `/api/attendance/${markAtt.data.records[0].id}`, null, facToken);

  console.log('[verify] 7. Admin Login & Department/Faculty Management...');
  const adminLogin = await api('POST', '/api/auth/login', {
    email: 'admin@campus.edu',
    password: 'admin123',
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;
  const depts = await api('GET', '/api/departments', null, adminToken);
  assert.equal(depts.status, 200);
  assert.equal(depts.data.departments.length, 4);

  const faculty = await api('GET', '/api/faculty', null, adminToken);
  assert.equal(faculty.status, 200);
  assert.ok(faculty.data.faculty.length >= 5);

  console.log('[verify] ALL CHECKS PASSED SUCCESSFULLY!');
}

run().catch((err) => {
  console.error('[verify] FAILED:', err);
  process.exit(1);
});
