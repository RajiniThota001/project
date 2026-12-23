'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { ROOT_DIR, BIND_HOST, PORTS, SERVICE_URLS } = require('../shared/config');
const { sendJson, setCors, serviceFetch } = require('../shared/http');

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const ROUTE_TABLE = [
  { prefix: '/api/auth', target: SERVICE_URLS.auth, name: 'AuthService' },
  { prefix: '/api/students', target: SERVICE_URLS.student, name: 'StudentService' },
  { prefix: '/api/faculty', target: SERVICE_URLS.faculty, name: 'FacultyService' },
  { prefix: '/api/departments', target: SERVICE_URLS.course, name: 'CourseService' },
  { prefix: '/api/courses', target: SERVICE_URLS.course, name: 'CourseService' },
  { prefix: '/api/enrollments', target: SERVICE_URLS.course, name: 'CourseService' },
  { prefix: '/api/attendance', target: SERVICE_URLS.attendance, name: 'AttendanceService' },
  { prefix: '/api/results', target: SERVICE_URLS.result, name: 'ResultService' },
  { prefix: '/api/reports', target: SERVICE_URLS.result, name: 'ResultService' },
];

function resolveUpstream(pathname) {
  return ROUTE_TABLE.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)) || null;
}

function proxyRequest(req, res, upstream) {
  const targetUrl = new URL(req.url, upstream.target);
  const headers = { ...req.headers, host: targetUrl.host };

  const proxyReq = http.request(
    {
      protocol: targetUrl.protocol,
      hostname: targetUrl.hostname,
      port: targetUrl.port,
      method: req.method,
      path: `${targetUrl.pathname}${targetUrl.search}`,
      headers,
      timeout: 8000,
    },
    (proxyRes) => {
      setCors(res);
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    }
  );

  proxyReq.on('timeout', () => {
    proxyReq.destroy(new Error('Upstream timeout'));
  });

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      sendJson(res, 502, {
        error: `${upstream.name} is unavailable`,
        service: upstream.name,
        details: err.message,
      });
    }
  });

  req.pipe(proxyReq, { end: true });
}

async function handleAggregatedHealth(res) {
  const services = [
    { key: 'auth', name: 'AuthService', port: PORTS.auth, url: SERVICE_URLS.auth },
    { key: 'student', name: 'StudentService', port: PORTS.student, url: SERVICE_URLS.student },
    { key: 'faculty', name: 'FacultyService', port: PORTS.faculty, url: SERVICE_URLS.faculty },
    { key: 'course', name: 'CourseService', port: PORTS.course, url: SERVICE_URLS.course },
    { key: 'attendance', name: 'AttendanceService', port: PORTS.attendance, url: SERVICE_URLS.attendance },
    { key: 'result', name: 'ResultService', port: PORTS.result, url: SERVICE_URLS.result },
  ];

  const checks = await Promise.all(
    services.map(async (svc) => {
      const start = Date.now();
      try {
        const resp = await serviceFetch(`${svc.url}/health`, { timeout: 2500 });
        return {
          key: svc.key,
          name: svc.name,
          port: svc.port,
          status: resp.ok ? 'ok' : 'degraded',
          latencyMs: Date.now() - start,
          details: resp.data,
        };
      } catch (err) {
        return {
          key: svc.key,
          name: svc.name,
          port: svc.port,
          status: 'down',
          latencyMs: Date.now() - start,
          error: err.message,
        };
      }
    })
  );

  const healthyCount = checks.filter((c) => c.status === 'ok').length;
  sendJson(res, healthyCount === checks.length ? 200 : 207, {
    gateway: 'ok',
    port: PORTS.gateway,
    timestamp: new Date().toISOString(),
    healthyCount,
    totalServices: checks.length,
    services: checks,
  });
}

function serveStatic(req, res, pathname) {
  const cleanPath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.normalize(path.join(PUBLIC_DIR, cleanPath));
  if (!resolved.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  fs.stat(resolved, (err, stats) => {
    let targetFile = resolved;
    if (err || !stats.isFile()) {
      // SPA fallback for client routes
      targetFile = path.join(PUBLIC_DIR, 'index.html');
    }
    const ext = path.extname(targetFile).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    fs.readFile(targetFile, (readErr, content) => {
      if (readErr) {
        sendJson(res, 404, { error: 'Asset not found' });
        return;
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      });
      res.end(content);
    });
  });
}

const server = http.createServer((req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  if (pathname === '/api/health' || pathname === '/health') {
    return handleAggregatedHealth(res);
  }

  const upstream = resolveUpstream(pathname);
  if (upstream) {
    return proxyRequest(req, res, upstream);
  }

  if (pathname.startsWith('/api/')) {
    return sendJson(res, 404, { error: `Unknown API route: ${pathname}` });
  }

  return serveStatic(req, res, pathname);
});

server.listen(PORTS.gateway, BIND_HOST, () => {
  console.log(`[APIGateway] listening on http://${BIND_HOST}:${PORTS.gateway}`);
});
