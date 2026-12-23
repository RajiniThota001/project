'use strict';

const http = require('node:http');
const { URL } = require('node:url');
const { getUserFromRequest } = require('./auth');
const { getStoreContext } = require('./store');

class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
}

function sendJson(res, statusCode, payload) {
  setCors(res);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new HttpError(413, 'Request body too large'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, 'Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function compileRoute(pattern) {
  const keys = [];
  const regexStr = pattern
    .replace(/\/+$/, '')
    .replace(/:([A-Za-z0-9_]+)/g, (_, key) => {
      keys.push(key);
      return '([^/]+)';
    });
  const normalized = regexStr === '' ? '' : regexStr;
  return { keys, regex: new RegExp(`^${normalized}/?$`) };
}

class Router {
  constructor() {
    this.routes = [];
  }

  add(method, pattern, handler, options = {}) {
    const { keys, regex } = compileRoute(pattern);
    this.routes.push({ method: method.toUpperCase(), pattern, keys, regex, handler, options });
  }

  get(pattern, handler, options) { this.add('GET', pattern, handler, options); }
  post(pattern, handler, options) { this.add('POST', pattern, handler, options); }
  put(pattern, handler, options) { this.add('PUT', pattern, handler, options); }
  patch(pattern, handler, options) { this.add('PATCH', pattern, handler, options); }
  delete(pattern, handler, options) { this.add('DELETE', pattern, handler, options); }

  match(method, pathname) {
    for (const route of this.routes) {
      if (route.method !== method && route.method !== 'ALL') continue;
      const m = pathname.match(route.regex);
      if (m) {
        const params = {};
        route.keys.forEach((k, i) => {
          params[k] = decodeURIComponent(m[i + 1]);
        });
        return { route, params };
      }
    }
    return null;
  }
}

async function invokeRouter(router, req, urlObj, body = {}) {
  const pathname = urlObj.pathname;
  const query = Object.fromEntries(urlObj.searchParams.entries());
  const matched = router.match(String(req.method || 'GET').toUpperCase(), pathname);
  if (!matched) {
    throw new HttpError(404, `Route not found: ${req.method} ${pathname}`);
  }

  const { route, params } = matched;
  const user = getUserFromRequest(req);
  if (route.options.auth && !user) {
    throw new HttpError(401, 'Authentication required');
  }
  if (Array.isArray(route.options.roles) && route.options.roles.length > 0) {
    if (!user) throw new HttpError(401, 'Authentication required');
    if (!route.options.roles.includes(user.role)) {
      throw new HttpError(403, `Access denied. Required role: ${route.options.roles.join(' or ')}`);
    }
  }

  const result = await route.handler({
    req,
    res: req.res || null,
    url: urlObj,
    pathname,
    query,
    params,
    body,
    user,
  });
  if (result && typeof result === 'object' && result.__status) {
    return { statusCode: result.__status, body: result.body };
  }
  return { statusCode: 200, body: result ?? { ok: true } };
}

function createServiceServer({ name, port, router, host = '127.0.0.1' }) {
  const server = http.createServer(async (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;
    const query = Object.fromEntries(urlObj.searchParams.entries());

    try {
      const matched = router.match(req.method.toUpperCase(), pathname);
      if (!matched) {
        throw new HttpError(404, `[${name}] Route not found: ${req.method} ${pathname}`);
      }

      const { route, params } = matched;
      const user = getUserFromRequest(req);

      if (route.options.auth && !user) {
        throw new HttpError(401, 'Authentication required');
      }
      if (Array.isArray(route.options.roles) && route.options.roles.length > 0) {
        if (!user) throw new HttpError(401, 'Authentication required');
        if (!route.options.roles.includes(user.role)) {
          throw new HttpError(403, `Access denied. Required role: ${route.options.roles.join(' or ')}`);
        }
      }

      const needsBody = ['POST', 'PUT', 'PATCH'].includes(req.method.toUpperCase());
      const body = needsBody ? await readJsonBody(req) : {};

      const ctx = { req, res, url: urlObj, pathname, query, params, body, user };
      const result = await route.handler(ctx);
      if (!res.headersSent) {
        if (result && typeof result === 'object' && result.__status) {
          sendJson(res, result.__status, result.body);
        } else {
          sendJson(res, 200, result ?? { ok: true });
        }
      }
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status >= 500) {
        console.error(`[${name}] Unhandled error:`, err);
      }
      if (!res.headersSent) {
        sendJson(res, status, {
          error: err.message || 'Internal Server Error',
          service: name,
          ...(err.details ? { details: err.details } : {}),
        });
      }
    }
  });

  function start() {
    return new Promise((resolve) => {
      server.listen(port, host, () => {
        console.log(`[${name}] listening on http://${host}:${port}`);
        resolve(server);
      });
    });
  }

  return { server, start };
}

function status(code, body) {
  return { __status: code, body };
}

async function serviceFetch(url, options = {}) {
  const context = getStoreContext();
  if (context?.internalDispatch) {
    return context.internalDispatch(url, options);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeout || 5000);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    return { ok: res.ok, status: res.status, data: json };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  HttpError,
  Router,
  invokeRouter,
  createServiceServer,
  sendJson,
  setCors,
  status,
  serviceFetch,
};
