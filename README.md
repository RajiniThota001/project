# CampusCore — Student Management System (Microservices)

A centralized **Student Management System** built with **6 independent Node.js microservices**, an **API Gateway**, zero external dependencies (Node.js built-ins only), and a modern single-page Web Portal covering all 8 functional modules.

## Architecture

```mermaid
flowchart LR
  UI["Web Portal (SPA)<br/>public/"] --> GW["API Gateway<br/>:4000"]
  GW --> AUTH["AuthService<br/>:4001"]
  GW --> STU["StudentService<br/>:4002"]
  GW --> FAC["FacultyService<br/>:4003"]
  GW --> CRS["CourseService<br/>:4004"]
  GW --> ATT["AttendanceService<br/>:4005"]
  GW --> RES["ResultService<br/>:4006"]
  AUTH -. "Auto-provision profile" .-> STU
  RES -. "Aggregate reports" .-> STU
  RES -. "Aggregate reports" .-> CRS
  RES -. "Aggregate reports" .-> FAC
  RES -. "Aggregate reports" .-> ATT
```

Each microservice runs as its own HTTP process with its own isolated persistent JSON store under `data/` (atomic writes via temp file + rename).

The repository also retains an optional Vercel Function and Neon-backed API for deployments that need server-side storage. The published portal now uses a browser-local demo adapter instead, so it does not call that backend or require database environment variables.

## Functional Modules Mapping

| # | Functional Module | Microservice | Portal Views |
|---|---|---|---|
| 1 | Student Registration and Login | `AuthService` (`:4001`) | Login / Self-Registration Screen |
| 2 | Student Profile Management | `StudentService` (`:4002`) | My Profile (Student) / Students Directory (Admin & Faculty) |
| 3 | Department and Course Management | `CourseService` (`:4004`) | Departments & Courses Catalog |
| 4 | Faculty Management | `FacultyService` (`:4003`) | Faculty Directory & Management |
| 5 | Student Course Enrollment | `CourseService` (`:4004`) | Course Registration / Enrollments |
| 6 | Attendance Management | `AttendanceService` (`:4005`) | My Attendance (Student) / Bulk Mark Attendance (Faculty & Admin) |
| 7 | Internal and External Marks Entry | `ResultService` (`:4006`) | Exam Results (Student) / Marks Entry (Faculty & Admin) |
| 8 | Academic Performance Reports | `ResultService` (`:4006`) | Printable Transcript / Performance Analytics |

## Quick Start

Requires **Node.js 18+** (no `npm install` needed).

```bash
npm start
```

This command:
1. Seeds realistic demo data idempotently into `data/` (pass `node scripts/seed.js --force` to reset).
2. Starts all 6 microservices (`:4001`–`:4006`) and the API Gateway (`:4000`).
3. Prints health verification and demo account credentials.

Open **http://127.0.0.1:4000** in your browser.

## Deploy on Railway

The included `railway.json` configures Railway to start the gateway and all six services in one Node.js service. In the Railway project, connect this GitHub repository and add these service variables:

| Variable | Value |
|---|---|
| `BIND_HOST` | `0.0.0.0` |
| `NODE_ENV` | `production` |
| `JWT_SECRET` | A unique random secret (generate with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`) |

Railway supplies `PORT` automatically; the gateway listens on that port while internal service requests stay on loopback. Keep `JWT_SECRET` in Railway's Variables settings—never commit it.

This demo stores records as JSON files in `data/`. With no persistent volume, records created in the portal can be lost when the service is redeployed or restarted; seeded demo records are restored on a fresh instance. Do not enter real student or other sensitive data into a demo deployment.

### Demo Accounts

| Role | Email | Password | Highlights |
|---|---|---|---|
| **Student** | `aarav.sharma@campus.edu` | `student123` | `CSE24-101`, Sem 5, 4 enrolled courses, 2 open electives, 70% alert in CS502, Sem 4 & 5 results |
| **Faculty** | `priya.nair@campus.edu` | `faculty123` | Mark bulk attendance, enter internal (40) / external (60) marks, view performance analytics |
| **Admin** | `admin@campus.edu` | `admin123` | Full CRUD across Students, Faculty, Departments, Courses, Enrollments, Attendance, Results & Reports |

Newly registered student accounts and records created in the portal are stored only in that browser's local demo data.

## Deploy the browser-local portal on Vercel

The portal in `public/` is a static demo. Its `demo-api.js` adapter loads the sample records from `public/demo-data.json` and keeps changes in the current browser's `localStorage`. The portal does not send its login, course, attendance, marks, or profile requests to the backend. Vercel deployment therefore needs no Neon database, `DATABASE_URL`, or `JWT_SECRET`.

To deploy, import this GitHub repository in Vercel, keep the repository root as the project root, and deploy the `main` branch. No build command or environment variables are needed. Demo changes are specific to one browser and are not shared across users or devices; clearing the browser's site data resets the demo. Do not enter real student or other sensitive information.

The `api/`, `services/`, and `shared/` backend code remains in the repository. The Vercel API function is optional legacy functionality and is not used by the portal; opening `/api/*` directly may still require the backend environment variables documented in `.env.example`.

## Case Study Scenario Walkthrough

1. Open the deployed portal or `http://127.0.0.1:4000` and click the **Student** demo button (or sign in as `aarav.sharma@campus.edu` / `student123`).
2. Go to **Course Registration**, click **Register** on *CS504 — Cloud Computing & DevOps* (or *CS505*), and see seat counts & registered credits update immediately.
3. Open **My Attendance** to inspect the overall donut percentage, per-course progress bars, the `<75%` shortage warning for *CS502* (including exact classes needed to recover), and the session log.
4. Open **Exam Results** and **Transcript Report** to view Internal (0–40) + External (0–60) marks, grades, SGPA, CGPA, and click **Print / Save PDF** for a formatted academic transcript.

## Automated Verification

With the server running in one terminal, run:

```bash
npm run verify
```

This tests `/api/health` across all 6 services, student login, profile retrieval, course registration & drop, attendance percentage calculation, semester results/CGPA, faculty attendance marking, report aggregation, and admin department/faculty management.

## Key API Routes (via Gateway `:4000`)

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/verify`, `POST /api/auth/change-password`
- **Students**: `GET /api/students`, `GET /api/students/me`, `GET /api/students/:id`, `POST /api/students`, `PUT /api/students/:id`, `DELETE /api/students/:id`
- **Faculty**: `GET /api/faculty`, `GET /api/faculty/:id`, `POST /api/faculty`, `PUT /api/faculty/:id`, `DELETE /api/faculty/:id`
- **Departments & Courses**: `GET/POST/PUT/DELETE /api/departments`, `GET/POST/PUT/DELETE /api/courses`
- **Enrollments**: `GET /api/enrollments`, `POST /api/enrollments`, `DELETE /api/enrollments/:id`
- **Attendance**: `GET /api/attendance`, `GET /api/attendance/summary`, `GET /api/attendance/student/:studentId`, `POST /api/attendance/mark`
- **Results & Reports**: `GET /api/results`, `GET /api/results/student/:studentId`, `POST /api/results`, `GET /api/reports/overview`, `GET /api/reports/student/:studentId`
- **Health**: `GET /api/health` (aggregated across all 6 microservices)
