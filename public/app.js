const state = {
  token: sessionStorage.getItem("campusly-token"),
  user: null,
  student: null,
  facultyProfile: null,
  departments: [],
  courses: [],
  faculty: [],
  enrollments: [],
  attendance: [],
  results: [],
  students: [],
  page: "overview",
  manageTab: "courses",
  search: ""
};

const pageTitles = {
  overview: "Overview",
  profile: "My profile",
  courses: "Courses",
  attendance: "Attendance",
  results: "Results",
  reports: "Performance",
  manage: "Manage campus"
};
const courseColors = ["", "alt-green", "alt-amber"];
let toastTimer;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function initials(name) {
  return String(name || "Student").split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
}

async function api(url, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(url, { ...options, headers });
  const responseBody = await response.text();
  let data;
  try {
    data = responseBody ? JSON.parse(responseBody) : {};
  } catch {
    data = { error: responseBody || `Request failed (${response.status}).` };
  }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function showToast(message, isError = false) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function showAuth() {
  document.querySelector("#auth-screen").classList.remove("hidden");
  document.querySelector("#app-screen").classList.add("hidden");
}

function showApp() {
  document.querySelector("#auth-screen").classList.add("hidden");
  document.querySelector("#app-screen").classList.remove("hidden");
}

function setAuthMode(mode) {
  const registering = mode === "register";
  const form = document.querySelector("#auth-form");
  form.dataset.mode = mode;
  document.querySelector("#auth-kicker").textContent = registering ? "GET STARTED" : "WELCOME BACK";
  document.querySelector("#auth-title").innerHTML = registering ? "Create your student<br>account" : "Sign in to your<br>student account";
  document.querySelector("#auth-description").textContent = registering ? "A brighter semester starts with one small step." : "Your next chapter is waiting.";
  document.querySelector("#auth-switch-label").textContent = registering ? "Already have an account?" : "New to Campusly?";
  document.querySelector("#auth-switch").textContent = registering ? "Sign in" : "Create an account";
  document.querySelector("#auth-submit").innerHTML = registering ? "Create account <span>→</span>" : "Sign in <span>→</span>";
  document.querySelector("#password-hint").textContent = registering ? "8 characters minimum" : "";
  document.querySelector("#auth-name").required = registering;
  document.querySelector("#auth-password").minLength = registering ? 8 : 1;
  document.querySelector("#auth-password").autocomplete = registering ? "new-password" : "current-password";
  document.querySelector(".auth-name-field").classList.toggle("hidden", !registering);
  document.querySelector(".auth-department-field").classList.toggle("hidden", !registering);
  document.querySelector(".demo-access").classList.toggle("hidden", registering);
}

async function loadDepartments() {
  const response = await api("/api/departments");
  state.departments = response.departments || [];
  document.querySelector("#auth-department").innerHTML = state.departments
    .map((item) => `<option value="${escapeHtml(item.code)}">${escapeHtml(item.name)}</option>`).join("");
}

async function loadData() {
  const identity = await api("/api/auth/me");
  state.user = identity.user;
  const departmentsResponse = await api("/api/departments");
  const coursesResponse = await api("/api/courses");
  const facultyResponse = await api("/api/faculty");
  const departmentByCode = new Map((departmentsResponse.departments || []).map((item) => [item.code, item]));
  state.courses = (coursesResponse.courses || []).map((course) => ({
    ...course,
    department: departmentByCode.get(course.departmentCode)?.name || course.departmentCode,
    faculty: course.facultyName || "To be assigned",
    enrolled: course.enrolledCount || 0
  }));
  state.faculty = (facultyResponse.faculty || []).map((member) => ({
    ...member,
    name: member.fullName,
    title: member.designation,
    department: departmentByCode.get(member.departmentCode)?.name || member.departmentCode,
    courseCount: state.courses.filter((course) => course.facultyId === member.id).length
  }));
  const facultyById = new Map(state.faculty.map((member) => [member.id, member]));
  state.courses = state.courses.map((course) => ({
    ...course,
    faculty: facultyById.get(course.facultyId)?.name || course.facultyName || "To be assigned"
  }));
  state.departments = (departmentsResponse.departments || []).map((department) => ({
    ...department,
    head: department.hodName || "Not assigned",
    studentCount: 0
  }));
  if (state.user.role === "student") {
    const profile = await api("/api/students/me");
    const department = state.departments.find((item) => item.code === profile.departmentCode);
    state.student = {
      ...profile,
      studentId: profile.rollNumber,
      name: profile.fullName,
      departmentId: department?.id || "",
      year: Math.ceil(Number(profile.semester || 1) / 2)
    };
    const [enrollmentResponse, attendanceResponse, resultsResponse] = await Promise.all([
      api("/api/enrollments"),
      api(`/api/attendance/student/${encodeURIComponent(profile.id)}`),
      api(`/api/results/student/${encodeURIComponent(profile.id)}`)
    ]);
    state.enrollments = (enrollmentResponse.enrollments || []).map((enrollment) => ({
      ...enrollment,
      enrolledAt: enrollment.enrolledOn,
      course: state.courses.find((course) => course.id === enrollment.courseId) || enrollment.course
    }));
    state.attendance = (attendanceResponse.courses || []).map((item) => ({
      courseId: item.courseId,
      code: item.courseCode,
      title: item.courseTitle,
      attended: item.attended,
      total: item.total,
      percentage: Math.round(item.percentage),
      sessions: (attendanceResponse.records || [])
        .filter((record) => record.courseId === item.courseId)
        .map((record) => ({ ...record, status: record.status.toLowerCase() }))
    }));
    state.results = (resultsResponse.results || []).filter((item) => item.published !== false).map((item) => ({
      ...item,
      total: item.totalMarks,
      course: state.courses.find((course) => course.id === item.courseId) || {
        code: item.courseCode,
        title: item.courseTitle,
        credits: item.credits
      }
    }));
    state.students = [];
    state.adminSummary = null;
    state.facultyProfile = null;
  } else {
    const [studentsResponse, attendanceResponse, resultsResponse, reportResponse, facultyProfile] = await Promise.all([
      api("/api/students"),
      api("/api/attendance"),
      api("/api/results"),
      api("/api/reports/overview"),
      state.user.role === "faculty" && state.user.profileId
        ? api(`/api/faculty/${encodeURIComponent(state.user.profileId)}`)
        : Promise.resolve(null)
    ]);
    state.students = (studentsResponse.students || []).map((student) => ({
      ...student,
      name: student.fullName,
      studentId: student.rollNumber,
      department: departmentByCode.get(student.departmentCode)?.name || student.departmentCode,
      departmentId: state.departments.find((item) => item.code === student.departmentCode)?.id || ""
    }));
    state.departments = state.departments.map((department) => ({
      ...department,
      studentCount: state.students.filter((student) => student.departmentId === department.id).length
    }));
    state.attendance = (attendanceResponse.records || []).map((record) => ({
      ...record,
      status: String(record.status || "").toLowerCase()
    }));
    state.results = (resultsResponse.results || []).map((item) => ({
      ...item,
      total: item.totalMarks,
      course: state.courses.find((course) => course.id === item.courseId) || {
        code: item.courseCode,
        title: item.courseTitle,
        credits: item.credits
      }
    }));
    state.adminSummary = {
      students: reportResponse.metrics?.totalStudents || 0,
      courses: reportResponse.metrics?.totalCourses || 0,
      faculty: reportResponse.metrics?.totalFaculty || 0,
      departments: state.departments.length,
      enrollments: (await api("/api/enrollments")).total || 0,
      metrics: reportResponse.metrics || {}
    };
    state.facultyProfile = facultyProfile;
    state.student = null;
    state.enrollments = [];
  }
  showApp();
  updateIdentity();
  await renderPage();
}

function updateIdentity() {
  const name = state.student?.name || state.facultyProfile?.fullName || state.user?.fullName || "Campus administrator";
  const initialsText = initials(name);
  document.querySelector("#sidebar-name").textContent = name;
  document.querySelector("#sidebar-role").textContent = state.user.role === "student"
    ? `Student · ${state.student.studentId}`
    : state.user.role === "faculty" ? "Faculty member" : "Administrator";
  document.querySelector("#sidebar-avatar").textContent = initialsText;
  document.querySelector("#topbar-avatar").textContent = initialsText;
  document.querySelector("#course-count").textContent = state.enrollments.length || "0";
  document.querySelector("#admin-nav").classList.toggle("hidden", state.user.role === "student");
  document.querySelectorAll("#main-nav > .nav-item").forEach((item) => {
    item.classList.toggle("hidden", state.user.role !== "student" && item.dataset.page !== "overview");
  });
  if (state.user.role !== "student" && state.manageTab === "courses") {
    state.manageTab = state.user.role === "faculty" ? "attendance" : "courses";
  }
}

function pageHeading(title, description, actions = "") {
  return `<div class="page-heading"><div><p class="eyebrow-line">CAMPUSLY · SPRING 2026</p><h1>${title}</h1><p>${description}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ""}</div>`;
}

function courseBadge(code, index = 0) {
  const letters = String(code || "CS").replace(/[^A-Z]/gi, "").slice(0, 2).toUpperCase() || "CS";
  return `<span class="course-badge ${courseColors[index % courseColors.length]}">${escapeHtml(letters)}</span>`;
}

function gradeTag(grade) {
  const tone = grade === "O" || grade === "A+" || grade === "A" ? "tag-green" : grade === "B+" || grade === "B" ? "tag-violet" : grade === "F" ? "tag-amber" : "tag-gray";
  return `<span class="tag ${tone}">${escapeHtml(grade)}</span>`;
}

function attendanceTone(value) {
  return value >= 85 ? "good" : value >= 75 ? "" : "warn";
}

function renderOverview() {
  if (state.user.role !== "student") return renderAdminOverview();
  const name = state.student.name.split(" ")[0];
  const totalSessions = state.attendance.reduce((sum, item) => sum + item.total, 0);
  const attended = state.attendance.reduce((sum, item) => sum + item.attended, 0);
  const attendanceRate = totalSessions ? Math.round((attended / totalSessions) * 100) : 0;
  const average = state.results.length ? Math.round(state.results.reduce((sum, item) => sum + item.total, 0) / state.results.length) : "—";
  const enrolledCourses = state.enrollments.map((entry) => entry.course).filter(Boolean);
  const recentResults = [...state.results].slice(0, 3);
  return `
    <div class="welcome-banner"><div class="welcome-copy"><div class="eyebrow-line">MONDAY, MARCH 16, 2026</div><h2>Good morning, ${escapeHtml(name)} <span>✦</span></h2><p>You’re making great progress this semester. Keep that momentum going.</p></div><div class="welcome-date">✳ &nbsp; Spring semester · Week 8</div></div>
    <div class="stats-grid">
      <article class="stat-card"><div class="stat-top"><span>Enrolled courses</span><span class="stat-icon">▤</span></div><div class="stat-value">${state.enrollments.length}<small>this semester</small></div><div class="stat-note">Across ${escapeHtml(state.departments.find((item) => item.id === state.student.departmentId)?.code || "your")} department</div></article>
      <article class="stat-card"><div class="stat-top"><span>Attendance rate</span><span class="stat-icon">◷</span></div><div class="stat-value">${attendanceRate}%</div><div class="stat-note"><span class="trend-up">${attended} classes attended</span> of ${totalSessions}</div></article>
      <article class="stat-card"><div class="stat-top"><span>Average score</span><span class="stat-icon">⌁</span></div><div class="stat-value">${average}<small>/ 100</small></div><div class="stat-note">From ${state.results.length} published results</div></article>
      <article class="stat-card"><div class="stat-top"><span>Current semester</span><span class="stat-icon">✳</span></div><div class="stat-value">0${escapeHtml(state.student.semester)}</div><div class="stat-note">Year ${escapeHtml(state.student.year)} · ${escapeHtml(state.student.studentId)}</div></article>
    </div>
    <div class="dashboard-grid">
      <section class="panel"><div class="panel-heading"><div><h3>Your courses</h3><p>A quick look at what you’re learning this semester</p></div><button class="text-link" data-navigate="courses">Explore courses →</button></div>
        <div class="course-list">${enrolledCourses.length ? enrolledCourses.slice(0, 4).map((course, index) => `<div class="course-row">${courseBadge(course.code, index)}<div class="course-info"><strong>${escapeHtml(course.title)}</strong><span>${escapeHtml(course.code)} · ${escapeHtml(course.credits)} credits · ${escapeHtml(course.faculty)}</span></div><div class="course-meta"><strong>${escapeHtml(course.enrolled)} / ${escapeHtml(course.capacity)}</strong>enrolled</div></div>`).join("") : `<div class="no-data"><strong>No courses yet</strong>Browse the catalog to find a course.</div>`}</div>
      </section>
      <section class="panel"><div class="panel-heading"><div><h3>Attendance snapshot</h3><p>Your semester at a glance</p></div><button class="text-link" data-navigate="attendance">Details →</button></div>
        <div class="attendance-highlight"><div class="donut" style="--value:${attendanceRate}%"><strong>${attendanceRate}%</strong></div><div><h4>${attendanceRate >= 85 ? "Excellent consistency!" : "Keep building your rhythm"}</h4><p>You’ve attended ${attended} of ${totalSessions} recorded classes.</p></div></div>
        <div class="activity-list">${recentResults.length ? recentResults.map((item) => `<div class="activity-row"><span class="activity-symbol exam">✧</span><div class="activity-copy"><strong>${escapeHtml(item.course?.code || "")} · ${escapeHtml(item.grade)} grade</strong><span>${escapeHtml(item.course?.title || "Course result")}</span></div><span class="activity-date">SEM ${escapeHtml(item.semester)}</span></div>`).join("") : `<div class="no-data">New results will show up here.</div>`}</div>
      </section>
    </div>`;
}

function renderAdminOverview() {
  const summary = state.adminSummary || {};
  const recentStudents = state.students.slice(-4).reverse();
  const quickActions = state.user.role === "faculty"
    ? [
        ["✧", "Enter examination marks", "Publish internal and external marks", "marks"],
        ["◷", "Record attendance", "Update a student’s class record", "attendance"]
      ]
    : [
        ["＋", "Add a new course", "Open course management", "courses"],
        ["✧", "Enter exam results", "Publish internal and external marks", "marks"],
        ["◷", "Record attendance", "Update a student’s class record", "attendance"]
      ];
  return `${pageHeading("Welcome to your campus", "A clear view of what’s happening across Northbridge University.", `<button class="button button-primary" data-navigate="manage">Manage campus <span>→</span></button>`)}
    <div class="stats-grid">
      <article class="stat-card"><div class="stat-top"><span>Students</span><span class="stat-icon">♙</span></div><div class="stat-value">${summary.students || 0}</div><div class="stat-note">Registered student profiles</div></article>
      <article class="stat-card"><div class="stat-top"><span>Courses</span><span class="stat-icon">▤</span></div><div class="stat-value">${summary.courses || 0}</div><div class="stat-note">Across ${summary.departments || 0} departments</div></article>
      <article class="stat-card"><div class="stat-top"><span>Faculty</span><span class="stat-icon">♧</span></div><div class="stat-value">${summary.faculty || 0}</div><div class="stat-note">Teaching staff</div></article>
      <article class="stat-card"><div class="stat-top"><span>Enrollments</span><span class="stat-icon">⌁</span></div><div class="stat-value">${summary.enrollments || 0}</div><div class="stat-note">Active course registrations</div></article>
    </div>
    <div class="dashboard-grid">
      <section class="panel"><div class="panel-heading"><div><h3>Recently registered students</h3><p>Student profiles in your campus directory</p></div></div>
        <div class="table-wrap"><table><thead><tr><th>Student</th><th>Student ID</th><th>Department</th><th>Semester</th></tr></thead><tbody>${recentStudents.map((student) => `<tr><td><strong>${escapeHtml(student.name)}</strong><br>${escapeHtml(student.email)}</td><td>${escapeHtml(student.studentId)}</td><td>${escapeHtml(student.department)}</td><td>${escapeHtml(student.semester)}</td></tr>`).join("")}</tbody></table></div>
      </section>
      <section class="panel"><div class="panel-heading"><div><h3>Quick actions</h3><p>Keep academic records up to date</p></div></div><div class="activity-list">
        ${quickActions.map(([icon, title, detail, tab]) => `<div class="activity-row"><span class="activity-symbol ${icon === "✧" ? "exam" : ""}">${icon}</span><div class="activity-copy"><strong>${title}</strong><span>${detail}</span></div><button class="text-link" data-manage-tab="${tab}">Open →</button></div>`).join("")}
      </div></section>
    </div>`;
}

function renderProfile() {
  const student = state.student;
  const department = state.departments.find((item) => item.id === student.departmentId);
  return `${pageHeading("My profile", "Your personal and academic information, all in one place.")}
    <div class="profile-grid">
      <section class="content-card" style="padding:0">
        <div class="profile-hero"><div class="avatar avatar-large">${escapeHtml(initials(student.name))}</div><div><h2>${escapeHtml(student.name)}</h2><p>${escapeHtml(student.studentId)} · ${escapeHtml(department?.name || "Student")}</p></div><span class="tag tag-green" style="margin-left:auto">Active student</span></div>
        <form id="profile-form"><div class="profile-fields">
          <div class="field"><label>Full name</label><div class="readonly-value">${escapeHtml(student.name)}</div></div>
          <div class="field"><label>Email address</label><div class="readonly-value">${escapeHtml(student.email)}</div></div>
          <div class="field"><label>Phone number</label><input name="phone" value="${escapeHtml(student.phone)}" placeholder="Add a contact number"></div>
          <div class="field"><label>Mailing address</label><input name="address" value="${escapeHtml(student.address)}" placeholder="Add your address"></div>
          <div class="field"><label>Student ID</label><div class="readonly-value">${escapeHtml(student.studentId)}</div></div>
          <div class="field"><label>Department</label><div class="readonly-value">${escapeHtml(department?.name || "Not assigned")}</div></div>
          <div class="field"><label>Current year & semester</label><div class="readonly-value">Year ${escapeHtml(student.year)} · Semester ${escapeHtml(student.semester)}</div></div>
          <div style="grid-column:1/-1"><button class="button button-primary" type="submit">Save changes <span>→</span></button></div>
        </div></form>
      </section>
      <aside class="content-card profile-side"><h3>Academic snapshot</h3><div class="info-pair"><span>Current status</span><strong>Enrolled</strong></div><div class="info-pair"><span>Program</span><strong>${escapeHtml(department?.code || "—")}</strong></div><div class="info-pair"><span>Courses this term</span><strong>${state.enrollments.length}</strong></div><div class="info-pair"><span>Attendance</span><strong>${state.attendance.reduce((a, b) => a + b.attended, 0)} / ${state.attendance.reduce((a, b) => a + b.total, 0)} classes</strong></div><div class="report-callout">Your profile details help faculty and academic staff keep your records accurate.</div></aside>
    </div>`;
}

function renderCourses() {
  const enrolledIds = new Set(state.enrollments.map((item) => item.courseId));
  const visible = state.courses.filter((course) => {
    const text = `${course.code} ${course.title} ${course.department} ${course.faculty}`.toLowerCase();
    return text.includes(state.search.toLowerCase());
  });
  return `${pageHeading("Course catalog", "Discover your next learning opportunity and manage your semester.", `<span class="tag tag-violet">${state.enrollments.length} courses registered</span>`)}
    <div class="filter-row"><input id="course-search" class="search-input" type="search" placeholder="⌕  Search courses, codes or faculty..." value="${escapeHtml(state.search)}"><span class="filter-label">Showing ${visible.length} courses · Spring 2026</span></div>
    ${visible.length ? `<div class="course-catalog">${visible.map((course, index) => {
      const enrollment = state.enrollments.find((item) => item.courseId === course.id);
      const enrolled = enrolledIds.has(course.id);
      const full = course.enrolled >= course.capacity;
      const action = enrolled
        ? `<button class="button button-quiet" data-drop="${escapeHtml(enrollment.id)}">Withdraw from course</button>`
        : `<button class="button button-secondary" data-enroll="${escapeHtml(course.id)}" ${full ? "disabled" : ""}>${full ? "Course full" : "Register for course  →"}</button>`;
      return `<article class="catalog-card">${`<div class="catalog-top">${courseBadge(course.code, index)}<span class="tag ${full && !enrolled ? "tag-amber" : "tag-gray"}">${full && !enrolled ? "Full" : `${escapeHtml(course.credits)} credits`}</span></div>`}<h3>${escapeHtml(course.title)}</h3><span class="catalog-code">${escapeHtml(course.code)} · ${escapeHtml(course.department)}</span><div class="catalog-details"><span>♙ ${escapeHtml(course.faculty)}</span><span>◷ Semester ${escapeHtml(course.semester)}</span><span>▤ ${escapeHtml(course.enrolled)} / ${escapeHtml(course.capacity)}</span></div>${action}</article>`;
    }).join("")}</div>` : `<div class="content-card no-data"><strong>No matching courses</strong>Try a different search term.</div>`}`;
}

function renderAttendance() {
  const total = state.attendance.reduce((sum, item) => sum + item.total, 0);
  const attended = state.attendance.reduce((sum, item) => sum + item.attended, 0);
  const rate = total ? Math.round((attended / total) * 100) : 0;
  return `${pageHeading("Attendance", "Stay on top of your class participation throughout the semester.")}
    <div class="attendance-summary"><div class="summary-card primary"><span>Overall attendance</span><strong>${rate}%</strong></div><div class="summary-card"><span>Classes attended</span><strong>${attended}</strong></div><div class="summary-card"><span>Classes missed</span><strong>${total - attended}</strong></div><div class="summary-card"><span>Total sessions</span><strong>${total}</strong></div></div>
    <section class="content-card"><div class="panel-heading"><div><h3>Course-wise attendance</h3><p>Minimum recommended attendance is 75% for each course.</p></div><span class="tag ${rate >= 75 ? "tag-green" : "tag-amber"}">${rate >= 75 ? "On track" : "Below threshold"}</span></div>
      <div class="table-wrap"><table><thead><tr><th>Course</th><th>Classes attended</th><th>Attendance</th><th>Progress</th><th>Status</th></tr></thead><tbody>${state.attendance.map((item) => `<tr><td><strong>${escapeHtml(item.code)}</strong><br>${escapeHtml(item.title)}</td><td>${item.attended} / ${item.total}</td><td><strong>${item.percentage}%</strong></td><td><div class="progress-track"><div class="progress-fill ${attendanceTone(item.percentage)}" style="width:${item.percentage}%"></div></div></td><td><span class="tag ${item.percentage >= 75 ? "tag-green" : "tag-amber"}">${item.percentage >= 75 ? "On track" : "Needs attention"}</span></td></tr>`).join("")}</tbody></table></div>
      ${state.attendance.length ? "" : `<div class="no-data"><strong>No attendance recorded yet</strong>Attendance appears once your instructors record class sessions.</div>`}
    </section>
    <section class="content-card section-spacer"><div class="panel-heading"><div><h3>Recent class sessions</h3><p>Your latest attendance records</p></div></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Course</th><th>Session status</th></tr></thead><tbody>${state.attendance.flatMap((item) => item.sessions.map((session) => ({ ...session, code: item.code, title: item.title }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map((session) => `<tr><td>${new Date(`${session.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</td><td><strong>${escapeHtml(session.code)}</strong> · ${escapeHtml(session.title)}</td><td><span class="tag ${session.status === "present" ? "tag-green" : "tag-amber"}">${session.status === "present" ? "✓ Present" : "Absent"}</span></td></tr>`).join("")}</tbody></table></div></section>`;
}

function renderResults() {
  const average = state.results.length ? Math.round(state.results.reduce((sum, item) => sum + item.total, 0) / state.results.length) : 0;
  const credits = state.results.reduce((sum, result) => sum + (result.course?.credits || 0), 0);
  const semesters = [...new Set(state.results.map((item) => item.semester))];
  return `${pageHeading("Examination results", "Your published semester results and subject-wise marks.")}
    <div class="attendance-summary"><div class="summary-card primary"><span>Overall average</span><strong>${state.results.length ? `${average}%` : "—"}</strong></div><div class="summary-card"><span>Courses graded</span><strong>${state.results.length}</strong></div><div class="summary-card"><span>Credits earned</span><strong>${credits}</strong></div><div class="summary-card"><span>Semesters completed</span><strong>${semesters.length}</strong></div></div>
    ${semesters.length ? semesters.sort((a, b) => b - a).map((semester) => {
      const items = state.results.filter((item) => item.semester === semester);
      return `<section class="content-card section-spacer"><div class="panel-heading"><div><h3>Semester ${semester} results</h3><p>${items.length} course${items.length === 1 ? "" : "s"} · Published result</p></div><span class="tag tag-green">Published</span></div><div class="table-wrap"><table><thead><tr><th>Course</th><th>Internal / 30</th><th>External / 70</th><th>Total / 100</th><th>Grade</th></tr></thead><tbody>${items.map((item) => `<tr><td><strong>${escapeHtml(item.course?.code || "—")}</strong><br>${escapeHtml(item.course?.title || "")}</td><td>${item.internalMarks}</td><td>${item.externalMarks}</td><td><span class="mark-large">${item.total}</span></td><td>${gradeTag(item.grade)}</td></tr>`).join("")}</tbody></table></div></section>`;
    }).join("") : `<div class="content-card no-data"><strong>No results available yet</strong>Your published examination results will appear here.</div>`}`;
}

async function renderReports() {
  if (state.user.role !== "student") return renderAdminOverview();
  const report = await api(`/api/reports/student/${encodeURIComponent(state.student.id)}`);
  const reportResults = (report.semesters || []).flatMap((semester) => semester.subjects || []);
  const semesterRows = (report.semesters || []).map((semester) => ({
    semester: semester.semester,
    average: semester.percentage
  }));
  const attendanceOverall = report.attendance?.overall || {};
  const averageMarks = reportResults.length
    ? Math.round(reportResults.reduce((sum, item) => sum + item.totalMarks, 0) / reportResults.length)
    : 0;
  const maxAverage = Math.max(100, ...semesterRows.map((item) => item.average));
  return `${pageHeading("Academic performance", "A semester-by-semester view of your academic progress.", `<button class="button button-quiet" onclick="window.print()">Download report <span>↓</span></button>`)}
    <div class="attendance-summary"><div class="summary-card primary"><span>Academic average</span><strong>${averageMarks}%</strong></div><div class="summary-card"><span>Overall attendance</span><strong>${attendanceOverall.percentage || 0}%</strong></div><div class="summary-card"><span>Courses this term</span><strong>${report.enrollmentsCount || 0}</strong></div><div class="summary-card"><span>Classes attended</span><strong>${attendanceOverall.attended || 0} / ${attendanceOverall.totalClasses || 0}</strong></div></div>
    <div class="report-layout"><section class="content-card"><div class="panel-heading"><div><h3>Semester score trend</h3><p>Your average marks across completed semesters</p></div><span class="tag tag-violet">Out of 100</span></div><div class="semester-bars">${semesterRows.map((item) => `<div class="semester-bar-wrap"><span class="semester-bar-value">${item.average}%</span><div class="semester-bar ${item.semester === Math.max(...semesterRows.map((entry) => entry.semester)) ? "current" : ""}" style="height:${Math.max(8, (item.average / maxAverage) * 100)}%"></div><span class="semester-bar-label">Sem ${item.semester}</span></div>`).join("") || `<div class="no-data">No semester results yet.</div>`}</div></section>
      <section class="content-card"><div class="panel-heading"><div><h3>Grade distribution</h3><p>Published course results</p></div></div><div class="grade-scale">${["O", "A+", "A", "B+", "B", "C", "F"].map((grade) => {
        const count = reportResults.filter((item) => item.grade === grade).length;
        const width = reportResults.length ? count / reportResults.length * 100 : 0;
        return `<div class="grade-row"><span>${gradeTag(grade)}</span><div class="progress-track" style="flex:1;margin:0 12px"><div class="progress-fill ${grade.startsWith("A") ? "good" : ""}" style="width:${width}%"></div></div><strong>${count}</strong></div>`;
      }).join("")}</div><div class="report-callout">${(attendanceOverall.percentage || 0) >= 85 ? "You’re maintaining a strong attendance record. Keep it up!" : "Aim for at least 85% attendance to stay comfortably above the minimum requirement."}</div></section>
    </div>`;
}

function selectOptions(items, labelFn, selected = "") {
  return items.map((item) => `<option value="${escapeHtml(item.id)}" ${selected === item.id ? "selected" : ""}>${escapeHtml(labelFn(item))}</option>`).join("");
}

function adminManagementData() {
  if (state.manageTab === "courses") {
    return `<section class="content-card"><div class="panel-heading"><div><h3>Course catalog</h3><p>${state.courses.length} courses currently available</p></div></div><div class="table-wrap"><table><thead><tr><th>Course</th><th>Department</th><th>Faculty</th><th>Credits</th><th>Enrollment</th></tr></thead><tbody>${state.courses.map((course) => `<tr><td><strong>${escapeHtml(course.code)}</strong><br>${escapeHtml(course.title)}</td><td>${escapeHtml(course.department)}</td><td>${escapeHtml(course.faculty)}</td><td>${course.credits}</td><td>${course.enrolled} / ${course.capacity}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="content-card"><div class="panel-heading"><div><h3>Add a course</h3><p>Make a course available in the student catalog.</p></div></div><form class="admin-form" data-admin-form="course"><div class="admin-form-grid"><div class="field"><label>Course code</label><input name="code" placeholder="e.g. CS305" required></div><div class="field"><label>Course title</label><input name="title" placeholder="Course name" required></div><div class="field"><label>Department</label><select name="departmentId" required>${selectOptions(state.departments, (item) => `${item.code} · ${item.name}`)}</select></div><div class="field"><label>Faculty</label><select name="facultyId"><option value="">Not assigned</option>${selectOptions(state.faculty, (item) => item.name)}</select></div><div class="field"><label>Credits</label><input name="credits" type="number" min="1" max="8" value="3" required></div><div class="field"><label>Semester</label><input name="semester" type="number" min="1" max="12" value="1" required></div><div class="field"><label>Capacity</label><input name="capacity" type="number" min="1" value="40" required></div></div><button class="button button-primary" type="submit">Add course <span>→</span></button></form></section>`;
  }
  if (state.manageTab === "departments") {
    return `<section class="content-card"><div class="panel-heading"><div><h3>Departments</h3><p>Academic departments and their course offerings</p></div></div><div class="table-wrap"><table><thead><tr><th>Department</th><th>Department head</th><th>Students</th><th>Courses</th></tr></thead><tbody>${state.departments.map((item) => `<tr><td><strong>${escapeHtml(item.code)}</strong><br>${escapeHtml(item.name)}</td><td>${escapeHtml(item.head)}</td><td>${item.studentCount}</td><td>${item.courseCount}</td></tr>`).join("")}</tbody></table></div></section><section class="content-card"><div class="panel-heading"><div><h3>Add department</h3><p>Create a new academic department.</p></div></div><form class="admin-form" data-admin-form="department"><div class="admin-form-grid"><div class="field"><label>Department code</label><input name="code" placeholder="e.g. BIO" required></div><div class="field"><label>Department name</label><input name="name" placeholder="Department name" required></div>    <div class="field"><label>Department head</label><input name="head" placeholder="Name (optional)"></div></div><button class="button button-primary" type="submit">Add department <span>→</span></button></form></section>`;
  }
  if (state.manageTab === "faculty") {
    return `<section class="content-card"><div class="panel-heading"><div><h3>Faculty directory</h3><p>${state.faculty.length} faculty members</p></div></div><div class="table-wrap"><table><thead><tr><th>Faculty member</th><th>Title</th><th>Department</th><th>Courses</th></tr></thead><tbody>${state.faculty.map((item) => `<tr><td><strong>${escapeHtml(item.name)}</strong><br>${escapeHtml(item.email)}</td><td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.department)}</td><td>${item.courseCount}</td></tr>`).join("")}</tbody></table></div></section><section class="content-card"><div class="panel-heading"><div><h3>Add faculty member</h3><p>Add a teaching staff profile.</p></div></div><form class="admin-form" data-admin-form="faculty"><div class="admin-form-grid"><div class="field"><label>Full name</label><input name="name" placeholder="Name" required></div><div class="field"><label>Employee ID</label><input name="employeeId" placeholder="e.g. FAC-CSE-06" required></div><div class="field"><label>Email</label><input name="email" type="email" placeholder="faculty@campus.edu" required></div><div class="field"><label>Department</label><select name="departmentId" required>${selectOptions(state.departments, (item) => `${item.code} · ${item.name}`)}</select></div><div class="field"><label>Title</label><input name="title" placeholder="e.g. Assistant Professor"></div></div><button class="button button-primary" type="submit">Add faculty <span>→</span></button></form></section>`;
  }
  if (state.manageTab === "attendance") {
    return `<section class="content-card"><div class="panel-heading"><div><h3>Record attendance</h3><p>Mark a student present or absent for a class session.</p></div></div><form class="admin-form" data-admin-form="attendance"><div class="admin-form-grid"><div class="field"><label>Student</label><select name="studentId" required>${selectOptions(state.students, (item) => `${item.name} · ${item.studentId}`)}</select></div><div class="field"><label>Course</label><select name="courseId" required>${selectOptions(state.courses, (item) => `${item.code} · ${item.title}`)}</select></div><div class="field"><label>Class date</label><input name="date" type="date" value="${new Date().toISOString().slice(0, 10)}" required></div><div class="field"><label>Status</label><select name="status"><option value="present">Present</option><option value="absent">Absent</option></select></div></div><button class="button button-primary" type="submit">Save attendance <span>→</span></button></form></section><section class="content-card"><div class="panel-heading"><div><h3>Attendance records</h3><p>${state.attendance.length} records on file</p></div></div><div class="table-wrap"><table><thead><tr><th>Student ID</th><th>Course ID</th><th>Date</th><th>Status</th></tr></thead><tbody>${state.attendance.slice(-8).reverse().map((item) => `<tr><td>${escapeHtml(state.students.find((student) => student.id === item.studentId)?.studentId || item.studentId)}</td><td>${escapeHtml(state.courses.find((course) => course.id === item.courseId)?.code || item.courseId)}</td><td>${escapeHtml(item.date)}</td><td><span class="tag ${item.status === "present" ? "tag-green" : "tag-amber"}">${escapeHtml(item.status)}</span></td></tr>`).join("")}</tbody></table></div></section>`;
  }
  return `<section class="content-card"><div class="panel-heading"><div><h3>Enter examination marks</h3><p>Internal marks are out of 40 and external marks are out of 60.</p></div></div><form class="admin-form" data-admin-form="result"><div class="admin-form-grid"><div class="field"><label>Student</label><select name="studentId" required>${selectOptions(state.students, (item) => `${item.name} · ${item.studentId}`)}</select></div><div class="field"><label>Course</label><select name="courseId" required>${selectOptions(state.courses, (item) => `${item.code} · ${item.title}`)}</select></div><div class="field"><label>Semester</label><input name="semester" type="number" min="1" max="12" value="5" required></div><div class="field"><label>Internal marks / 40</label><input name="internalMarks" type="number" min="0" max="40" step="0.5" required></div><div class="field"><label>External marks / 60</label><input name="externalMarks" type="number" min="0" max="60" step="0.5" required></div></div><button class="button button-primary" type="submit">Save and publish result <span>→</span></button></form></section><section class="content-card"><div class="panel-heading"><div><h3>Published results</h3><p>Recent student examination records</p></div></div><div class="table-wrap"><table><thead><tr><th>Student ID</th><th>Course</th><th>Semester</th><th>Total</th><th>Grade</th></tr></thead><tbody>${state.results.slice(-8).reverse().map((item) => `<tr><td>${escapeHtml(state.students.find((student) => student.id === item.studentId)?.studentId || item.studentId)}</td><td>${escapeHtml(state.courses.find((course) => course.id === item.courseId)?.code || item.courseId)}</td><td>${item.semester}</td><td>${item.total}</td><td>${gradeTag(item.grade)}</td></tr>`).join("")}</tbody></table></div></section>`;
}

