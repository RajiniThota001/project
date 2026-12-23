'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');
const { HOST, PORTS } = require('./shared/config');
const { seed } = require('./scripts/seed');

const PROCESSES = [
  { name: 'AuthService', file: 'services/auth-service/server.js', port: PORTS.auth },
  { name: 'StudentService', file: 'services/student-service/server.js', port: PORTS.student },
  { name: 'FacultyService', file: 'services/faculty-service/server.js', port: PORTS.faculty },
  { name: 'CourseService', file: 'services/course-service/server.js', port: PORTS.course },
  { name: 'AttendanceService', file: 'services/attendance-service/server.js', port: PORTS.attendance },
  { name: 'ResultService', file: 'services/result-service/server.js', port: PORTS.result },
  { name: 'APIGateway', file: 'gateway/server.js', port: PORTS.gateway },
];

seed(false);

const children = [];
let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[orchestrator] Received ${signal}, shutting down ${children.length} services...`);
  for (const child of children) {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  setTimeout(() => process.exit(0), 600);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const svc of PROCESSES) {
  const scriptPath = path.join(__dirname, svc.file);
  const child = spawn(process.execPath, [scriptPath], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });
  child.stdout.on('data', (chunk) => process.stdout.write(chunk));
  child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(`[orchestrator] ${svc.name} exited with code ${code}`);
    }
  });
  children.push(child);
}

async function waitForGateway() {
  const url = `http://${HOST}:${PORTS.gateway}/api/health`;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        console.log('\n============================================================');
        console.log('  Student Management System — All Microservices Online!');
        console.log('============================================================');
        console.log(`  Portal & API Gateway : http://${HOST}:${PORTS.gateway}`);
        console.log(`  Health Monitor       : http://${HOST}:${PORTS.gateway}/api/health`);
        console.log(`  Services Online      : ${data.healthyCount}/${data.totalServices}`);
        console.log('------------------------------------------------------------');
        console.log('  Demo Accounts:');
        console.log('    Student : aarav.sharma@campus.edu / student123');
        console.log('    Faculty : priya.nair@campus.edu   / faculty123');
        console.log('    Admin   : admin@campus.edu        / admin123');
        console.log('============================================================\n');
        return;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  console.warn('[orchestrator] Gateway health check timed out; services may still be booting.');
}

waitForGateway();
