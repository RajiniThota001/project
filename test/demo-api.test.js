'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { TextEncoder } = require('node:util');

const script = readFileSync(path.join(__dirname, '..', 'public', 'demo-api.js'), 'utf8');
const fixture = JSON.parse(readFileSync(path.join(__dirname, '..', 'public', 'demo-data.json'), 'utf8'));

function createDemo(storage = new Map()) {
  const calls = [];
  const localStorage = {
    getItem(key) {
      return storage.has(key) ? storage.get(key) : null;
    },
    setItem(key, value) {
      storage.set(key, value);
    },
    removeItem(key) {
      storage.delete(key);
    },
  };
  const sandbox = {
    URL,
    TextEncoder,
    crypto: webcrypto,
    location: { origin: 'https://campusly.test' },
    localStorage,
    sessionStorage: { getItem: () => null },
    fetch: async (url) => {
      calls.push(url);
      return { ok: true, status: 200, json: async () => structuredClone(fixture) };
    },
    window: {},
  };
  vm.runInNewContext(script, sandbox, { filename: 'demo-api.js' });
  return { api: sandbox.window.CampuslyDemo.api, calls, storage };
}

function auth(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

test('student login and enrollment changes persist in browser storage without API requests', async () => {
  const demo = createDemo();
  const login = await demo.api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'aarav.sharma@campus.edu', password: 'student123' }),
  });
  const result = await demo.api('/api/enrollments', {
    method: 'POST',
    ...auth(login.token),
    body: JSON.stringify({ courseId: 'crs-cs504', semester: 5 }),
  });

  assert.equal(result.courseCode, 'CS504');
  const saved = JSON.parse(demo.storage.get('campusly-local-demo-v1'));
  assert.ok(saved.enrollments.some((item) => item.studentId === 'stu-01' && item.courseId === 'crs-cs504'));
  assert.deepEqual(demo.calls, ['/demo-data.json']);
});

test('faculty can record attendance and examination marks', async () => {
  const demo = createDemo();
  const login = await demo.api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'priya.nair@campus.edu', password: 'faculty123' }),
  });

  const attendance = await demo.api('/api/attendance/mark', {
    method: 'POST',
    ...auth(login.token),
    body: JSON.stringify({
      courseId: 'crs-cs501',
      date: '2026-03-16',
      entries: [{ studentId: 'stu-01', status: 'Present' }],
    }),
  });
  assert.equal(attendance.saved, 1);

  const result = await demo.api('/api/results', {
    method: 'POST',
    ...auth(login.token),
    body: JSON.stringify({
      studentId: 'stu-01',
      courseId: 'crs-cs501',
      semester: 5,
      internalMarks: 32,
      externalMarks: 51,
    }),
  });
  assert.equal(result.result.totalMarks, 83);
  assert.equal(result.result.grade, 'A+');
});

test('registration stores a password hash and allows the new student to sign in', async () => {
  const demo = createDemo();
  const registration = await demo.api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'New Demo Student',
      email: 'new.student@campus.edu',
      password: 'newstudent123',
      departmentCode: 'CSE',
    }),
  });
  assert.equal(registration.user.role, 'student');
  assert.equal(Object.hasOwn(registration.user, 'passwordHash'), false);

  const stored = JSON.parse(demo.storage.get('campusly-local-demo-v1'));
  const account = stored.users.find((item) => item.email === 'new.student@campus.edu');
  assert.equal(account.password, undefined);
  assert.match(account.passwordHash, /^[a-f0-9]{64}$/);

  const login = await demo.api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'new.student@campus.edu', password: 'newstudent123' }),
  });
  assert.equal(login.user.email, 'new.student@campus.edu');
});

test('invalid credentials and unauthorized writes return explicit errors', async () => {
  const demo = createDemo();
  await assert.rejects(
    demo.api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'aarav.sharma@campus.edu', password: 'wrong' }),
    }),
    /Invalid email or password/
  );
  const student = await demo.api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'aarav.sharma@campus.edu', password: 'student123' }),
  });
  await assert.rejects(
    demo.api('/api/courses', {
      method: 'POST',
      ...auth(student.token),
      body: JSON.stringify({ code: 'CS999', title: 'Unauthorized course' }),
    }),
    /Access denied/
  );
  await assert.rejects(
    demo.api('/api/reports/student/stu-02', auth(student.token)),
    /only view their own report/
  );
});

test('admin can add departments and courses to the local catalog', async () => {
  const demo = createDemo();
  const login = await demo.api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@campus.edu', password: 'admin123' }),
  });
  const options = auth(login.token);

  await demo.api('/api/departments', {
    ...options,
    method: 'POST',
    body: JSON.stringify({ code: 'BIO', name: 'Biological Sciences', hodName: 'Dr. Example' }),
  });
  await demo.api('/api/courses', {
    ...options,
    method: 'POST',
    body: JSON.stringify({
      code: 'BIO101',
      title: 'Introduction to Biology',
      departmentCode: 'BIO',
      semester: 1,
      capacity: 30,
    }),
  });

  const departments = await demo.api('/api/departments');
  const courses = await demo.api('/api/courses', options);
  assert.ok(departments.departments.some((department) => department.code === 'BIO'));
  assert.ok(courses.courses.some((course) => course.code === 'BIO101' && course.departmentCode === 'BIO'));
});