function renderManage() {
  const allTabs = [
    ["courses", "Courses"],
    ["departments", "Departments"],
    ["faculty", "Faculty"],
    ["attendance", "Attendance"],
    ["marks", "Marks & results"]
  ];
  const tabs = state.user.role === "faculty"
    ? allTabs.filter(([id]) => id === "attendance" || id === "marks")
    : allTabs;
  return `${pageHeading("Manage campus", "Manage academic offerings and student records from one workspace.")}
    <div class="admin-tabs">${tabs.map(([id, label]) => `<button class="admin-tab ${state.manageTab === id ? "active" : ""}" data-manage-tab="${id}">${label}</button>`).join("")}</div>
    <div class="admin-grid"><div>${adminManagementData()}</div><aside class="content-card profile-side"><h3>Campus at a glance</h3><div class="info-pair"><span>Students</span><strong>${state.students.length}</strong></div><div class="info-pair"><span>Departments</span><strong>${state.departments.length}</strong></div><div class="info-pair"><span>Courses</span><strong>${state.courses.length}</strong></div><div class="info-pair"><span>Faculty</span><strong>${state.faculty.length}</strong></div><div class="report-callout">Changes are saved to the local campus database immediately and are available across sessions.</div></aside></div>`;
}

async function renderPage() {
  const title = pageTitles[state.page] || "Overview";
  document.querySelector("#breadcrumb-current").textContent = title;
  document.querySelectorAll(".nav-item[data-page]").forEach((item) => item.classList.toggle("active", item.dataset.page === state.page));
  const content = document.querySelector("#page-content");
  content.innerHTML = `<div class="skeleton">Loading your workspace…</div>`;
  try {
    let markup;
    switch (state.page) {
      case "profile": markup = renderProfile(); break;
      case "courses": markup = renderCourses(); break;
      case "attendance": markup = renderAttendance(); break;
      case "results": markup = renderResults(); break;
      case "reports": markup = await renderReports(); break;
      case "manage": markup = renderManage(); break;
      default: markup = renderOverview();
    }
    content.innerHTML = markup;
  } catch (error) {
    content.innerHTML = `<div class="content-card no-data"><strong>Couldn’t load this page</strong>${escapeHtml(error.message)}</div>`;
  }
}

