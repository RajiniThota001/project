'use strict';

process.env.VERCEL = '1';
process.env.JWT_SECRET = 'vercel-function-test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createVercelHandler } = require('../api/[...path].js');

class FakeClient {
  constructor(pool) {
    this.pool = pool;
    this.state = null;
  }

  async query(sql, values = []) {
    const statement = sql.replace(/\s+/g, ' ').trim();
    if (statement === 'BEGIN') {
      this.state = new Map(Array.from(this.pool.state, ([key, value]) => [key, structuredClone(value)]));
      return { rows: [] };
    }
    if (statement === 'COMMIT') {
      this.pool.state = this.state;
      this.state = null;
      return { rows: [] };
    }
    if (statement === 'ROLLBACK') {
      this.state = null;
      return { rows: [] };
    }
    if (statement.startsWith('CREATE TABLE') || statement.startsWith('SELECT pg_advisory_xact_lock')) {
      return { rows: [] };
    }
    if (statement.startsWith('INSERT INTO campusly_state')) {
      const [key, rawData] = values;
      if (!this.state.has(key)) this.state.set(key, JSON.parse(rawData));
      return { rows: [] };
    }
    if (statement === 'SELECT state_key, data FROM campusly_state') {
      return { rows: Array.from(this.state, ([state_key, data]) => ({ state_key, data })) };
    }
    if (statement.startsWith('UPDATE campusly_state SET data')) {
      const [key, rawData] = values;
      this.state.set(key, JSON.parse(rawData));
      return { rows: [] };
    }
    throw new Error(`Unexpected SQL in test: ${statement}`);
  }

  release() {}
}

class FakePool {
  constructor() {
    this.state = new Map();
  }

  async connect() {
    return new FakeClient(this);
  }
}

function mockResponse() {
  return {
    headersSent: false,
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    writeHead(statusCode, headers = {}) {
      this.statusCode = statusCode;
      Object.assign(this.headers, headers);
      this.headersSent = true;
    },
    end(body = '') {
      this.body = body;
    },
  };
}

async function request(handler, method, url, body = {}, headers = {}) {
  const res = mockResponse();
  await handler({ method, url, body, headers: { host: 'campusly.test', ...headers } }, res);
  return { status: res.statusCode, data: res.body ? JSON.parse(res.body) : null };
}

test('Vercel API seeds Neon state, authenticates, and aggregates the student report', async () => {
  const pool = new FakePool();
  const sharedHandler = createVercelHandler(() => pool);

  const login = await request(sharedHandler, 'POST', '/api/auth/login', {
    email: 'aarav.sharma@campus.edu',
    password: 'student123',
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);
  assert.equal(pool.state.size, 6);

  const report = await request(sharedHandler, 'GET', '/api/reports/student/stu-01', {}, {
    authorization: `Bearer ${login.data.token}`,
  });
  assert.equal(report.status, 200);
  assert.equal(report.data.student.id, 'stu-01');
  assert.ok(report.data.attendance.overall.percentage > 0);
  assert.ok(report.data.enrollmentsCount > 0);

  const registration = await request(sharedHandler, 'POST', '/api/auth/register', {
    email: 'new.student@campus.edu',
    password: 'newstudent123',
    fullName: 'New Student',
    departmentCode: 'CSE',
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.data.profile.email, 'new.student@campus.edu');
});

test('Vercel API reports all service routes as healthy', async () => {
  const handler = createVercelHandler(() => new FakePool());
  const health = await request(handler, 'GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.healthyCount, 6);
  assert.equal(health.data.totalServices, 6);
});

test('missing production database configuration returns a readable API error', async () => {
  const { createPool } = require('../shared/postgres-state');
  const handler = createVercelHandler(() => createPool(''));
  const response = await request(handler, 'GET', '/api/departments');
  assert.equal(response.status, 500);
  assert.match(response.data.error, /DATABASE_URL must be set/);
});

test('missing production JWT secret does not crash module initialization', () => {
  const script = `
    const { signToken } = require('./shared/auth');
    try {
      signToken({ sub: 'test-user' });
      process.exitCode = 1;
    } catch (error) {
      if (error.message !== 'JWT_SECRET must be set in the production environment.') process.exitCode = 2;
      else process.stdout.write(error.message);
    }
  `;
  const result = spawnSync(process.execPath, ['-e', script], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: '' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'JWT_SECRET must be set in the production environment.');
});
