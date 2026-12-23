'use strict';

const { URL } = require('node:url');
const {
  HttpError,
  invokeRouter,
  sendJson,
  setCors,
} = require('../shared/http');
const { PORTS, SERVICE_URLS } = require('../shared/config');
const { createPool, withPersistentState } = require('../shared/postgres-state');
const { seed } = require('../scripts/seed');

const services = [
  { key: 'auth', name: 'AuthService', router: require('../services/auth-service/server'), port: PORTS.auth },
  { key: 'student', name: 'StudentService', router: require('../services/student-service/server'), port: PORTS.student },
  { key: 'faculty', name: 'FacultyService', router: require('../services/faculty-service/server'), port: PORTS.faculty },
  { key: 'course', name: 'CourseService', router: require('../services/course-service/server'), port: PORTS.course },
  { key: 'attendance', name: 'AttendanceService', router: require('../services/attendance-service/server'), port: PORTS.attendance },
  { key: 'result', name: 'ResultService', router: require('../services/result-service/server'), port: PORTS.result },
];

const serviceByPort = new Map(
  services.map((service) => [new URL(SERVICE_URLS[service.key]).port, service])
);
let defaultPool;

function getDefaultPool() {
  if (!defaultPool) defaultPool = createPool();
  return defaultPool;
}

function parseBody(value) {
  if (value === undefined || value === null || value === '') return {};
  if (typeof value === 'string' || Buffer.isBuffer(value)) {
    try {
      return JSON.parse(value.toString());
    } catch {
      throw new HttpError(400, 'Invalid JSON payload');
    }
  }
  if (typeof value === 'object' && !Array.isArray(value)) return value;
  throw new HttpError(400, 'JSON payload must be an object');
}

function findService(url, method) {
  const service = serviceByPort.get(url.port);
  if (service?.router.match(method, url.pathname)) return service;
  return services.find((candidate) => candidate.router.match(method, url.pathname)) || null;
}

async function dispatch(service, req, url, body) {
  return invokeRouter(service.router, req, url, body);
}

async function dispatchInternal(rawUrl, options = {}) {
  const url = new URL(rawUrl);
  const method = String(options.method || 'GET').toUpperCase();
  const service = findService(url, method);
  if (!service) {
    return { ok: false, status: 404, data: { error: `Route not found: ${method} ${url.pathname}` } };
  }

  const req = {
    method,
    headers: options.headers || {},
    url: `${url.pathname}${url.search}`,
  };
  try {
    const response = await dispatch(service, req, url, parseBody(options.body));
    return {
      ok: response.statusCode >= 200 && response.statusCode < 300,
      status: response.statusCode,
      data: response.body,
    };
  } catch (error) {
    const statusCode = error instanceof HttpError ? error.status : 500;
    return {
      ok: false,
      status: statusCode,
      data: { error: error.message || 'Internal Server Error', service: service.name },
    };
  }
}

async function healthResponse() {
  const checks = await Promise.all(services.map(async (service) => {
    const base = new URL(SERVICE_URLS[service.key]);
    const result = await dispatchInternal(new URL('/health', base).toString());
    return {
      key: service.key,
      name: service.name,
      port: service.port,
      status: result.ok ? 'ok' : 'down',
      details: result.data,
    };
  }));
  const healthyCount = checks.filter((check) => check.status === 'ok').length;
  return {
    gateway: 'ok',
    timestamp: new Date().toISOString(),
    healthyCount,
    totalServices: services.length,
    services: checks,
  };
}

function createVercelHandler(poolProvider = getDefaultPool) {
  return async function vercelHandler(req, res) {
    setCors(res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    let url;
    try {
      url = new URL(req.url || '/', `https://${req.headers.host || 'localhost'}`);
    } catch {
      return sendJson(res, 400, { error: 'Invalid request URL' });
    }

    if (!url.pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API route not found' });
    }

    try {
      const pool = poolProvider();
      const response = await withPersistentState(pool, async (context) => {
        context.internalDispatch = dispatchInternal;
        seed(false);

        if (url.pathname === '/api/health' || url.pathname === '/health') {
          return { statusCode: 200, body: await healthResponse() };
        }

        const method = String(req.method || 'GET').toUpperCase();
        const service = findService(url, method);
        if (!service) throw new HttpError(404, `Unknown API route: ${url.pathname}`);
        return dispatch(service, req, url, parseBody(req.body));
      });
      return sendJson(res, response.statusCode, response.body);
    } catch (error) {
      const statusCode = error instanceof HttpError ? error.status : 500;
      if (statusCode >= 500) console.error('[Vercel API] Request failed:', error);
      return sendJson(res, statusCode, {
        error: error.message || 'Internal Server Error',
        service: 'Vercel API',
      });
    }
  };
}

module.exports = createVercelHandler();
module.exports.createVercelHandler = createVercelHandler;