async function refresh() {
  await loadData();
}

function navigate(page) {
  state.page = page;
  state.search = "";
  void renderPage();
}

function setManageTab(tab) {
  if (state.user?.role === "faculty" && !["attendance", "marks"].includes(tab)) return;
  state.page = "manage";
  state.manageTab = tab;
  void renderPage();
}

document.querySelector("#auth-switch").addEventListener("click", () => {
  const nextMode = document.querySelector("#auth-form").dataset.mode === "register" ? "login" : "register";
  setAuthMode(nextMode);
});

document.querySelectorAll("[data-demo]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelector("#auth-email").value = button.dataset.demo === "admin" ? "admin@campus.edu" : "aarav.sharma@campus.edu";
    document.querySelector("#auth-password").value = button.dataset.demo === "admin" ? "admin123" : "student123";
    document.querySelector("#auth-form").requestSubmit();
  });
});

document.querySelector("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const isRegister = event.currentTarget.dataset.mode === "register";
  const payload = Object.fromEntries(form.entries());
  try {
    if (isRegister) {
      payload.fullName = payload.name;
      payload.departmentCode = payload.departmentId;
      delete payload.name;
      delete payload.departmentId;
    }
    const response = await api(isRegister ? "/api/auth/register" : "/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.token = response.token;
    sessionStorage.setItem("campusly-token", response.token);
    state.page = "overview";
    await loadData();
  } catch (error) {
    showToast(error.message, true);
  }
});

