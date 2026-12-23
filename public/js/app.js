/* CampusCore — Student Management System SPA */
(function () {
  'use strict';

  const state = {
    user: null,
    profile: null,
    route: 'dashboard',
    authTab: 'login',
    health: null,
    sidebarOpen: false,
    cache: {
      students: [],
      faculty: [],
      departments: [],
      courses: [],
      enrollments: [],
      attendanceSummary: null,
      attendanceRecords: [],
      results: null,
      overview: null,
    },
    filters: {
      studentSearch: '',
      studentDept: '',
      courseSearch: '',
      courseDept: '',
      courseSem: '',
      facultySearch: '',
      attCourseId: '',
      attDate: new Date().toISOString().slice(0, 10),
      attSession: 'Lecture 1',
      marksCourseId: '',
      reportStudentId: '',
      catalogTab: 'courses',
    },
  };

  // ---------- Utility Helpers ----------
  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    return String(name || 'U')
      .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.)\s*/i, '')
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase();
  }

  function toast(message, type = 'info') {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function openModal(title, bodyHtml, footerHtml = '') {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="active-modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h3>${esc(title)}</h3>
            <button class="btn btn-ghost btn-sm" id="modal-close-x" aria-label="Close">✕</button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
          ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
        </div>
      </div>`;
    const close = () => { root.innerHTML = ''; };
    document.getElementById('modal-close-x').onclick = close;
    document.getElementById('active-modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'active-modal-backdrop') close();
    });
    return close;
  }

  function closeModal() {
    document.getElementById('modal-root').innerHTML = '';
  }

  function gradeBadgeClass(grade) {
    if (grade === 'O' || grade === 'A+') return 'badge-success';
    if (grade === 'A' || grade === 'B+') return 'badge-primary';
    if (grade === 'B' || grade === 'C') return 'badge-warning';
    return 'badge-danger';
  }

  function computeLocalGrade(internal, external) {
    const t = Number(internal || 0) + Number(external || 0);
    if (Number(internal) < 14 || Number(external) < 21 || t < 40) return { total: t, grade: 'F', passed: false };
    if (t >= 90) return { total: t, grade: 'O', passed: true };
    if (t >= 80) return { total: t, grade: 'A+', passed: true };
    if (t >= 70) return { total: t, grade: 'A', passed: true };
    if (t >= 60) return { total: t, grade: 'B+', passed: true };
    if (t >= 50) return { total: t, grade: 'B', passed: true };
    return { total: t, grade: 'C', passed: true };
  }

  // ---------- Icons (Inline SVG) ----------
  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    profile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    students: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    faculty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    courses: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    enroll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 10h8M8 14h5"/></svg>',
    attendance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/></svg>',
    results: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg>',
    reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>',
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 6.5h.01M6 17.5h.01"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  };

  function getNavItems(role) {
    if (role === 'student') {
      return [
        { section: 'Academic Portal', items: [
          { id: 'dashboard', label: 'Dashboard', icon: ICONS.dashboard },
          { id: 'profile', label: 'My Profile', icon: ICONS.profile },
          { id: 'enrollment', label: 'Course Registration', icon: ICONS.enroll },
          { id: 'attendance', label: 'My Attendance', icon: ICONS.attendance },
          { id: 'results', label: 'Exam Results', icon: ICONS.results },
          { id: 'reports', label: 'Transcript Report', icon: ICONS.reports },
        ]},
        { section: 'Campus Directory', items: [
          { id: 'courses', label: 'Departments & Courses', icon: ICONS.courses },
          { id: 'faculty', label: 'Faculty Directory', icon: ICONS.faculty },
          { id: 'services', label: 'Microservices Health', icon: ICONS.system },
        ]},
      ];
    }
    if (role === 'faculty') {
      return [
        { section: 'Faculty Workspace', items: [
          { id: 'dashboard', label: 'Dashboard', icon: ICONS.dashboard },
          { id: 'attendance', label: 'Mark Attendance', icon: ICONS.attendance },
          { id: 'results', label: 'Marks Entry', icon: ICONS.results },
          { id: 'reports', label: 'Performance Reports', icon: ICONS.reports },
        ]},
        { section: 'Academics', items: [
          { id: 'students', label: 'Students', icon: ICONS.students },
          { id: 'courses', label: 'Departments & Courses', icon: ICONS.courses },
          { id: 'faculty', label: 'Faculty Directory', icon: ICONS.faculty },
          { id: 'services', label: 'Microservices Health', icon: ICONS.system },
        ]},
      ];
    }
    return [
      { section: 'Overview', items: [
        { id: 'dashboard', label: 'Dashboard', icon: ICONS.dashboard },
        { id: 'reports', label: 'Performance Reports', icon: ICONS.reports },
      ]},
      { section: 'Management Modules', items: [
        { id: 'students', label: 'Students', icon: ICONS.students },
        { id: 'faculty', label: 'Faculty Management', icon: ICONS.faculty },
        { id: 'courses', label: 'Departments & Courses', icon: ICONS.courses },
        { id: 'enrollment', label: 'Course Enrollments', icon: ICONS.enroll },
        { id: 'attendance', label: 'Attendance', icon: ICONS.attendance },
        { id: 'results', label: 'Marks Entry', icon: ICONS.results },
      ]},
      { section: 'Infrastructure', items: [
        { id: 'services', label: 'Microservices Health', icon: ICONS.system },
      ]},
    ];
  }

  const ROUTE_TITLES = {
    dashboard: ['Dashboard', 'Centralized academic overview'],
    profile: ['Student Profile', 'Personal & academic details'],
    students: ['Student Management', 'Manage student profiles & academic records'],
    faculty: ['Faculty Management', 'Faculty directory, specializations & office hours'],
    courses: ['Departments & Courses', 'Academic departments, curriculum & capacity'],
    enrollment: ['Course Registration & Enrollment', 'Register, view and manage enrolled courses'],
    attendance: ['Attendance Management', 'Track attendance percentage & eligibility'],
    results: ['Examination Results & Marks', 'Internal (40) + External (60) assessment'],
    reports: ['Academic Performance Reports', 'SGPA, CGPA, grade analytics & transcripts'],
    services: ['Microservices Health Monitor', 'Live status of all 6 backend services & gateway'],
  };

  // ---------- Health Polling ----------
  async function loadHealth() {
    try {
      state.health = await API.get('/api/health');
    } catch {
      state.health = { healthyCount: 0, totalServices: 6, services: [] };
    }
  }

  // ---------- Auth Flow ----------
  async function bootstrap() {
    await loadHealth();
    const token = API.getToken();
    if (!token) {
      renderAuth();
      return;
    }
    try {
      const me = await API.get('/api/auth/me');
      state.user = me.user;
      if (state.user.role === 'student') {
        try {
          state.profile = await API.get('/api/students/me');
        } catch {
          state.profile = null;
        }
      }
      await navigate(state.route || 'dashboard');
    } catch {
      API.setToken(null);
      state.user = null;
      renderAuth();
    }
  }

  function renderAuth() {
    const app = document.getElementById('app');
    const healthy = state.health ? `${state.health.healthyCount}/${state.health.totalServices}` : '6/6';
    const svcs = [
      ['AuthService', ':4001'],
      ['StudentService', ':4002'],
      ['FacultyService', ':4003'],
      ['CourseService', ':4004'],
      ['AttendanceService', ':4005'],
      ['ResultService', ':4006'],
    ];

    app.innerHTML = `
      <div class="auth-shell">
        <section class="auth-hero">
          <div class="brand-mark">
            <div class="brand-icon">CC</div>
            <span>CampusCore SMS</span>
          </div>
          <div>
            <h1>Centralized Student Management System</h1>
            <p>A unified microservices academic portal for student profiles, course registration, faculty management, attendance tracking, and semester examination results.</p>
            <div class="service-pill-grid">
              ${svcs.map(([n, p]) => `
                <div class="service-pill">
                  <span><strong>${n}</strong> <span style="opacity:.65">${p}</span></span>
                  <span class="dot" title="Online"></span>
                </div>`).join('')}
            </div>
          </div>
          <div style="font-size:0.84rem;color:#94a3b8;">
            API Gateway active on port 4000 &bull; ${healthy} microservices online
          </div>
        </section>

        <section class="auth-panel">
          <div class="auth-card">
            <div style="margin-bottom:1.1rem;">
              <h2 style="margin:0 0 0.2rem;font-size:1.45rem;letter-spacing:-0.02em;">
                ${state.authTab === 'login' ? 'Sign in to Portal' : 'Student Registration'}
              </h2>
              <p style="margin:0;color:var(--text-muted);font-size:0.88rem;">
                ${state.authTab === 'login' ? 'Access your courses, attendance, and semester results.' : 'Create your student account and academic profile instantly.'}
              </p>
            </div>

            <div class="auth-tabs">
              <button class="auth-tab ${state.authTab === 'login' ? 'active' : ''}" id="tab-login">Login</button>
              <button class="auth-tab ${state.authTab === 'register' ? 'active' : ''}" id="tab-register">Register</button>
            </div>

            ${state.authTab === 'login' ? `
              <form id="login-form">
                <div class="form-group">
                  <label for="login-email">Email Address</label>
                  <input class="input" id="login-email" type="email" required placeholder="aarav.sharma@campus.edu" />
                </div>
                <div class="form-group">
                  <label for="login-password">Password</label>
                  <input class="input" id="login-password" type="password" required placeholder="Enter password" />
                </div>
                <button type="submit" class="btn btn-primary btn-block" id="login-submit">Sign In</button>
              </form>

              <div class="demo-box">
                <div class="demo-box-label">Quick Demo Access</div>
                <div class="demo-grid">
                  <button type="button" class="demo-btn" data-email="aarav.sharma@campus.edu" data-pass="student123">
                    <strong>Student</strong>
                    <small>Aarav (CSE)</small>
                  </button>
                  <button type="button" class="demo-btn" data-email="priya.nair@campus.edu" data-pass="faculty123">
                    <strong>Faculty</strong>
                    <small>Dr. Priya</small>
                  </button>
                  <button type="button" class="demo-btn" data-email="admin@campus.edu" data-pass="admin123">
                    <strong>Admin</strong>
                    <small>Full Access</small>
                  </button>
                </div>
              </div>
            ` : `
              <form id="register-form">
                <div class="form-group">
                  <label for="reg-name">Full Name</label>
                  <input class="input" id="reg-name" required placeholder="e.g., Arjun Mehta" />
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label for="reg-email">Email Address</label>
                    <input class="input" id="reg-email" type="email" required placeholder="arjun@campus.edu" />
                  </div>
                  <div class="form-group">
                    <label for="reg-roll">Roll Number</label>
                    <input class="input" id="reg-roll" required placeholder="CSE26-108" />
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label for="reg-dept">Department</label>
                    <select class="select" id="reg-dept">
                      <option value="CSE">CSE</option>
                      <option value="AIDS">AI & DS</option>
                      <option value="ECE">ECE</option>
                      <option value="ME">ME</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label for="reg-sem">Semester</label>
                    <select class="select" id="reg-sem">
                      ${[1,2,3,4,5,6,7,8].map((s) => `<option value="${s}" ${s === 5 ? 'selected' : ''}>Semester ${s}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label for="reg-phone">Phone</label>
                    <input class="input" id="reg-phone" placeholder="+91 98765 00000" />
                  </div>
                  <div class="form-group">
                    <label for="reg-password">Password</label>
                    <input class="input" id="reg-password" type="password" minlength="6" required placeholder="Min 6 characters" />
                  </div>
                </div>
                <button type="submit" class="btn btn-primary btn-block" id="reg-submit">Create Student Account</button>
              </form>
            `}
          </div>
        </section>
      </div>`;

    document.getElementById('tab-login').onclick = () => { state.authTab = 'login'; renderAuth(); };
    document.getElementById('tab-register').onclick = () => { state.authTab = 'register'; renderAuth(); };

    if (state.authTab === 'login') {
      document.getElementById('login-form').onsubmit = async (e) => {
        e.preventDefault();
        await performLogin(
          document.getElementById('login-email').value.trim(),
          document.getElementById('login-password').value
        );
      };
      document.querySelectorAll('.demo-btn').forEach((btn) => {
        btn.onclick = () => performLogin(btn.dataset.email, btn.dataset.pass);
      });
    } else {
      document.getElementById('register-form').onsubmit = async (e) => {
        e.preventDefault();
        const btn = document.getElementById('reg-submit');
        btn.disabled = true;
        btn.textContent = 'Creating account...';
        try {
          const resp = await API.post('/api/auth/register', {
            fullName: document.getElementById('reg-name').value.trim(),
            email: document.getElementById('reg-email').value.trim(),
            rollNumber: document.getElementById('reg-roll').value.trim().toUpperCase(),
            departmentCode: document.getElementById('reg-dept').value,
            semester: Number(document.getElementById('reg-sem').value),
            phone: document.getElementById('reg-phone').value.trim(),
            password: document.getElementById('reg-password').value,
          });
          API.setToken(resp.token);
          state.user = resp.user;
          state.profile = resp.profile;
          toast('Registration successful! Welcome to CampusCore.', 'success');
          await navigate('dashboard');
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Create Student Account';
        }
      };
    }
  }

  async function performLogin(email, password) {
    try {
      const resp = await API.post('/api/auth/login', { email, password });
      API.setToken(resp.token);
      state.user = resp.user;
      if (state.user.role === 'student') {
        try { state.profile = await API.get('/api/students/me'); } catch { state.profile = null; }
      } else {
        state.profile = null;
      }
      toast(`Welcome back, ${resp.user.fullName}`, 'success');
      await navigate('dashboard');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function logout() {
    API.setToken(null);
    state.user = null;
    state.profile = null;
    state.route = 'dashboard';
    toast('Signed out successfully', 'info');
    renderAuth();
  }

  // ---------- Navigation & Shell ----------
  async function navigate(route) {
    state.route = route;
    state.sidebarOpen = false;
    renderShell('<div class="card" style="text-align:center;padding:2.5rem;color:var(--text-muted);">Loading...</div>');
    try {
      await loadRouteData(route);
      renderShell(renderRouteContent(route));
      bindRouteHandlers(route);
    } catch (err) {
      renderShell(`<div class="alert alert-danger"><strong>Failed to load view:</strong> ${esc(err.message)}</div>`);
    }
  }

  function renderShell(contentHtml) {
    const app = document.getElementById('app');
    const navGroups = getNavItems(state.user.role);
    const [title, subtitle] = ROUTE_TITLES[state.route] || ['Portal', ''];
    const h = state.health;
    const dotClass = !h ? 'warn' : h.healthyCount === h.totalServices ? '' : h.healthyCount > 0 ? 'warn' : 'down';
    const healthText = h ? `${h.healthyCount}/${h.totalServices} Services Online` : 'Checking services...';

    app.innerHTML = `
      <div class="app-shell">
        <aside class="sidebar ${state.sidebarOpen ? 'open' : ''}" id="sidebar">
          <div class="sidebar-brand">
            <div class="brand-icon" style="width:36px;height:36px;font-size:0.95rem;">CC</div>
            <div>
              <h2>CampusCore</h2>
              <small>Student Management</small>
            </div>
          </div>

          ${navGroups.map((g) => `
            <div class="nav-section">
              <div class="nav-section-title">${esc(g.section)}</div>
              ${g.items.map((item) => `
                <button class="nav-item ${state.route === item.id ? 'active' : ''}" data-nav="${item.id}">
                  ${item.icon}
                  <span>${esc(item.label)}</span>
                </button>`).join('')}
            </div>`).join('')}

          <div class="sidebar-footer">
            <button class="health-chip" id="sidebar-health-btn">
              <span class="health-dot ${dotClass}"></span>
              <span>${esc(healthText)}</span>
            </button>
            <button class="nav-item" id="logout-btn">
              ${ICONS.logout}
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        <div class="main-area">
          <header class="topbar">
            <div class="topbar-left">
              <button class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Menu">☰</button>
              <div class="topbar-title">
                <h1>${esc(title)}</h1>
                <p>${esc(subtitle)}</p>
              </div>
            </div>
            <div class="user-pill">
              <div class="user-meta" style="text-align:right;">
                <strong>${esc(state.user.fullName)}</strong>
                <small>${esc(state.user.role)}${state.profile ? ` • ${esc(state.profile.rollNumber)}` : ''}</small>
              </div>
              <div class="avatar">${esc(initials(state.user.fullName))}</div>
            </div>
          </header>

          <main class="content">
            ${contentHtml}
          </main>
        </div>
      </div>`;

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => navigate(btn.dataset.nav);
    });
    document.getElementById('logout-btn').onclick = logout;
    document.getElementById('sidebar-health-btn').onclick = () => navigate('services');
    document.getElementById('mobile-menu-btn').onclick = () => {
      state.sidebarOpen = !state.sidebarOpen;
      document.getElementById('sidebar').classList.toggle('open', state.sidebarOpen);
    };
  }

  // ---------- Data Loading per Route ----------
  async function loadRouteData(route) {
    const role = state.user.role;
    if (route === 'dashboard') {
      if (role === 'student') {
        const stuId = state.profile ? state.profile.id : state.user.profileId;
        const [enr, att, res] = await Promise.all([
          API.get('/api/enrollments'),
          API.get('/api/attendance/summary'),
          API.get(`/api/results/student/${encodeURIComponent(stuId)}`),
        ]);
        state.cache.enrollments = enr.enrollments || [];
        state.cache.attendanceSummary = att;
        state.cache.results = res;
      } else {
        const [overview, courses] = await Promise.all([
          API.get('/api/reports/overview'),
          API.get('/api/courses'),
        ]);
        state.cache.overview = overview;
        state.cache.courses = courses.courses || [];
      }
      await loadHealth();
    } else if (route === 'profile') {
      state.profile = await API.get('/api/students/me');
    } else if (route === 'students') {
      const [stu, dept] = await Promise.all([API.get('/api/students'), API.get('/api/departments')]);
      state.cache.students = stu.students || [];
      state.cache.departments = dept.departments || [];
    } else if (route === 'faculty') {
      const [fac, dept, crs] = await Promise.all([API.get('/api/faculty'), API.get('/api/departments'), API.get('/api/courses')]);
      state.cache.faculty = fac.faculty || [];
      state.cache.departments = dept.departments || [];
      state.cache.courses = crs.courses || [];
    } else if (route === 'courses') {
      const [dept, crs, fac] = await Promise.all([API.get('/api/departments'), API.get('/api/courses'), API.get('/api/faculty')]);
      state.cache.departments = dept.departments || [];
      state.cache.courses = crs.courses || [];
      state.cache.faculty = fac.faculty || [];
    } else if (route === 'enrollment') {
      const calls = [API.get('/api/courses'), API.get('/api/enrollments')];
      if (role !== 'student') calls.push(API.get('/api/students'));
      const [crs, enr, stu] = await Promise.all(calls);
      state.cache.courses = crs.courses || [];
      state.cache.enrollments = enr.enrollments || [];
      if (stu) state.cache.students = stu.students || [];
    } else if (route === 'attendance') {
      if (role === 'student') {
        const stuId = state.profile ? state.profile.id : state.user.profileId;
        const data = await API.get(`/api/attendance/student/${encodeURIComponent(stuId)}`);
        state.cache.attendanceSummary = data;
        state.cache.attendanceRecords = data.records || [];
      } else {
        const [crs, stu, enr, att] = await Promise.all([
          API.get('/api/courses'),
          API.get('/api/students'),
          API.get('/api/enrollments'),
          API.get('/api/attendance'),
        ]);
        state.cache.courses = crs.courses || [];
        state.cache.students = stu.students || [];
        state.cache.enrollments = enr.enrollments || [];
        state.cache.attendanceRecords = att.records || [];
        if (!state.filters.attCourseId && state.cache.courses.length) {
          const sem5 = state.cache.courses.find((c) => c.semester === 5) || state.cache.courses[0];
          state.filters.attCourseId = sem5.id;
        }
      }
    } else if (route === 'results') {
      if (role === 'student') {
        const stuId = state.profile ? state.profile.id : state.user.profileId;
        state.cache.results = await API.get(`/api/results/student/${encodeURIComponent(stuId)}`);
      } else {
        const [crs, enr, stu, res] = await Promise.all([
          API.get('/api/courses'),
          API.get('/api/enrollments'),
          API.get('/api/students'),
          API.get('/api/results'),
        ]);
        state.cache.courses = crs.courses || [];
        state.cache.enrollments = enr.enrollments || [];
        state.cache.students = stu.students || [];
        state.cache.results = res;
        if (!state.filters.marksCourseId && state.cache.courses.length) {
          const sem5 = state.cache.courses.find((c) => c.semester === 5) || state.cache.courses[0];
          state.filters.marksCourseId = sem5.id;
        }
      }
    } else if (route === 'reports') {
      if (role === 'student') {
        const stuId = state.profile ? state.profile.id : state.user.profileId;
        state.cache.studentReport = await API.get(`/api/reports/student/${encodeURIComponent(stuId)}`);
      } else {
        const [overview, stu] = await Promise.all([API.get('/api/reports/overview'), API.get('/api/students')]);
        state.cache.overview = overview;
        state.cache.students = stu.students || [];
        if (!state.filters.reportStudentId && state.cache.students.length) {
          state.filters.reportStudentId = state.cache.students[0].id;
        }
        if (state.filters.reportStudentId) {
          state.cache.studentReport = await API.get(`/api/reports/student/${encodeURIComponent(state.filters.reportStudentId)}`);
        }
      }
    } else if (route === 'services') {
      await loadHealth();
    }
  }

  // ---------- View Renderers ----------
  function renderRouteContent(route) {
    switch (route) {
      case 'dashboard': return state.user.role === 'student' ? renderStudentDashboard() : renderStaffDashboard();
      case 'profile': return renderStudentProfile();
      case 'students': return renderStudentsList();
      case 'faculty': return renderFacultyList();
      case 'courses': return renderDepartmentsAndCourses();
      case 'enrollment': return renderEnrollment();
      case 'attendance': return state.user.role === 'student' ? renderStudentAttendance() : renderStaffAttendance();
      case 'results': return state.user.role === 'student' ? renderStudentResults() : renderStaffMarksEntry();
      case 'reports': return state.user.role === 'student' ? renderStudentReport() : renderStaffReports();
      case 'services': return renderServicesHealth();
      default: return '<div class="card">Page not found</div>';
    }
  }

  // 1. Dashboard (Student)
  function renderStudentDashboard() {
    const p = state.profile || {};
    const att = state.cache.attendanceSummary || { overall: { percentage: 0, attended: 0, totalClasses: 0, eligible: true }, courses: [] };
    const res = state.cache.results || { cgpa: 0, totalCredits: 0, semesters: [] };
    const enr = state.cache.enrollments || [];
    const lowAttCourses = (att.courses || []).filter((c) => !c.eligible);

    return `
      <div class="hero-banner">
        <div>
          <h2>Hello, ${esc(p.fullName || state.user.fullName)}!</h2>
          <p>${esc(p.departmentCode || 'CSE')} &bull; Semester ${esc(p.semester || 5)} &bull; Roll No: <strong>${esc(p.rollNumber || 'N/A')}</strong> &bull; Advisor: ${esc(p.advisorName || 'Faculty')}</p>
        </div>
        <div style="display:flex;gap:0.6rem;flex-wrap:wrap;">
          <button class="btn btn-white" data-quick="enrollment">Register Courses</button>
          <button class="btn" style="background:rgba(255,255,255,0.18);color:#fff;" data-quick="reports">View Transcript</button>
        </div>
      </div>

      ${lowAttCourses.length ? `
        <div class="alert alert-warning">
          <strong>Attendance Shortage Alert:</strong> You are below 75% in <strong>${lowAttCourses.map((c) => `${esc(c.courseCode)} (${c.percentage}%)`).join(', ')}</strong>. Attend upcoming lectures to maintain exam eligibility.
        </div>` : ''}

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Enrolled Courses</div>
          <div class="kpi-value">${enr.length}</div>
          <div class="kpi-sub">${enr.reduce((s, e) => s + Number(e.credits || 3), 0)} credits this term</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Overall Attendance</div>
          <div class="kpi-value" style="color:${att.overall.eligible ? 'var(--success)' : 'var(--warning)'}">${att.overall.percentage}%</div>
          <div class="kpi-sub">${att.overall.attended} / ${att.overall.totalClasses} lectures attended</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Cumulative GPA</div>
          <div class="kpi-value" style="color:var(--primary)">${Number(res.cgpa || 0).toFixed(2)}</div>
          <div class="kpi-sub">Out of 10.00 scale</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Credits Completed</div>
          <div class="kpi-value">${res.totalCredits || 0}</div>
          <div class="kpi-sub">${(res.semesters || []).length} semester(s) evaluated</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Course Attendance</h3>
              <p>Minimum 75% required for semester exams</p>
            </div>
            <button class="btn btn-secondary btn-sm" data-quick="attendance">Details</button>
          </div>
          ${(att.courses || []).length ? `
            <div class="stack" style="gap:0.85rem;">
              ${att.courses.map((c) => `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:0.86rem;margin-bottom:0.3rem;">
                    <span><strong>${esc(c.courseCode)}</strong> — ${esc(c.courseTitle)}</span>
                    <span class="badge ${c.eligible ? 'badge-success' : 'badge-warning'}">${c.percentage}%</span>
                  </div>
                  <div class="progress">
                    <span style="width:${c.percentage}%;background:${c.eligible ? 'var(--success)' : 'var(--warning)'};"></span>
                  </div>
                </div>`).join('')}
            </div>` : '<div class="empty-state">No attendance records yet.</div>'}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3>Latest Semester Results</h3>
              <p>Internal (40) + External (60) breakdown</p>
            </div>
            <button class="btn btn-secondary btn-sm" data-quick="results">All Results</button>
          </div>
          ${(res.semesters || []).length ? (() => {
            const latest = res.semesters[res.semesters.length - 1];
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
                <span class="badge badge-primary">Semester ${latest.semester}</span>
                <strong style="font-size:0.9rem;">SGPA: ${latest.sgpa.toFixed(2)} (${latest.percentage}%)</strong>
              </div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Course</th><th>Total</th><th>Grade</th></tr></thead>
                  <tbody>
                    ${latest.subjects.map((s) => `
                      <tr>
                        <td><strong>${esc(s.courseCode)}</strong><div style="font-size:0.75rem;color:var(--text-muted);">${esc(s.courseTitle)}</div></td>
                        <td><strong>${s.totalMarks}</strong>/100</td>
                        <td><span class="badge ${gradeBadgeClass(s.grade)}">${esc(s.grade)}</span></td>
                      </tr>`).join('')}
                  </tbody>
                </table>
              </div>`;
          })() : '<div class="empty-state">Results have not been published yet.</div>'}
        </div>
      </div>`;
  }

  // 1b. Dashboard (Faculty / Admin)
  function renderStaffDashboard() {
    const ov = state.cache.overview || { metrics: {}, gradeDistribution: {}, coursePerformance: [], topStudents: [] };
    const m = ov.metrics || {};
    const gd = ov.gradeDistribution || {};
    const gradeItems = ['O', 'A+', 'A', 'B+', 'B', 'C', 'F'].map((g) => ({
      label: g,
      value: Number(gd[g] || 0),
      color: g === 'F' ? '#ef4444' : g === 'O' || g === 'A+' ? '#10b981' : '#4f46e5',
    }));

    return `
      <div class="hero-banner">
        <div>
          <h2>${state.user.role === 'admin' ? 'Administrator Command Center' : 'Faculty Academic Workspace'}</h2>
          <p>Signed in as <strong>${esc(state.user.fullName)}</strong> &bull; Live data aggregated across all 6 microservices</p>
        </div>
        <div style="display:flex;gap:0.6rem;flex-wrap:wrap;">
          <button class="btn btn-white" data-quick="attendance">Mark Attendance</button>
          <button class="btn" style="background:rgba(255,255,255,0.18);color:#fff;" data-quick="results">Enter Marks</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Students</div>
          <div class="kpi-value">${m.totalStudents || 0}</div>
          <div class="kpi-sub">Active campus enrollment</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Courses Offered</div>
          <div class="kpi-value">${m.totalCourses || 0}</div>
          <div class="kpi-sub">${m.totalFaculty || 0} faculty members</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Avg Attendance</div>
          <div class="kpi-value" style="color:${(m.averageAttendance || 0) >= 75 ? 'var(--success)' : 'var(--warning)'}">${m.averageAttendance || 0}%</div>
          <div class="kpi-sub">Campus-wide rate</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Pass Rate</div>
          <div class="kpi-value" style="color:var(--primary)">${m.passRate || 0}%</div>
          <div class="kpi-sub">Avg marks: ${m.averageMarks || 0}/100</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div><h3>Grade Distribution</h3><p>Across ${m.totalResults || 0} evaluated course results</p></div>
          </div>
          ${Charts.barChart(gradeItems)}
        </div>
        <div class="card">
          <div class="card-header">
            <div><h3>Top Performing Students</h3><p>Ranked by CGPA</p></div>
            <button class="btn btn-secondary btn-sm" data-quick="reports">Full Report</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Student</th><th>Dept</th><th>Avg</th><th>CGPA</th></tr></thead>
              <tbody>
                ${(ov.topStudents || []).slice(0, 5).map((s) => `
                  <tr>
                    <td><strong>${esc(s.studentName)}</strong><div style="font-size:0.75rem;color:var(--text-muted);">${esc(s.studentRoll)}</div></td>
                    <td><span class="badge badge-neutral">${esc(s.departmentCode)}</span></td>
                    <td>${s.averageMarks}%</td>
                    <td><strong style="color:var(--primary);">${s.cgpa.toFixed(2)}</strong></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // 2. Student Profile Management
  function renderStudentProfile() {
    const p = state.profile || {};
    return `
      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <div class="card-header">
            <div><h3>Academic Profile</h3><p>Managed by StudentService (read-only academic fields)</p></div>
            <span class="badge badge-success">${esc(p.status || 'Active')}</span>
          </div>
          <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.25rem;padding-bottom:1.1rem;border-bottom:1px solid var(--border);">
            <div class="avatar" style="width:58px;height:58px;font-size:1.3rem;border-radius:14px;">${esc(initials(p.fullName))}</div>
            <div>
              <h2 style="margin:0;font-size:1.2rem;">${esc(p.fullName)}</h2>
              <p style="margin:0.15rem 0 0;color:var(--text-muted);font-size:0.86rem;">${esc(p.rollNumber)} &bull; ${esc(p.email)}</p>
            </div>
          </div>
          <div class="profile-kv">
            <div class="kv-item"><small>Department</small><span>${esc(p.departmentCode)}</span></div>
            <div class="kv-item"><small>Semester</small><span>Semester ${esc(p.semester)}</span></div>
            <div class="kv-item"><small>Batch</small><span>${esc(p.batch)}</span></div>
            <div class="kv-item"><small>Faculty Advisor</small><span>${esc(p.advisorName)}</span></div>
            <div class="kv-item"><small>CGPA</small><span>${Number(p.cgpa || 0).toFixed(2)} / 10.00</span></div>
            <div class="kv-item"><small>Blood Group</small><span>${esc(p.bloodGroup || '—')}</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div><h3>Update Personal Details</h3><p>Keep your contact and guardian details up to date</p></div>
          </div>
          <form id="profile-update-form">
            <div class="form-row">
              <div class="form-group">
                <label>Phone Number</label>
                <input class="input" id="pf-phone" value="${esc(p.phone)}" />
              </div>
              <div class="form-group">
                <label>Date of Birth</label>
                <input class="input" id="pf-dob" type="date" value="${esc(p.dateOfBirth)}" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Gender</label>
                <select class="select" id="pf-gender">
                  ${['', 'Male', 'Female', 'Other'].map((g) => `<option value="${g}" ${p.gender === g ? 'selected' : ''}>${g || 'Select'}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Blood Group</label>
                <input class="input" id="pf-blood" value="${esc(p.bloodGroup)}" placeholder="O+" />
              </div>
            </div>
            <div class="form-group">
              <label>Address</label>
              <textarea class="textarea" id="pf-address" rows="2">${esc(p.address)}</textarea>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Guardian Name</label>
                <input class="input" id="pf-gname" value="${esc(p.guardianName)}" />
              </div>
              <div class="form-group">
                <label>Guardian Phone</label>
                <input class="input" id="pf-gphone" value="${esc(p.guardianPhone)}" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Save Profile Changes</button>
          </form>
        </div>
      </div>`;
  }

  // 2b. Students List (Admin / Faculty)
  function renderStudentsList() {
    const isAdmin = state.user.role === 'admin';
    const q = state.filters.studentSearch.toLowerCase();
    const deptFilter = state.filters.studentDept;
    const filtered = state.cache.students.filter((s) => {
      if (deptFilter && s.departmentCode !== deptFilter) return false;
      if (q && !`${s.fullName} ${s.rollNumber} ${s.email} ${s.departmentCode}`.toLowerCase().includes(q)) return false;
      return true;
    });

    return `
      <div class="card">
        <div class="card-header">
          <div><h3>Student Directory (${filtered.length})</h3><p>Centralized records managed by StudentService</p></div>
          ${isAdmin ? '<button class="btn btn-primary" id="btn-add-student">+ Add Student</button>' : ''}
        </div>
        <div class="toolbar">
          <input class="input search-input" id="stu-search" placeholder="Search by name, roll number, or email..." value="${esc(state.filters.studentSearch)}" />
          <select class="select" id="stu-dept-filter" style="width:170px;">
            <option value="">All Departments</option>
            ${state.cache.departments.map((d) => `<option value="${esc(d.code)}" ${deptFilter === d.code ? 'selected' : ''}>${esc(d.code)} — ${esc(d.name)}</option>`).join('')}
          </select>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Roll No</th><th>Student</th><th>Department</th><th>Semester</th><th>Phone</th><th>Status</th>${isAdmin ? '<th>Actions</th>' : ''}</tr></thead>
            <tbody>
              ${filtered.length ? filtered.map((s) => `
                <tr>
                  <td><strong>${esc(s.rollNumber)}</strong></td>
                  <td><strong>${esc(s.fullName)}</strong><div style="font-size:0.75rem;color:var(--text-muted);">${esc(s.email)}</div></td>
                  <td><span class="badge badge-primary">${esc(s.departmentCode)}</span></td>
                  <td>Sem ${esc(s.semester)}</td>
                  <td>${esc(s.phone || '—')}</td>
                  <td><span class="badge ${s.status === 'Active' ? 'badge-success' : 'badge-neutral'}">${esc(s.status)}</span></td>
                  ${isAdmin ? `
                    <td>
                      <div style="display:flex;gap:0.35rem;">
                        <button class="btn btn-secondary btn-sm" data-edit-stu="${esc(s.id)}">Edit</button>
                        <button class="btn btn-danger btn-sm" data-del-stu="${esc(s.id)}">Delete</button>
                      </div>
                    </td>` : ''}
                </tr>`).join('') : '<tr><td colspan="7" class="empty-state">No students match your search.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  // 3. Department & Course Management
  function renderDepartmentsAndCourses() {
    const isAdmin = state.user.role === 'admin';
    const tab = state.filters.catalogTab;
    const q = state.filters.courseSearch.toLowerCase();
    const deptFilter = state.filters.courseDept;

    const filteredCourses = state.cache.courses.filter((c) => {
      if (deptFilter && c.departmentCode !== deptFilter) return false;
      if (q && !`${c.code} ${c.title} ${c.facultyName}`.toLowerCase().includes(q)) return false;
      return true;
    });

    return `
      <div class="tabs">
        <button class="tab-btn ${tab === 'courses' ? 'active' : ''}" id="cat-tab-courses">Courses (${state.cache.courses.length})</button>
        <button class="tab-btn ${tab === 'departments' ? 'active' : ''}" id="cat-tab-depts">Departments (${state.cache.departments.length})</button>
      </div>

      ${tab === 'departments' ? `
        <div class="card">
          <div class="card-header">
            <div><h3>Academic Departments</h3><p>Managed by CourseService</p></div>
            ${isAdmin ? '<button class="btn btn-primary" id="btn-add-dept">+ Add Department</button>' : ''}
          </div>
          <div class="grid-2">
            ${state.cache.departments.map((d) => `
              <div class="course-card">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="badge badge-primary">${esc(d.code)}</span>
                  <span class="badge badge-neutral">${d.courseCount || 0} courses</span>
                </div>
                <h4>${esc(d.name)}</h4>
                <p style="margin:0;font-size:0.84rem;color:var(--text-muted);">${esc(d.description || 'Academic department.')}</p>
                <div class="course-meta">
                  <span>HOD: <strong>${esc(d.hodName || 'TBA')}</strong></span>
                  <span>Location: ${esc(d.building || 'Campus')} &bull; Est. ${esc(d.establishedYear)}</span>
                </div>
                ${isAdmin ? `
                  <div class="course-footer">
                    <button class="btn btn-danger btn-sm" data-del-dept="${esc(d.id)}">Remove</button>
                  </div>` : ''}
              </div>`).join('')}
          </div>
        </div>
      ` : `
        <div class="card">
          <div class="card-header">
            <div><h3>Course Catalog (${filteredCourses.length})</h3><p>Browse core & elective offerings across semesters</p></div>
            ${isAdmin ? '<button class="btn btn-primary" id="btn-add-course">+ Add Course</button>' : ''}
          </div>
          <div class="toolbar">
            <input class="input search-input" id="crs-search" placeholder="Search code, title, or faculty..." value="${esc(state.filters.courseSearch)}" />
            <select class="select" id="crs-dept-filter" style="width:160px;">
              <option value="">All Depts</option>
              ${state.cache.departments.map((d) => `<option value="${esc(d.code)}" ${deptFilter === d.code ? 'selected' : ''}>${esc(d.code)}</option>`).join('')}
            </select>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Code</th><th>Course Title</th><th>Dept / Sem</th><th>Credits</th><th>Faculty</th><th>Seats</th>${isAdmin ? '<th>Actions</th>' : ''}</tr></thead>
              <tbody>
                ${filteredCourses.map((c) => `
                  <tr>
                    <td><strong>${esc(c.code)}</strong></td>
                    <td><strong>${esc(c.title)}</strong><div style="font-size:0.75rem;color:var(--text-muted);">${esc(c.schedule)} &bull; ${esc(c.room)}</div></td>
                    <td><span class="badge badge-primary">${esc(c.departmentCode)}</span> <span class="badge badge-neutral">Sem ${c.semester}</span></td>
                    <td>${c.credits}</td>
                    <td>${esc(c.facultyName)}</td>
                    <td><strong>${c.enrolledCount}</strong> / ${c.capacity}</td>
                    ${isAdmin ? `
                      <td>
                        <div style="display:flex;gap:0.35rem;">
                          <button class="btn btn-secondary btn-sm" data-edit-crs="${esc(c.id)}">Edit</button>
                          <button class="btn btn-danger btn-sm" data-del-crs="${esc(c.id)}">Delete</button>
                        </div>
                      </td>` : ''}
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`}`;
  }

  // 4. Faculty Management
  function renderFacultyList() {
    const isAdmin = state.user.role === 'admin';
    const q = state.filters.facultySearch.toLowerCase();
    const filtered = state.cache.faculty.filter((f) =>
      !q || `${f.fullName} ${f.employeeId} ${f.departmentCode} ${f.specialization}`.toLowerCase().includes(q)
    );

    return `
      <div class="card">
        <div class="card-header">
          <div><h3>Faculty Members (${filtered.length})</h3><p>Managed by FacultyService</p></div>
          ${isAdmin ? '<button class="btn btn-primary" id="btn-add-faculty">+ Add Faculty</button>' : ''}
        </div>
        <div class="toolbar">
          <input class="input search-input" id="fac-search" placeholder="Search faculty by name, department, or specialization..." value="${esc(state.filters.facultySearch)}" />
        </div>
        <div class="grid-3">
          ${filtered.map((f) => {
            const assigned = state.cache.courses.filter((c) => c.facultyId === f.id);
            return `
              <div class="course-card">
                <div style="display:flex;align-items:center;gap:0.75rem;">
                  <div class="avatar" style="width:42px;height:42px;">${esc(initials(f.fullName))}</div>
                  <div>
                    <h4 style="font-size:0.94rem;">${esc(f.fullName)}</h4>
                    <small style="color:var(--text-muted);">${esc(f.designation)}</small>
                  </div>
                </div>
                <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                  <span class="badge badge-primary">${esc(f.departmentCode)}</span>
                  <span class="badge badge-neutral">${esc(f.employeeId)}</span>
                </div>
                <div class="course-meta">
                  <span><strong>Specialization:</strong> ${esc(f.specialization || 'General')}</span>
                  <span><strong>Qualification:</strong> ${esc(f.qualification || '—')}</span>
                  <span><strong>Office:</strong> ${esc(f.officeRoom || '—')} &bull; ${esc(f.officeHours || '')}</span>
                  <span><strong>Courses:</strong> ${assigned.map((c) => c.code).join(', ') || 'None'}</span>
                </div>
                ${isAdmin ? `
                  <div class="course-footer">
                    <button class="btn btn-secondary btn-sm" data-edit-fac="${esc(f.id)}">Edit</button>
                    <button class="btn btn-danger btn-sm" data-del-fac="${esc(f.id)}">Delete</button>
                  </div>` : ''}
              </div>`;
          }).join('')}
        </div>
      </div>`;
  }

  // 5. Student Course Enrollment
  function renderEnrollment() {
    const isStudent = state.user.role === 'student';
    const enrolledMap = new Map();
    if (isStudent) {
      state.cache.enrollments.forEach((e) => enrolledMap.set(e.courseId, e));
    }

    if (isStudent) {
      const openCourses = state.cache.courses.filter((c) => c.semester === Number(state.profile?.semester || 5) && !enrolledMap.has(c.id));
      const myEnr = state.cache.enrollments;
      return `
        <div class="stack">
          <div class="card">
            <div class="card-header">
              <div><h3>My Registered Courses (${myEnr.length})</h3><p>Total credits enrolled: <strong>${myEnr.reduce((s, e) => s + Number(e.credits || 3), 0)}</strong></p></div>
            </div>
            ${myEnr.length ? `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Course</th><th>Faculty</th><th>Credits</th><th>Schedule</th><th>Enrolled On</th><th>Action</th></tr></thead>
                  <tbody>
                    ${myEnr.map((e) => `
                      <tr>
                        <td><strong>${esc(e.courseCode)}</strong> — ${esc(e.courseTitle)}</td>
                        <td>${esc(e.course?.facultyName || 'TBA')}</td>
                        <td>${e.credits}</td>
                        <td>${esc(e.course?.schedule || '—')}</td>
                        <td>${esc(e.enrolledOn || '')}</td>
                        <td><button class="btn btn-danger btn-sm" data-drop-enr="${esc(e.id)}" data-drop-code="${esc(e.courseCode)}">Drop</button></td>
                      </tr>`).join('')}
                  </tbody>
                </table>
              </div>` : '<div class="empty-state">You have not registered for any courses yet.</div>'}
          </div>

          <div class="card">
            <div class="card-header">
              <div><h3>Available Courses for Registration</h3><p>Semester ${esc(state.profile?.semester || 5)} courses with open seats</p></div>
            </div>
            ${openCourses.length ? `
              <div class="grid-3">
                ${openCourses.map((c) => `
                  <div class="course-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span class="badge badge-primary">${esc(c.code)}</span>
                      <span class="badge ${c.type === 'Core' ? 'badge-neutral' : 'badge-success'}">${esc(c.type)}</span>
                    </div>
                    <h4>${esc(c.title)}</h4>
                    <div class="course-meta">
                      <span>Faculty: ${esc(c.facultyName)}</span>
                      <span>Credits: ${c.credits} &bull; ${esc(c.schedule)}</span>
                      <span>Seats Available: <strong>${c.seatsAvailable}</strong> / ${c.capacity}</span>
                    </div>
                    <div class="course-footer">
                      <span style="font-size:0.78rem;color:var(--text-muted);">${esc(c.departmentCode)} Dept</span>
                      <button class="btn btn-primary btn-sm" data-enroll-course="${esc(c.id)}" ${c.seatsAvailable <= 0 ? 'disabled' : ''}>
                        ${c.seatsAvailable <= 0 ? 'Full' : 'Register'}
                      </button>
                    </div>
                  </div>`).join('')}
              </div>` : '<div class="empty-state"><h4>All caught up!</h4>You are registered in all available courses for this semester.</div>'}
          </div>
        </div>`;
    }

    // Admin enrollment management
    return `
      <div class="card">
        <div class="card-header">
          <div><h3>Course Enrollments (${state.cache.enrollments.length})</h3><p>Register or drop students in courses</p></div>
          <button class="btn btn-primary" id="btn-admin-enroll">+ Enroll Student</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Student</th><th>Course</th><th>Semester</th><th>Credits</th><th>Enrolled On</th><th>Action</th></tr></thead>
            <tbody>
              ${state.cache.enrollments.map((e) => `
                <tr>
                  <td><strong>${esc(e.studentName)}</strong><div style="font-size:0.75rem;color:var(--text-muted);">${esc(e.studentRoll)}</div></td>
                  <td><strong>${esc(e.courseCode)}</strong> — ${esc(e.courseTitle)}</td>
                  <td>Sem ${e.semester}</td>
                  <td>${e.credits}</td>
                  <td>${esc(e.enrolledOn)}</td>
                  <td><button class="btn btn-danger btn-sm" data-drop-enr="${esc(e.id)}" data-drop-code="${esc(e.courseCode)}">Drop</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  // 6a. Attendance (Student)
  function renderStudentAttendance() {
    const data = state.cache.attendanceSummary || { overall: { percentage: 0, attended: 0, totalClasses: 0, absent: 0, eligible: true }, courses: [] };
    const ov = data.overall;
    const color = ov.percentage >= 75 ? '#059669' : '#d97706';

    return `
      <div class="grid-2" style="grid-template-columns:300px 1fr;align-items:start;margin-bottom:1.15rem;">
        <div class="card" style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:0.75rem;">
          ${Charts.donutChart(ov.percentage, 'Overall', color, 152)}
          <span class="badge ${ov.eligible ? 'badge-success' : 'badge-warning'}">${ov.eligible ? 'Eligible for Exams' : 'Shortage Warning (<75%)'}</span>
          <div style="font-size:0.84rem;color:var(--text-muted);">
            <strong>${ov.attended}</strong> attended &bull; <strong>${ov.absent}</strong> absent &bull; <strong>${ov.totalClasses}</strong> total
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div><h3>Subject-Wise Attendance Breakdown</h3><p>Courses below 75% display how many consecutive classes are needed to recover</p></div>
          </div>
          <div class="stack" style="gap:0.95rem;">
            ${(data.courses || []).map((c) => `
              <div style="padding:0.85rem;border:1px solid var(--border);border-radius:10px;background:var(--surface-subtle);">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;flex-wrap:wrap;gap:0.5rem;">
                  <div><strong>${esc(c.courseCode)}</strong> — ${esc(c.courseTitle)}</div>
                  <span class="badge ${c.eligible ? 'badge-success' : 'badge-danger'}">${c.percentage}% (${c.attended}/${c.total})</span>
                </div>
                <div class="progress">
                  <span style="width:${c.percentage}%;background:${c.eligible ? 'var(--success)' : 'var(--danger)'};"></span>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-top:0.35rem;">
                  <span>Present: ${c.present} &bull; Late: ${c.late} &bull; Absent: ${c.absent}</span>
                  ${c.eligible
                    ? '<span style="color:var(--success);font-weight:600;">Meets 75% requirement</span>'
                    : `<span style="color:var(--danger);font-weight:600;">Need ${c.classesNeededFor75} consecutive classes for 75%</span>`}
                </div>
              </div>`).join('')}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div><h3>Recent Attendance Log</h3><p>Latest recorded sessions from AttendanceService</p></div></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Course</th><th>Session</th><th>Status</th><th>Marked By</th></tr></thead>
            <tbody>
              ${(state.cache.attendanceRecords || []).slice(0, 20).map((r) => `
                <tr>
                  <td>${esc(r.date)}</td>
                  <td><strong>${esc(r.courseCode)}</strong> — ${esc(r.courseTitle)}</td>
                  <td>${esc(r.session)}</td>
                  <td><span class="badge ${r.status === 'Present' ? 'badge-success' : r.status === 'Late' ? 'badge-warning' : 'badge-danger'}">${esc(r.status)}</span></td>
                  <td>${esc(r.markedBy)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  // 6b. Attendance Marking (Faculty / Admin)
  function renderStaffAttendance() {
    const courseId = state.filters.attCourseId;
    const course = state.cache.courses.find((c) => c.id === courseId);
    const enrolled = state.cache.enrollments.filter((e) => e.courseId === courseId);
    const existingMap = new Map();
    state.cache.attendanceRecords
      .filter((r) => r.courseId === courseId && r.date === state.filters.attDate && r.session === state.filters.attSession)
      .forEach((r) => existingMap.set(r.studentId, r.status));

    return `
      <div class="card">
        <div class="card-header">
          <div><h3>Mark Class Attendance</h3><p>Bulk save session attendance to AttendanceService</p></div>
          <div style="display:flex;gap:0.5rem;">
            <button class="btn btn-secondary btn-sm" id="btn-all-present">Mark All Present</button>
            <button class="btn btn-primary" id="btn-save-attendance">Save Attendance</button>
          </div>
        </div>
        <div class="toolbar">
          <select class="select" id="att-course-sel" style="min-width:260px;flex:1;">
            ${state.cache.courses.map((c) => `<option value="${esc(c.id)}" ${c.id === courseId ? 'selected' : ''}>${esc(c.code)} — ${esc(c.title)} (Sem ${c.semester})</option>`).join('')}
          </select>
          <input class="input" type="date" id="att-date" value="${esc(state.filters.attDate)}" style="width:170px;" />
          <input class="input" id="att-session" value="${esc(state.filters.attSession)}" placeholder="Lecture 1" style="width:160px;" />
        </div>

        ${enrolled.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Roll No</th><th>Student Name</th><th>Status</th></tr></thead>
              <tbody>
                ${enrolled.map((e) => {
                  const currentStatus = existingMap.get(e.studentId) || 'Present';
                  return `
                    <tr data-att-row data-stu-id="${esc(e.studentId)}" data-stu-name="${esc(e.studentName)}" data-stu-roll="${esc(e.studentRoll)}">
                      <td><strong>${esc(e.studentRoll)}</strong></td>
                      <td>${esc(e.studentName)}</td>
                      <td>
                        <div class="status-group" data-status="${currentStatus}">
                          ${['Present', 'Late', 'Absent'].map((st) => `
                            <button type="button" class="status-btn ${currentStatus === st ? `active-${st}` : ''}" data-set-status="${st}">${st}</button>`).join('')}
                        </div>
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : `<div class="empty-state">No students are currently enrolled in ${esc(course ? course.code : 'this course')}.</div>`}
      </div>`;
  }

  // 7a. Results (Student)
  function renderStudentResults() {
    const data = state.cache.results || { cgpa: 0, semesters: [] };
    if (!data.semesters || data.semesters.length === 0) {
      return '<div class="card empty-state"><h4>No Results Published Yet</h4>Check back after semester examinations are evaluated.</div>';
    }
    return `
      <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
        <div class="kpi-card">
          <div class="kpi-label">Cumulative GPA</div>
          <div class="kpi-value" style="color:var(--primary);">${Number(data.cgpa || 0).toFixed(2)}</div>
          <div class="kpi-sub">Overall CGPA</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Courses Passed</div>
          <div class="kpi-value" style="color:var(--success);">${data.passedCourses} / ${data.totalCourses}</div>
          <div class="kpi-sub">${data.failedCourses ? `${data.failedCourses} backlog(s)` : 'All clear'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Credits</div>
          <div class="kpi-value">${data.totalCredits}</div>
          <div class="kpi-sub">${data.semesters.length} semester(s)</div>
        </div>
      </div>

      <div class="stack">
        ${data.semesters.map((sem) => `
          <div class="card">
            <div class="card-header">
              <div>
                <h3>Semester ${sem.semester} Examination Results</h3>
                <p>Marks: <strong>${sem.totalMarks} / ${sem.maxMarks}</strong> (${sem.percentage}%) &bull; Credits: ${sem.totalCredits}</p>
              </div>
              <div style="display:flex;gap:0.5rem;align-items:center;">
                <span class="badge ${sem.passedAll ? 'badge-success' : 'badge-danger'}">${sem.passedAll ? 'PASS' : 'NEEDS RE-EXAM'}</span>
                <span class="badge badge-primary" style="font-size:0.86rem;padding:0.3rem 0.75rem;">SGPA: ${sem.sgpa.toFixed(2)}</span>
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Code</th><th>Course</th><th>Cr</th><th>Internal (40)</th><th>External (60)</th><th>Total (100)</th><th>Grade</th><th>Status</th></tr></thead>
                <tbody>
                  ${sem.subjects.map((s) => `
                    <tr>
                      <td><strong>${esc(s.courseCode)}</strong></td>
                      <td>${esc(s.courseTitle)}</td>
                      <td>${s.credits}</td>
                      <td>${s.internalMarks}</td>
                      <td>${s.externalMarks}</td>
                      <td><strong>${s.totalMarks}</strong></td>
                      <td><span class="badge ${gradeBadgeClass(s.grade)}">${esc(s.grade)} (${s.gradePoint})</span></td>
                      <td><span class="badge ${s.passed ? 'badge-success' : 'badge-danger'}">${s.passed ? 'Pass' : 'Fail'}</span></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>`).join('')}
      </div>`;
  }

  // 7b. Marks Entry (Faculty / Admin)
  function renderStaffMarksEntry() {
    const courseId = state.filters.marksCourseId;
    const course = state.cache.courses.find((c) => c.id === courseId);
    const enrolled = state.cache.enrollments.filter((e) => e.courseId === courseId);
    const resMap = new Map();
    ((state.cache.results && state.cache.results.results) || [])
      .filter((r) => r.courseId === courseId)
      .forEach((r) => resMap.set(r.studentId, r));

    return `
      <div class="card">
        <div class="card-header">
          <div><h3>Internal & External Marks Entry</h3><p>Internal (0–40) + External (0–60) &bull; Grades auto-computed by ResultService</p></div>
        </div>
        <div class="toolbar">
          <select class="select" id="marks-course-sel" style="min-width:280px;max-width:460px;">
            ${state.cache.courses.map((c) => `<option value="${esc(c.id)}" ${c.id === courseId ? 'selected' : ''}>${esc(c.code)} — ${esc(c.title)} (Sem ${c.semester})</option>`).join('')}
          </select>
        </div>

        ${enrolled.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Roll No</th><th>Student</th><th>Internal (40)</th><th>External (60)</th><th>Total</th><th>Grade</th><th>Action</th></tr></thead>
              <tbody>
                ${enrolled.map((e) => {
                  const rec = resMap.get(e.studentId);
                  const intVal = rec ? rec.internalMarks : 30;
                  const extVal = rec ? rec.externalMarks : 45;
                  const g = computeLocalGrade(intVal, extVal);
                  return `
                    <tr data-marks-row="${esc(e.studentId)}" data-stu-name="${esc(e.studentName)}" data-stu-roll="${esc(e.studentRoll)}">
                      <td><strong>${esc(e.studentRoll)}</strong></td>
                      <td>${esc(e.studentName)}</td>
                      <td><input class="input marks-input" type="number" min="0" max="40" data-internal value="${intVal}" /></td>
                      <td><input class="input marks-input" type="number" min="0" max="60" data-external value="${extVal}" /></td>
                      <td><strong data-total>${g.total}</strong>/100</td>
                      <td><span class="badge ${gradeBadgeClass(g.grade)}" data-grade>${g.grade}</span></td>
                      <td><button class="btn btn-primary btn-sm" data-save-mark="${esc(e.studentId)}">Save</button></td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : `<div class="empty-state">No students enrolled in ${esc(course ? course.code : 'this course')}.</div>`}
      </div>`;
  }

  // 8a. Printable Transcript Report (Student)
  function renderStudentReport() {
    const rep = state.cache.studentReport;
    if (!rep || !rep.student) {
      return '<div class="card empty-state">Academic report is unavailable.</div>';
    }
    return renderTranscriptMarkup(rep, true);
  }

  function renderTranscriptMarkup(rep, showPrintBtn) {
    const s = rep.student;
    return `
      <div class="card" style="padding:1.75rem;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid var(--text);padding-bottom:1rem;margin-bottom:1.25rem;flex-wrap:wrap;gap:1rem;">
          <div>
            <div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.1em;color:var(--primary);font-weight:700;">CampusCore University Portal</div>
            <h2 style="margin:0.15rem 0;font-size:1.5rem;">Academic Performance Transcript</h2>
            <small style="color:var(--text-muted);">Generated on ${new Date(rep.generatedAt).toLocaleString()}</small>
          </div>
          ${showPrintBtn ? '<button class="btn btn-primary no-print" onclick="window.print()">Print / Save PDF</button>' : ''}
        </div>

        <div class="profile-kv" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:1.4rem;background:var(--surface-subtle);padding:1rem;border-radius:10px;border:1px solid var(--border);">
          <div class="kv-item"><small>Student Name</small><span>${esc(s.fullName)}</span></div>
          <div class="kv-item"><small>Roll Number</small><span>${esc(s.rollNumber)}</span></div>
          <div class="kv-item"><small>Department</small><span>${esc(s.departmentCode)} (Sem ${esc(s.semester)})</span></div>
          <div class="kv-item"><small>Cumulative GPA</small><span style="color:var(--primary);font-size:1.1rem;">${rep.cgpa.toFixed(2)} / 10</span></div>
        </div>

        ${rep.attendance ? `
          <div style="margin-bottom:1.3rem;display:flex;gap:1rem;align-items:center;flex-wrap:wrap;">
            <span class="badge ${rep.attendance.overall.eligible ? 'badge-success' : 'badge-warning'}">
              Overall Attendance: ${rep.attendance.overall.percentage}% (${rep.attendance.overall.attended}/${rep.attendance.overall.totalClasses})
            </span>
            <span class="badge badge-neutral">Credits Earned: ${rep.totalCredits}</span>
            <span class="badge badge-success">Passed: ${rep.passedCourses}</span>
            ${rep.failedCourses ? `<span class="badge badge-danger">Backlogs: ${rep.failedCourses}</span>` : ''}
          </div>` : ''}

        ${(rep.semesters || []).map((sem) => `
          <div style="margin-bottom:1.3rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.45rem;">
              <h4 style="margin:0;">Semester ${sem.semester}</h4>
              <span style="font-size:0.86rem;"><strong>SGPA: ${sem.sgpa.toFixed(2)}</strong> &bull; ${sem.totalMarks}/${sem.maxMarks} (${sem.percentage}%)</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Code</th><th>Course Title</th><th>Cr</th><th>Internal</th><th>External</th><th>Total</th><th>Grade</th></tr></thead>
                <tbody>
                  ${sem.subjects.map((sub) => `
                    <tr>
                      <td><strong>${esc(sub.courseCode)}</strong></td>
                      <td>${esc(sub.courseTitle)}</td>
                      <td>${sub.credits}</td>
                      <td>${sub.internalMarks}</td>
                      <td>${sub.externalMarks}</td>
                      <td><strong>${sub.totalMarks}</strong></td>
                      <td><span class="badge ${gradeBadgeClass(sub.grade)}">${esc(sub.grade)}</span></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>`).join('')}
      </div>`;
  }

  // 8b. Institutional Reports (Faculty / Admin)
  function renderStaffReports() {
    const ov = state.cache.overview || { metrics: {}, gradeDistribution: {}, coursePerformance: [], topStudents: [] };
    const m = ov.metrics || {};

    return `
      <div class="stack">
        <div class="card">
          <div class="card-header">
            <div><h3>Course-Wise Performance Analytics</h3><p>Pass rate, average, highest, and lowest marks across courses</p></div>
            <button class="btn btn-secondary no-print" onclick="window.print()">Print Report</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Course</th><th>Dept / Sem</th><th>Evaluated</th><th>Avg</th><th>Highest</th><th>Lowest</th><th>Pass Rate</th></tr></thead>
              <tbody>
                ${(ov.coursePerformance || []).map((c) => `
                  <tr>
                    <td><strong>${esc(c.courseCode)}</strong> — ${esc(c.courseTitle)}</td>
                    <td>${esc(c.departmentCode)} / Sem ${c.semester}</td>
                    <td>${c.studentsEvaluated}</td>
                    <td><strong>${c.averageMarks}</strong></td>
                    <td style="color:var(--success);font-weight:600;">${c.highestMarks}</td>
                    <td style="color:var(--danger);font-weight:600;">${c.lowestMarks}</td>
                    <td><span class="badge ${c.passRate >= 80 ? 'badge-success' : 'badge-warning'}">${c.passRate}%</span></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header no-print">
            <div><h3>Individual Student Transcript Viewer</h3><p>Select any student to generate their consolidated academic report</p></div>
            <select class="select" id="report-stu-sel" style="width:280px;">
              ${state.cache.students.map((s) => `<option value="${esc(s.id)}" ${s.id === state.filters.reportStudentId ? 'selected' : ''}>${esc(s.rollNumber)} — ${esc(s.fullName)}</option>`).join('')}
            </select>
          </div>
          ${state.cache.studentReport && state.cache.studentReport.student
            ? renderTranscriptMarkup(state.cache.studentReport, false)
            : '<div class="empty-state">Select a student to view transcript.</div>'}
        </div>
      </div>`;
  }

  // Services Health View
  function renderServicesHealth() {
    const h = state.health || { healthyCount: 0, totalServices: 6, services: [] };
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3>Microservices Architecture Status (${h.healthyCount}/${h.totalServices} Online)</h3>
            <p>All requests are routed through the API Gateway on port 4000</p>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-refresh-health">Refresh Status</button>
        </div>
        <div class="grid-3">
          ${(h.services || []).map((svc) => `
            <div class="course-card">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${esc(svc.name)}</strong>
                <span class="badge ${svc.status === 'ok' ? 'badge-success' : 'badge-danger'}">${svc.status === 'ok' ? 'ONLINE' : 'OFFLINE'}</span>
              </div>
              <div class="course-meta">
                <span>Port: <strong>${svc.port}</strong></span>
                <span>Latency: <strong>${svc.latencyMs} ms</strong></span>
                <span>Uptime: <strong>${svc.details ? svc.details.uptime : 0}s</strong></span>
              </div>
            </div>`).join('')}
        </div>
      </div>`;
  }

  // ---------- Event Binding ----------
  function bindRouteHandlers(route) {
    document.querySelectorAll('[data-quick]').forEach((b) => {
      b.onclick = () => navigate(b.dataset.quick);
    });

    if (route === 'profile') {
      const form = document.getElementById('profile-update-form');
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          try {
            const updated = await API.put(`/api/students/${state.profile.id}`, {
              phone: document.getElementById('pf-phone').value.trim(),
              dateOfBirth: document.getElementById('pf-dob').value,
              gender: document.getElementById('pf-gender').value,
              bloodGroup: document.getElementById('pf-blood').value.trim(),
              address: document.getElementById('pf-address').value.trim(),
              guardianName: document.getElementById('pf-gname').value.trim(),
              guardianPhone: document.getElementById('pf-gphone').value.trim(),
            });
            state.profile = updated;
            toast('Profile updated successfully', 'success');
            navigate('profile');
          } catch (err) { toast(err.message, 'error'); }
        };
      }
    }

    if (route === 'students') {
      const search = document.getElementById('stu-search');
      const dept = document.getElementById('stu-dept-filter');
      if (search) search.oninput = (e) => { state.filters.studentSearch = e.target.value; renderShell(renderStudentsList()); bindRouteHandlers('students'); };
      if (dept) dept.onchange = (e) => { state.filters.studentDept = e.target.value; renderShell(renderStudentsList()); bindRouteHandlers('students'); };
      const addBtn = document.getElementById('btn-add-student');
      if (addBtn) addBtn.onclick = () => openStudentModal(null);
      document.querySelectorAll('[data-edit-stu]').forEach((b) => {
        b.onclick = () => openStudentModal(state.cache.students.find((s) => s.id === b.dataset.editStu));
      });
      document.querySelectorAll('[data-del-stu]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm('Delete this student profile?')) return;
          try { await API.del(`/api/students/${b.dataset.delStu}`); toast('Student deleted', 'success'); navigate('students'); }
          catch (err) { toast(err.message, 'error'); }
        };
      });
    }

    if (route === 'faculty') {
      const search = document.getElementById('fac-search');
      if (search) search.oninput = (e) => { state.filters.facultySearch = e.target.value; renderShell(renderFacultyList()); bindRouteHandlers('faculty'); };
      const addBtn = document.getElementById('btn-add-faculty');
      if (addBtn) addBtn.onclick = () => openFacultyModal(null);
      document.querySelectorAll('[data-edit-fac]').forEach((b) => {
        b.onclick = () => openFacultyModal(state.cache.faculty.find((f) => f.id === b.dataset.editFac));
      });
      document.querySelectorAll('[data-del-fac]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm('Delete this faculty member?')) return;
          try { await API.del(`/api/faculty/${b.dataset.delFac}`); toast('Faculty deleted', 'success'); navigate('faculty'); }
          catch (err) { toast(err.message, 'error'); }
        };
      });
    }

    if (route === 'courses') {
      document.getElementById('cat-tab-courses').onclick = () => { state.filters.catalogTab = 'courses'; renderShell(renderDepartmentsAndCourses()); bindRouteHandlers('courses'); };
      document.getElementById('cat-tab-depts').onclick = () => { state.filters.catalogTab = 'departments'; renderShell(renderDepartmentsAndCourses()); bindRouteHandlers('courses'); };
      const s = document.getElementById('crs-search');
      const d = document.getElementById('crs-dept-filter');
      if (s) s.oninput = (e) => { state.filters.courseSearch = e.target.value; renderShell(renderDepartmentsAndCourses()); bindRouteHandlers('courses'); };
      if (d) d.onchange = (e) => { state.filters.courseDept = e.target.value; renderShell(renderDepartmentsAndCourses()); bindRouteHandlers('courses'); };
      const addCrs = document.getElementById('btn-add-course');
      if (addCrs) addCrs.onclick = () => openCourseModal(null);
      const addDept = document.getElementById('btn-add-dept');
      if (addDept) addDept.onclick = () => openDepartmentModal();
      document.querySelectorAll('[data-edit-crs]').forEach((b) => {
        b.onclick = () => openCourseModal(state.cache.courses.find((c) => c.id === b.dataset.editCrs));
      });
      document.querySelectorAll('[data-del-crs]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm('Delete this course and its enrollments?')) return;
          try { await API.del(`/api/courses/${b.dataset.delCrs}`); toast('Course deleted', 'success'); navigate('courses'); }
          catch (err) { toast(err.message, 'error'); }
        };
      });
      document.querySelectorAll('[data-del-dept]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm('Delete this department?')) return;
          try { await API.del(`/api/departments/${b.dataset.delDept}`); toast('Department deleted', 'success'); navigate('courses'); }
          catch (err) { toast(err.message, 'error'); }
        };
      });
    }

    if (route === 'enrollment') {
      document.querySelectorAll('[data-enroll-course]').forEach((b) => {
        b.onclick = async () => {
          try {
            await API.post('/api/enrollments', {
              courseId: b.dataset.enrollCourse,
              studentName: state.profile?.fullName || state.user.fullName,
              studentRoll: state.profile?.rollNumber || '',
            });
            toast('Successfully registered for course!', 'success');
            navigate('enrollment');
          } catch (err) { toast(err.message, 'error'); }
        };
      });
      document.querySelectorAll('[data-drop-enr]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm(`Drop ${b.dataset.dropCode}?`)) return;
          try { await API.del(`/api/enrollments/${b.dataset.dropEnr}`); toast('Course dropped', 'success'); navigate('enrollment'); }
          catch (err) { toast(err.message, 'error'); }
        };
      });
      const adminEnr = document.getElementById('btn-admin-enroll');
      if (adminEnr) adminEnr.onclick = () => openAdminEnrollModal();
    }

    if (route === 'attendance' && state.user.role !== 'student') {
      const sel = document.getElementById('att-course-sel');
      const dt = document.getElementById('att-date');
      const ses = document.getElementById('att-session');
      if (sel) sel.onchange = (e) => { state.filters.attCourseId = e.target.value; renderShell(renderStaffAttendance()); bindRouteHandlers('attendance'); };
      if (dt) dt.onchange = (e) => { state.filters.attDate = e.target.value; renderShell(renderStaffAttendance()); bindRouteHandlers('attendance'); };
      if (ses) ses.onchange = (e) => { state.filters.attSession = e.target.value; };

      document.querySelectorAll('.status-group').forEach((grp) => {
        grp.querySelectorAll('[data-set-status]').forEach((btn) => {
          btn.onclick = () => {
            const st = btn.dataset.setStatus;
            grp.dataset.status = st;
            grp.querySelectorAll('.status-btn').forEach((x) => { x.className = 'status-btn'; });
            btn.classList.add(`active-${st}`);
          };
        });
      });

      const allPresent = document.getElementById('btn-all-present');
      if (allPresent) allPresent.onclick = () => {
        document.querySelectorAll('.status-group').forEach((grp) => {
          grp.dataset.status = 'Present';
          grp.querySelectorAll('.status-btn').forEach((x) => {
            x.className = x.dataset.setStatus === 'Present' ? 'status-btn active-Present' : 'status-btn';
          });
        });
      };

      const saveBtn = document.getElementById('btn-save-attendance');
      if (saveBtn) saveBtn.onclick = async () => {
        const course = state.cache.courses.find((c) => c.id === state.filters.attCourseId);
        const entries = Array.from(document.querySelectorAll('[data-att-row]')).map((tr) => ({
          studentId: tr.dataset.stuId,
          studentName: tr.dataset.stuName,
          studentRoll: tr.dataset.stuRoll,
          status: tr.querySelector('.status-group').dataset.status,
        }));
        if (!entries.length) return toast('No enrolled students to mark', 'warning');
        try {
          const resp = await API.post('/api/attendance/mark', {
            courseId: course.id,
            courseCode: course.code,
            courseTitle: course.title,
            semester: course.semester,
            date: document.getElementById('att-date').value,
            session: document.getElementById('att-session').value.trim() || 'Lecture 1',
            entries,
          });
          toast(`Saved attendance for ${resp.saved} student(s)!`, 'success');
          navigate('attendance');
        } catch (err) { toast(err.message, 'error'); }
      };
    }

    if (route === 'results' && state.user.role !== 'student') {
      const sel = document.getElementById('marks-course-sel');
      if (sel) sel.onchange = (e) => { state.filters.marksCourseId = e.target.value; renderShell(renderStaffMarksEntry()); bindRouteHandlers('results'); };

      document.querySelectorAll('[data-marks-row]').forEach((tr) => {
        const intInp = tr.querySelector('[data-internal]');
        const extInp = tr.querySelector('[data-external]');
        const totEl = tr.querySelector('[data-total]');
        const grdEl = tr.querySelector('[data-grade]');
        const update = () => {
          const g = computeLocalGrade(intInp.value, extInp.value);
          totEl.textContent = g.total;
          grdEl.textContent = g.grade;
          grdEl.className = `badge ${gradeBadgeClass(g.grade)}`;
        };
        intInp.oninput = update;
        extInp.oninput = update;
      });

      document.querySelectorAll('[data-save-mark]').forEach((btn) => {
        btn.onclick = async () => {
          const stuId = btn.dataset.saveMark;
          const tr = document.querySelector(`[data-marks-row="${stuId}"]`);
          const course = state.cache.courses.find((c) => c.id === state.filters.marksCourseId);
          const student = state.cache.students.find((s) => s.id === stuId);
          try {
            await API.post('/api/results', {
              studentId: stuId,
              studentName: tr.dataset.stuName,
              studentRoll: tr.dataset.stuRoll,
              departmentCode: student?.departmentCode || course.departmentCode,
              courseId: course.id,
              courseCode: course.code,
              courseTitle: course.title,
              credits: course.credits,
              semester: course.semester,
              internalMarks: Number(tr.querySelector('[data-internal]').value),
              externalMarks: Number(tr.querySelector('[data-external]').value),
            });
            toast(`Saved marks for ${tr.dataset.stuName}`, 'success');
          } catch (err) { toast(err.message, 'error'); }
        };
      });
    }

    if (route === 'reports' && state.user.role !== 'student') {
      const sel = document.getElementById('report-stu-sel');
      if (sel) sel.onchange = async (e) => {
        state.filters.reportStudentId = e.target.value;
        try {
          state.cache.studentReport = await API.get(`/api/reports/student/${encodeURIComponent(e.target.value)}`);
          renderShell(renderStaffReports());
          bindRouteHandlers('reports');
        } catch (err) { toast(err.message, 'error'); }
      };
    }

    if (route === 'services') {
      const refresh = document.getElementById('btn-refresh-health');
      if (refresh) refresh.onclick = () => navigate('services');
    }
  }

  // ---------- Modals for Admin CRUD ----------
  function openStudentModal(stu) {
    const isEdit = Boolean(stu);
    openModal(
      isEdit ? 'Edit Student Profile' : 'Add New Student',
      `<form id="stu-modal-form">
        <div class="form-row">
          <div class="form-group"><label>Roll Number</label><input class="input" id="m-roll" required value="${esc(stu?.rollNumber || '')}" /></div>
          <div class="form-group"><label>Full Name</label><input class="input" id="m-name" required value="${esc(stu?.fullName || '')}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Email</label><input class="input" type="email" id="m-email" required value="${esc(stu?.email || '')}" /></div>
          <div class="form-group"><label>Phone</label><input class="input" id="m-phone" value="${esc(stu?.phone || '')}" /></div>
        </div>
        <div class="form-row-3">
          <div class="form-group"><label>Department</label>
            <select class="select" id="m-dept">${state.cache.departments.map((d) => `<option value="${esc(d.code)}" ${(stu?.departmentCode || 'CSE') === d.code ? 'selected' : ''}>${esc(d.code)}</option>`).join('')}</select>
          </div>
          <div class="form-group"><label>Semester</label><input class="input" type="number" min="1" max="8" id="m-sem" value="${esc(stu?.semester || 5)}" /></div>
          <div class="form-group"><label>Batch</label><input class="input" id="m-batch" value="${esc(stu?.batch || '2024-2028')}" /></div>
        </div>
      </form>`,
      `<button class="btn btn-secondary" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
       <button class="btn btn-primary" id="m-save-btn">${isEdit ? 'Save Changes' : 'Create Student'}</button>`
    );
    document.getElementById('m-save-btn').onclick = async () => {
      const payload = {
        rollNumber: document.getElementById('m-roll').value.trim(),
        fullName: document.getElementById('m-name').value.trim(),
        email: document.getElementById('m-email').value.trim(),
        phone: document.getElementById('m-phone').value.trim(),
        departmentCode: document.getElementById('m-dept').value,
        semester: Number(document.getElementById('m-sem').value),
        batch: document.getElementById('m-batch').value.trim(),
      };
      try {
        if (isEdit) await API.put(`/api/students/${stu.id}`, payload);
        else await API.post('/api/students', payload);
        closeModal();
        toast(isEdit ? 'Student updated' : 'Student created', 'success');
        navigate('students');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  function openFacultyModal(fac) {
    const isEdit = Boolean(fac);
    openModal(
      isEdit ? 'Edit Faculty Member' : 'Add Faculty Member',
      `<form id="fac-modal-form">
        <div class="form-row">
          <div class="form-group"><label>Employee ID</label><input class="input" id="mf-id" required value="${esc(fac?.employeeId || '')}" /></div>
          <div class="form-group"><label>Full Name</label><input class="input" id="mf-name" required value="${esc(fac?.fullName || '')}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Email</label><input class="input" type="email" id="mf-email" required value="${esc(fac?.email || '')}" /></div>
          <div class="form-group"><label>Department</label>
            <select class="select" id="mf-dept">${state.cache.departments.map((d) => `<option value="${esc(d.code)}" ${(fac?.departmentCode || 'CSE') === d.code ? 'selected' : ''}>${esc(d.code)}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Designation</label><input class="input" id="mf-desig" value="${esc(fac?.designation || 'Assistant Professor')}" /></div>
          <div class="form-group"><label>Specialization</label><input class="input" id="mf-spec" value="${esc(fac?.specialization || '')}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Office Room</label><input class="input" id="mf-room" value="${esc(fac?.officeRoom || '')}" /></div>
          <div class="form-group"><label>Office Hours</label><input class="input" id="mf-hours" value="${esc(fac?.officeHours || 'Mon–Wed 2:00 PM – 4:00 PM')}" /></div>
        </div>
      </form>`,
      `<button class="btn btn-secondary" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
       <button class="btn btn-primary" id="mf-save-btn">${isEdit ? 'Save Changes' : 'Create Faculty'}</button>`
    );
    document.getElementById('mf-save-btn').onclick = async () => {
      const payload = {
        employeeId: document.getElementById('mf-id').value.trim(),
        fullName: document.getElementById('mf-name').value.trim(),
        email: document.getElementById('mf-email').value.trim(),
        departmentCode: document.getElementById('mf-dept').value,
        designation: document.getElementById('mf-desig').value.trim(),
        specialization: document.getElementById('mf-spec').value.trim(),
        officeRoom: document.getElementById('mf-room').value.trim(),
        officeHours: document.getElementById('mf-hours').value.trim(),
      };
      try {
        if (isEdit) await API.put(`/api/faculty/${fac.id}`, payload);
        else await API.post('/api/faculty', payload);
        closeModal();
        toast(isEdit ? 'Faculty updated' : 'Faculty added', 'success');
        navigate('faculty');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  function openDepartmentModal() {
    openModal(
      'Add Department',
      `<div class="form-row">
         <div class="form-group"><label>Department Code</label><input class="input" id="md-code" placeholder="IT" required /></div>
         <div class="form-group"><label>Established Year</label><input class="input" type="number" id="md-year" value="2020" /></div>
       </div>
       <div class="form-group"><label>Department Name</label><input class="input" id="md-name" placeholder="Information Technology" required /></div>
       <div class="form-row">
         <div class="form-group"><label>Head of Department</label><input class="input" id="md-hod" /></div>
         <div class="form-group"><label>Building</label><input class="input" id="md-bld" /></div>
       </div>
       <div class="form-group"><label>Description</label><textarea class="textarea" id="md-desc" rows="2"></textarea></div>`,
      `<button class="btn btn-secondary" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
       <button class="btn btn-primary" id="md-save-btn">Create Department</button>`
    );
    document.getElementById('md-save-btn').onclick = async () => {
      try {
        await API.post('/api/departments', {
          code: document.getElementById('md-code').value.trim().toUpperCase(),
          name: document.getElementById('md-name').value.trim(),
          hodName: document.getElementById('md-hod').value.trim(),
          building: document.getElementById('md-bld').value.trim(),
          description: document.getElementById('md-desc').value.trim(),
          establishedYear: Number(document.getElementById('md-year').value),
        });
        closeModal();
        toast('Department created', 'success');
        navigate('courses');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  function openCourseModal(crs) {
    const isEdit = Boolean(crs);
    openModal(
      isEdit ? 'Edit Course' : 'Add New Course',
      `<div class="form-row">
         <div class="form-group"><label>Course Code</label><input class="input" id="mc-code" ${isEdit ? 'disabled' : ''} value="${esc(crs?.code || '')}" placeholder="CS601" /></div>
         <div class="form-group"><label>Title</label><input class="input" id="mc-title" value="${esc(crs?.title || '')}" /></div>
       </div>
       <div class="form-row-3">
         <div class="form-group"><label>Department</label>
           <select class="select" id="mc-dept">${state.cache.departments.map((d) => `<option value="${esc(d.code)}" ${(crs?.departmentCode || 'CSE') === d.code ? 'selected' : ''}>${esc(d.code)}</option>`).join('')}</select>
         </div>
         <div class="form-group"><label>Semester</label><input class="input" type="number" min="1" max="8" id="mc-sem" value="${esc(crs?.semester || 5)}" /></div>
         <div class="form-group"><label>Credits</label><input class="input" type="number" min="1" max="6" id="mc-cr" value="${esc(crs?.credits || 3)}" /></div>
       </div>
       <div class="form-row">
         <div class="form-group"><label>Assigned Faculty</label>
           <select class="select" id="mc-fac">${state.cache.faculty.map((f) => `<option value="${esc(f.id)}" data-name="${esc(f.fullName)}" ${crs?.facultyId === f.id ? 'selected' : ''}>${esc(f.fullName)}</option>`).join('')}</select>
         </div>
         <div class="form-group"><label>Seat Capacity</label><input class="input" type="number" id="mc-cap" value="${esc(crs?.capacity || 45)}" /></div>
       </div>
       <div class="form-row">
         <div class="form-group"><label>Schedule</label><input class="input" id="mc-sched" value="${esc(crs?.schedule || 'Mon / Wed / Fri 10:00 AM')}" /></div>
         <div class="form-group"><label>Room</label><input class="input" id="mc-room" value="${esc(crs?.room || 'A-201')}" /></div>
       </div>`,
      `<button class="btn btn-secondary" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
       <button class="btn btn-primary" id="mc-save-btn">${isEdit ? 'Save Changes' : 'Create Course'}</button>`
    );
    document.getElementById('mc-save-btn').onclick = async () => {
      const facSel = document.getElementById('mc-fac');
      const facOpt = facSel.options[facSel.selectedIndex];
      const payload = {
        code: document.getElementById('mc-code').value.trim().toUpperCase(),
        title: document.getElementById('mc-title').value.trim(),
        departmentCode: document.getElementById('mc-dept').value,
        semester: Number(document.getElementById('mc-sem').value),
        credits: Number(document.getElementById('mc-cr').value),
        facultyId: facSel.value,
        facultyName: facOpt ? facOpt.dataset.name : 'TBA',
        capacity: Number(document.getElementById('mc-cap').value),
        schedule: document.getElementById('mc-sched').value.trim(),
        room: document.getElementById('mc-room').value.trim(),
      };
      try {
        if (isEdit) await API.put(`/api/courses/${crs.id}`, payload);
        else await API.post('/api/courses', payload);
        closeModal();
        toast(isEdit ? 'Course updated' : 'Course created', 'success');
        navigate('courses');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  function openAdminEnrollModal() {
    openModal(
      'Enroll Student in Course',
      `<div class="form-group"><label>Student</label>
         <select class="select" id="me-stu">${state.cache.students.map((s) => `<option value="${esc(s.id)}" data-name="${esc(s.fullName)}" data-roll="${esc(s.rollNumber)}">${esc(s.rollNumber)} — ${esc(s.fullName)}</option>`).join('')}</select>
       </div>
       <div class="form-group"><label>Course</label>
         <select class="select" id="me-crs">${state.cache.courses.map((c) => `<option value="${esc(c.id)}">${esc(c.code)} — ${esc(c.title)} (${c.seatsAvailable} seats left)</option>`).join('')}</select>
       </div>`,
      `<button class="btn btn-secondary" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
       <button class="btn btn-primary" id="me-save-btn">Enroll Student</button>`
    );
    document.getElementById('me-save-btn').onclick = async () => {
      const stuSel = document.getElementById('me-stu');
      const opt = stuSel.options[stuSel.selectedIndex];
      try {
        await API.post('/api/enrollments', {
          studentId: stuSel.value,
          studentName: opt.dataset.name,
          studentRoll: opt.dataset.roll,
          courseId: document.getElementById('me-crs').value,
        });
        closeModal();
        toast('Student enrolled successfully', 'success');
        navigate('enrollment');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  // Boot the SPA
  bootstrap();
})();
