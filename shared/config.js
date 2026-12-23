'use strict';

const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

const PORTS = {
  gateway: Number(process.env.PORT || process.env.GATEWAY_PORT || 4000),
  auth: Number(process.env.AUTH_PORT || 4001),
  student: Number(process.env.STUDENT_PORT || 4002),
  faculty: Number(process.env.FACULTY_PORT || 4003),
  course: Number(process.env.COURSE_PORT || 4004),
  attendance: Number(process.env.ATTENDANCE_PORT || 4005),
  result: Number(process.env.RESULT_PORT || 4006),
};

const HOST = process.env.HOST || '127.0.0.1';
const BIND_HOST = process.env.BIND_HOST || HOST;

const SERVICE_URLS = {
  auth: process.env.AUTH_SERVICE_URL || `http://${HOST}:${PORTS.auth}`,
  student: process.env.STUDENT_SERVICE_URL || `http://${HOST}:${PORTS.student}`,
  faculty: process.env.FACULTY_SERVICE_URL || `http://${HOST}:${PORTS.faculty}`,
  course: process.env.COURSE_SERVICE_URL || `http://${HOST}:${PORTS.course}`,
  attendance: process.env.ATTENDANCE_SERVICE_URL || `http://${HOST}:${PORTS.attendance}`,
  result: process.env.RESULT_SERVICE_URL || `http://${HOST}:${PORTS.result}`,
};

const JWT_SECRET = process.env.JWT_SECRET || (
  process.env.NODE_ENV === 'production' ? '' : 'sms-campus-microservices-dev-secret-2026'
);
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET must be set when NODE_ENV is production.');
}
const TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12 hours

module.exports = {
  ROOT_DIR,
  DATA_DIR,
  HOST,
  BIND_HOST,
  PORTS,
  SERVICE_URLS,
  JWT_SECRET,
  TOKEN_TTL_SECONDS,
};