document.querySelector("#main-nav").addEventListener("click", (event) => {
  const button = event.target.closest("[data-page]");
  if (button) navigate(button.dataset.page);
});

document.querySelector(".logout-button").addEventListener("click", async () => {
  state.token = null;
  state.user = null;
  sessionStorage.removeItem("campusly-token");
  setAuthMode("login");
  showAuth();
});

document.querySelector("#page-content").addEventListener("click", async (event) => {
  const navigateButton = event.target.closest("[data-navigate]");
  if (navigateButton) {
    navigate(navigateButton.dataset.navigate);
    return;
  }
  const tabButton = event.target.closest("[data-manage-tab]");
  if (tabButton) {
    setManageTab(tabButton.dataset.manageTab);
    return;
  }
  const enrollmentButton = event.target.closest("[data-enroll]");
  const dropButton = event.target.closest("[data-drop]");
  if (!enrollmentButton && !dropButton) return;
  try {
    if (enrollmentButton) {
      await api("/api/enrollments", {
        method: "POST",
        body: JSON.stringify({
          courseId: enrollmentButton.dataset.enroll,
          studentName: state.student.name,
          studentRoll: state.student.studentId,
          semester: state.student.semester
        })
      });
      showToast("You’re registered for the course.");
    } else {
      await api(`/api/enrollments/${encodeURIComponent(dropButton.dataset.drop)}`, { method: "DELETE" });
      showToast("You’ve withdrawn from the course.");
    }
    await refresh();
    state.page = "courses";
    await renderPage();
  } catch (error) {
    showToast(error.message, true);
  }
});

document.querySelector("#page-content").addEventListener("input", (event) => {
  if (event.target.id !== "course-search") return;
  state.search = event.target.value;
  const cursor = event.target.selectionStart;
  void renderPage().then(() => {
    const input = document.querySelector("#course-search");
    if (input) {
      input.focus();
      input.setSelectionRange(cursor, cursor);
    }
  });
});

document.querySelector("#page-content").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const payload = Object.fromEntries(new FormData(form).entries());
  try {
    if (form.id === "profile-form") {
      const updatedProfile = await api(`/api/students/${encodeURIComponent(state.student.id)}`, { method: "PUT", body: JSON.stringify(payload) });
      state.student = {
        ...state.student,
        ...updatedProfile,
        name: updatedProfile.fullName,
        studentId: updatedProfile.rollNumber
      };
      showToast("Your profile has been updated.");
      updateIdentity();
      await renderPage();
      return;
    }
    const formKind = form.dataset.adminForm;
    const endpoints = {
      course: "/api/courses",
      department: "/api/departments",
      faculty: "/api/faculty",
      attendance: "/api/attendance",
      result: "/api/results"
    };
    if (!endpoints[formKind]) return;
    if (formKind === "course") {
      const department = state.departments.find((item) => item.id === payload.departmentId);
      const member = state.faculty.find((item) => item.id === payload.facultyId);
      payload.departmentCode = department?.code || "";
      payload.facultyName = member?.name || "TBA";
      delete payload.departmentId;
    } else if (formKind === "department") {
      payload.hodName = payload.head;
      delete payload.head;
    } else if (formKind === "faculty") {
      const department = state.departments.find((item) => item.id === payload.departmentId);
      payload.fullName = payload.name;
      payload.designation = payload.title;
      payload.departmentCode = department?.code || "";
      delete payload.name;
      delete payload.title;
      delete payload.departmentId;
    } else if (formKind === "attendance") {
      const student = state.students.find((item) => item.id === payload.studentId);
      const course = state.courses.find((item) => item.id === payload.courseId);
      payload.courseCode = course?.code || payload.courseId;
      payload.courseTitle = course?.title || "";
      payload.semester = course?.semester || 1;
      payload.session = "Lecture";
      payload.entries = [{
        studentId: student?.id || payload.studentId,
        studentName: student?.name || "",
        studentRoll: student?.studentId || "",
        status: payload.status === "present" ? "Present" : "Absent"
      }];
      delete payload.studentId;
      delete payload.status;
    } else if (formKind === "result") {
      const student = state.students.find((item) => item.id === payload.studentId);
      const course = state.courses.find((item) => item.id === payload.courseId);
      payload.studentName = student?.name || "";
      payload.studentRoll = student?.studentId || "";
      payload.departmentCode = student?.departmentCode || "";
      payload.courseCode = course?.code || payload.courseId;
      payload.courseTitle = course?.title || "";
      payload.credits = course?.credits || 3;
    }
    await api(endpoints[formKind], { method: "POST", body: JSON.stringify(payload) });
    showToast(formKind === "result" ? "Result saved and published." : "Your changes have been saved.");
    await refresh();
    if (formKind === "department" || formKind === "faculty") {
      state.manageTab = formKind === "department" ? "departments" : "faculty";
    }
    await renderPage();
  } catch (error) {
    showToast(error.message, true);
  }
});

async function start() {
  setAuthMode("login");
  try {
    await loadDepartments();
    if (!state.token) {
      showAuth();
      return;
    }
    await loadData();
  } catch (error) {
    state.token = null;
    sessionStorage.removeItem("campusly-token");
    showAuth();
    showToast(`Could not connect to campus services: ${error.message}`, true);
  }
}

void start();
