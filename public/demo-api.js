'use strict';

(function () {
  const STORAGE_KEY = 'campusly-local-demo-v1';
  const DEFAULT_PASSWORDS = { student: 'student123', faculty: 'faculty123', admin: 'admin123' };
  let statePromise;

  function fail(message) {
    throw new Error(message);
  }

  async function getState() {
    if (!statePromise) {
      statePromise = (async () => {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          try {
            return JSON.parse(saved);
          } catch {
            fail("Saved demo data is invalid. Clear this site's data to reset the demo.");
          }
        }

        const response = await fetch('/demo-data.json', { cache: 'no-store' });
        if (!response.ok) fail(`Could not load demo data (${response.status}).`);
        const initial = await response.json();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
        return initial;
      })();
    }
    return statePromise;
  }

  function persist(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function cleanUser(user) {
    if (!user) return null;
    const { password, passwordHash, ...safeUser } = user;
    return safeUser;
  }

  async function hashPassword(password) {
    const bytes = new TextEncoder().encode(password);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function sessionUser(data, options) {
    const authHeader = options.headers?.Authorization || options.headers?.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7)
      : sessionStorage.getItem('campusly-token') || '';
    if (!token.startsWith('demo:')) return null;
    return data.users.find((user) => user.id === token.slice(5)) || null;
  }

  function requireRole(user, roles) {
    if (!roles.includes(user.role)) fail(`Access denied. Required role: ${roles.join(' or ')}`);
  }

  function stamp() {
    return new Date().toISOString();
  }

  function findStudent(data, id) {
    return data.students.find((student) =>
      student.id === id || student.rollNumber === id || student.authUserId === id
    ) || null;
  }

  function findCourse(data, id) {
    const key = String(id || '');
    return data.courses.find((course) => course.id === key || course.code === key.toUpperCase()) || null;
  }

  function withCourseStats(data, course) {
    const enrolledCount = data.enrollments.filter(
      (enrollment) => enrollment.courseId === course.id && enrollment.status === 'Enrolled'
    ).length;
    return {
      ...course,
      enrolledCount,
      seatsAvailable: Math.max(0, Number(course.capacity || 60) - enrolledCount),
    };
  }

  function summarizeAttendance(records) {
    const byCourse = new Map();
    let totalClasses = 0;
    let attended = 0;
    for (const record of records) {
      let course = byCourse.get(record.courseId);
      if (!course) {
        course = {
          courseId: record.courseId,
          courseCode: record.courseCode || record.courseId,
          courseTitle: record.courseTitle || '',
          semester: Number(record.semester || 0),
          total: 0,
          attended: 0,
          present: 0,
          absent: 0,
          late: 0,
        };
        byCourse.set(record.courseId, course);
      }
      course.total += 1;
      totalClasses += 1;
      if (record.status === 'Present') {
        course.present += 1;
        course.attended += 1;
        attended += 1;
      } else if (record.status === 'Late') {
        course.late += 1;
        course.attended += 1;
        attended += 1;
      } else {
        course.absent += 1;
      }
    }
    const courses = Array.from(byCourse.values()).map((course) => {
      const percentage = course.total ? Number((course.attended / course.total * 100).toFixed(1)) : 0;
      return {
        ...course,
        percentage,
        eligible: percentage >= 75,
        classesNeededFor75: percentage < 75
          ? Math.max(0, Math.ceil((0.75 * course.total - course.attended) / 0.25))
          : 0,
      };
    }).sort((a, b) => a.courseCode.localeCompare(b.courseCode));
    return {
      overall: {
        totalClasses,
        attended,
        absent: totalClasses - attended,
        percentage: totalClasses ? Number((attended / totalClasses * 100).toFixed(1)) : 0,
        eligible: totalClasses > 0 && attended / totalClasses >= 0.75,
      },
      courses,
    };
  }

  function groupResults(results) {
    const groups = new Map();
    for (const result of results) {
      const semester = Number(result.semester || 1);
      if (!groups.has(semester)) groups.set(semester, []);
      groups.get(semester).push(result);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]).map(([semester, subjects]) => {
      const totalMarks = subjects.reduce((sum, item) => sum + Number(item.totalMarks || 0), 0);
      return {
        semester,
        sgpa: computeGpa(subjects),
        totalCredits: subjects.reduce((sum, item) => sum + Number(item.credits || 3), 0),
        totalMarks: Number(totalMarks.toFixed(2)),
        maxMarks: subjects.length * 100,
        percentage: subjects.length ? Number((totalMarks / subjects.length).toFixed(1)) : 0,
        passedAll: subjects.every((item) => item.passed),
        subjects: [...subjects].sort((a, b) => (a.courseCode || '').localeCompare(b.courseCode || '')),
      };
    });
  }

  function computeGpa(results) {
    if (!results.length) return 0;
    const credits = results.reduce((sum, result) => sum + Number(result.credits || 3), 0);
    const points = results.reduce(
      (sum, result) => sum + Number(result.credits || 3) * Number(result.gradePoint || 0),
      0
    );
    return credits ? Number((points / credits).toFixed(2)) : 0;
  }

  function gradeFor(total, internal, external) {
    let grade = 'F';
    let gradePoint = 0;
    if (total >= 90) [grade, gradePoint] = ['O', 10];
    else if (total >= 80) [grade, gradePoint] = ['A+', 9];
    else if (total >= 70) [grade, gradePoint] = ['A', 8];
    else if (total >= 60) [grade, gradePoint] = ['B+', 7];
    else if (total >= 50) [grade, gradePoint] = ['B', 6];
    else if (total >= 40) [grade, gradePoint] = ['C', 5];
    return {
      grade,
      gradePoint,
      passed: internal >= 14 && external >= 21 && total >= 40,
    };
  }

  async function api(endpoint, options = {}) {
    const data = await getState();
    const url = new URL(endpoint, location.origin);
    const method = String(options.method || 'GET').toUpperCase();
    const body = typeof options.body === 'string' ? JSON.parse(options.body || '{}') : options.body || {};
    const user = sessionUser(data, options);
    const path = decodeURIComponent(url.pathname);
    const query = url.searchParams;
    const changed = (result) => {
      persist(data);
      return result;
    };

    if (path === '/api/departments' && method === 'GET') {
      return {
        departments: data.departments.map((department) => ({
          ...department,
          courseCount: data.courses.filter((course) => course.departmentCode === department.code).length,
        })),
        total: data.departments.length,
      };
    }

    if (path === '/api/departments' && method === 'POST') {
      if (!user) fail('Please sign in to continue.');
      requireRole(user, ['admin']);
      const code = String(body.code || '').trim().toUpperCase();
      const name = String(body.name || '').trim();
      if (!code || !name) fail('Department code and name are required.');
      if (data.departments.some((department) => department.code === code)) fail(`Department ${code} already exists.`);
      const department = {
        id: `dept-${code.toLowerCase()}`,
        code,
        name,
        hodName: body.hodName || '',
        building: body.building || '',
        description: body.description || '',
        establishedYear: Number(body.establishedYear || new Date().getFullYear()),
        createdAt: stamp(),
        updatedAt: stamp(),
      };
      data.departments.push(department);
      return changed(department);
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const account = data.users.find((item) => item.email.toLowerCase() === email);
      const expectedPassword = DEFAULT_PASSWORDS[account?.role];
      const validPassword = account && (
        account.passwordHash
          ? await hashPassword(String(body.password || '')) === account.passwordHash
          : body.password === (account.password || expectedPassword)
      );
      if (!validPassword) fail('Invalid email or password.');
      if (!account.active) fail('Account is deactivated. Contact administrator.');
      const token = `demo:${account.id}`;
      return { token, user: cleanUser(account) };
    }

    if (path === '/api/auth/register' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const fullName = String(body.fullName || body.name || '').trim();
      const password = String(body.password || '');
      if (!email.includes('@')) fail('Valid email address is required.');
      if (password.length < 8) fail('Password must be at least 8 characters.');
      if (!fullName) fail('Full name is required.');
      if (data.users.some((item) => item.email.toLowerCase() === email)) fail('An account with this email already exists.');
      const id = `usr-${crypto.randomUUID()}`;
      const profileId = `stu-${crypto.randomUUID()}`;
      const student = {
        id: profileId,
        authUserId: id,
        rollNumber: `DEMO-${String(Date.now()).slice(-6)}`,
        fullName,
        email,
        phone: body.phone || '',
        departmentCode: body.departmentCode || 'CSE',
        semester: Number(body.semester || 1),
        batch: body.batch || '2026-2030',
        dateOfBirth: '',
        gender: '',
        address: '',
        cgpa: 0,
        status: 'Active',
        createdAt: stamp(),
        updatedAt: stamp(),
      };
      const account = {
        id,
        email,
        fullName,
        role: 'student',
        profileId,
        passwordHash: await hashPassword(password),
        active: true,
        createdAt: stamp(),
        updatedAt: stamp(),
      };
      data.users.push(account);
      data.students.push(student);
      changed(account);
      return { token: `demo:${id}`, user: cleanUser(account), profile: student };
    }

    if (path === '/api/auth/me' && method === 'GET') {
      if (!user || !user.active) fail('Please sign in to continue.');
      return { user: cleanUser(user) };
    }

    if (path === '/api/faculty' && method === 'GET') {
      return { faculty: data.faculty, total: data.faculty.length };
    }

    if (path.startsWith('/api/faculty/') && method === 'GET') {
      const id = path.slice('/api/faculty/'.length);
      const member = data.faculty.find((item) => item.id === id || item.employeeId === id || item.authUserId === id);
      if (!member) fail('Faculty member not found.');
      return member;
    }

    if (path === '/api/faculty' && method === 'POST') {
      if (!user) fail('Please sign in to continue.');
      requireRole(user, ['admin']);
      const member = {
        id: `fac-${crypto.randomUUID()}`,
        authUserId: null,
        employeeId: body.employeeId || `FAC-${Date.now()}`,
        fullName: body.fullName || body.name || '',
        email: body.email || '',
        phone: body.phone || '',
        departmentCode: body.departmentCode || 'CSE',
        designation: body.designation || body.title || '',
        specialization: body.specialization || '',
        status: 'Active',
        createdAt: stamp(),
        updatedAt: stamp(),
      };
      data.faculty.push(member);
      return changed(member);
    }

    if (path === '/api/courses' && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      let courses = data.courses;
      const departmentCode = query.get('departmentCode');
      const semester = query.get('semester');
      const facultyId = query.get('facultyId');
      const search = (query.get('search') || '').toLowerCase();
      if (departmentCode) courses = courses.filter((item) => item.departmentCode === departmentCode.toUpperCase());
      if (semester) courses = courses.filter((item) => Number(item.semester) === Number(semester));
      if (facultyId) courses = courses.filter((item) => item.facultyId === facultyId);
      if (search) courses = courses.filter((item) => `${item.code} ${item.title} ${item.facultyName}`.toLowerCase().includes(search));
      return { courses: courses.map((course) => withCourseStats(data, course)), total: courses.length };
    }

    if (path === '/api/courses' && method === 'POST') {
      if (!user) fail('Please sign in to continue.');
      requireRole(user, ['admin']);
      const code = String(body.code || '').trim().toUpperCase();
      if (!code || !body.title) fail('Course code and title are required.');
      if (data.courses.some((course) => course.code === code)) fail(`Course ${code} already exists.`);
      const faculty = data.faculty.find((item) => item.id === body.facultyId);
      const course = {
        id: `crs-${code.toLowerCase()}`,
        code,
        title: String(body.title).trim(),
        departmentCode: body.departmentCode || 'CSE',
        semester: Number(body.semester || 1),
        credits: Number(body.credits || 3),
        type: body.type || 'Core',
        facultyId: body.facultyId || '',
        facultyName: body.facultyName || faculty?.fullName || 'TBA',
        capacity: Number(body.capacity || 40),
        schedule: body.schedule || '',
        room: body.room || '',
        description: body.description || '',
        academicYear: body.academicYear || '2026-27',
        createdAt: stamp(),
        updatedAt: stamp(),
      };
      data.courses.push(course);
      return changed(withCourseStats(data, course));
    }

    if (path === '/api/students' && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      const students = user.role === 'student'
        ? data.students.filter((item) => item.id === user.profileId || item.authUserId === user.id)
        : data.students;
      return { students, total: students.length };
    }

    if (path === '/api/students/me' && method === 'GET') {
      if (!user || user.role !== 'student') fail('Student sign-in is required.');
      const student = findStudent(data, user.profileId) || data.students.find((item) => item.authUserId === user.id);
      if (!student) fail('Student profile not found.');
      return student;
    }

    if (path.startsWith('/api/students/') && method === 'PUT') {
      if (!user) fail('Please sign in to continue.');
      const student = findStudent(data, path.slice('/api/students/'.length));
      if (!student) fail('Student not found.');
      if (user.role !== 'admin' && !(user.role === 'student' && student.id === user.profileId)) {
        fail('Not authorized to update this student profile.');
      }
      Object.assign(student, {
        phone: body.phone ?? student.phone,
        address: body.address ?? student.address,
        updatedAt: stamp(),
      });
      return changed(student);
    }

    if (path === '/api/enrollments' && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      let enrollments = data.enrollments;
      if (user.role === 'student') enrollments = enrollments.filter((item) => item.studentId === user.profileId);
      else if (query.get('studentId')) enrollments = enrollments.filter((item) => item.studentId === query.get('studentId'));
      const enriched = enrollments.map((item) => ({
        ...item,
        course: data.courses.find((course) => course.id === item.courseId) || null,
      }));
      return { enrollments: enriched, total: enriched.length };
    }

    if (path === '/api/enrollments' && method === 'POST') {
      if (!user) fail('Please sign in to continue.');
      requireRole(user, ['student', 'admin']);
      const studentId = user.role === 'student' ? user.profileId : body.studentId;
      const course = findCourse(data, body.courseId || '');
      if (!studentId || !course) fail('Student and course are required.');
      if (data.enrollments.some((item) => item.studentId === studentId && item.courseId === course.id && item.status === 'Enrolled')) {
        fail(`Already enrolled in ${course.code}.`);
      }
      const stats = withCourseStats(data, course);
      if (!stats.seatsAvailable) fail(`No seats available in ${course.code}.`);
      const enrollment = {
        id: `enr-${crypto.randomUUID()}`,
        studentId,
        studentName: body.studentName || user.fullName,
        studentRoll: body.studentRoll || findStudent(data, studentId)?.rollNumber || '',
        courseId: course.id,
        courseCode: course.code,
        courseTitle: course.title,
        credits: course.credits,
        semester: Number(body.semester || course.semester),
        academicYear: course.academicYear,
        status: 'Enrolled',
        enrolledOn: new Date().toISOString().slice(0, 10),
        createdAt: stamp(),
        updatedAt: stamp(),
      };
      data.enrollments.push(enrollment);
      return changed({ ...enrollment, course });
    }

    if (path.startsWith('/api/enrollments/') && method === 'DELETE') {
      if (!user) fail('Please sign in to continue.');
      requireRole(user, ['student', 'admin']);
      const id = path.slice('/api/enrollments/'.length);
      const index = data.enrollments.findIndex((item) => item.id === id);
      if (index < 0) fail('Enrollment not found.');
      if (user.role === 'student' && data.enrollments[index].studentId !== user.profileId) fail('You can only drop your own courses.');
      const [removed] = data.enrollments.splice(index, 1);
      return changed({ deleted: true, enrollment: removed });
    }

    if (path === '/api/attendance' && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      const records = user.role === 'student'
        ? data.attendance.filter((item) => item.studentId === user.profileId)
        : data.attendance;
      return { records, total: records.length };
    }

    if (path === '/api/attendance/summary' && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      const records = user.role === 'student'
        ? data.attendance.filter((item) => item.studentId === user.profileId)
        : data.attendance.filter((item) => !query.get('studentId') || item.studentId === query.get('studentId'));
      return summarizeAttendance(records);
    }

    if (path.startsWith('/api/attendance/student/') && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      const studentId = path.slice('/api/attendance/student/'.length);
      if (user.role === 'student' && studentId !== user.profileId) fail('Students can only view their own attendance.');
      const records = data.attendance.filter((item) => item.studentId === studentId);
      return { studentId, ...summarizeAttendance(records), records };
    }

    if ((path === '/api/attendance/mark' || path === '/api/attendance') && method === 'POST') {
      if (!user) fail('Please sign in to continue.');
      requireRole(user, ['faculty', 'admin']);
      if (!body.courseId || !Array.isArray(body.entries) || !body.entries.length) fail('Course and attendance entries are required.');
      const course = findCourse(data, body.courseId);
      if (!course) fail('Course not found.');
      const saved = [];
      for (const entry of body.entries) {
        const student = findStudent(data, entry.studentId);
        if (!student) fail(`Student not found: ${entry.studentId || '(missing ID)'}.`);
        const date = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
        const session = body.session || 'Lecture';
        let record = data.attendance.find((item) =>
          item.studentId === entry.studentId && item.courseId === body.courseId && item.date === date && item.session === session
        );
        if (record) {
          record.status = entry.status === 'Absent' || entry.status === 'Late' ? entry.status : 'Present';
          record.updatedAt = stamp();
        } else {
          record = {
            id: `att-${crypto.randomUUID()}`,
            studentId: entry.studentId,
            studentName: entry.studentName || student.fullName,
            studentRoll: entry.studentRoll || student.rollNumber,
            courseId: body.courseId,
            courseCode: body.courseCode || course.code,
            courseTitle: body.courseTitle || course.title,
            semester: Number(body.semester || course.semester || 1),
            date,
            session,
            status: entry.status === 'Absent' || entry.status === 'Late' ? entry.status : 'Present',
            remarks: entry.remarks || '',
            markedBy: user.fullName,
            createdAt: stamp(),
            updatedAt: stamp(),
          };
          data.attendance.push(record);
        }
        saved.push(record);
      }
      return changed({ saved: saved.length, records: saved });
    }

    if (path === '/api/results' && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      let results = data.results;
      if (user.role === 'student') results = results.filter((item) => item.studentId === user.profileId && item.published !== false);
      else if (query.get('studentId')) results = results.filter((item) => item.studentId === query.get('studentId'));
      return { results, total: results.length, cgpa: computeGpa(results) };
    }

    if (path.startsWith('/api/results/student/') && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      const studentId = path.slice('/api/results/student/'.length);
      if (user.role === 'student' && studentId !== user.profileId) fail('Students can only view their own results.');
      const results = data.results.filter((item) => item.studentId === studentId && item.published !== false);
      return {
        studentId,
        cgpa: computeGpa(results),
        totalCourses: results.length,
        passedCourses: results.filter((item) => item.passed).length,
        failedCourses: results.filter((item) => !item.passed).length,
        totalCredits: results.reduce((sum, item) => sum + Number(item.credits || 3), 0),
        semesters: groupResults(results),
        results,
      };
    }

    if (path === '/api/results' && method === 'POST') {
      if (!user) fail('Please sign in to continue.');
      requireRole(user, ['faculty', 'admin']);
      const student = findStudent(data, body.studentId);
      const course = findCourse(data, body.courseId || '');
      const internalMarks = Number(body.internalMarks);
      const externalMarks = Number(body.externalMarks);
      if (!student || !course) fail('Student and course are required.');
      if (!Number.isFinite(internalMarks) || internalMarks < 0 || internalMarks > 40 ||
          !Number.isFinite(externalMarks) || externalMarks < 0 || externalMarks > 60) {
        fail('Marks are outside the allowed range.');
      }
      const totalMarks = Number((internalMarks + externalMarks).toFixed(2));
      const grade = gradeFor(totalMarks, internalMarks, externalMarks);
      const semester = Number(body.semester || course.semester);
      let result = data.results.find((item) =>
        item.studentId === student.id && item.courseId === course.id && Number(item.semester) === semester
      );
      const newResult = {
        studentId: student.id,
        studentName: student.fullName,
        studentRoll: student.rollNumber,
        departmentCode: student.departmentCode,
        courseId: course.id,
        courseCode: course.code,
        courseTitle: course.title,
        credits: Number(course.credits || 3),
        semester,
        academicYear: course.academicYear,
        examType: body.examType || 'Regular',
        internalMarks,
        externalMarks,
        totalMarks,
        maxMarks: 100,
        grade: grade.grade,
        gradePoint: grade.gradePoint,
        passed: grade.passed,
        published: true,
        enteredBy: user.fullName,
        updatedAt: stamp(),
      };
      if (result) Object.assign(result, newResult);
      else {
        result = { id: `res-${crypto.randomUUID()}`, ...newResult, createdAt: stamp() };
        data.results.push(result);
      }
      return changed({ updated: true, result });
    }

    if (path.startsWith('/api/reports/student/') && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      const studentId = path.slice('/api/reports/student/'.length);
      if (user.role === 'student' && studentId !== user.profileId) fail('Students can only view their own report.');
      const student = findStudent(data, studentId);
      if (!student) fail('Student not found.');
      const results = data.results.filter((item) => item.studentId === studentId && item.published !== false);
      const attendance = summarizeAttendance(data.attendance.filter((item) => item.studentId === studentId));
      const enrollments = data.enrollments.filter((item) => item.studentId === studentId);
      return {
        generatedAt: stamp(),
        student,
        cgpa: computeGpa(results),
        totalCredits: results.reduce((sum, item) => sum + Number(item.credits || 3), 0),
        passedCourses: results.filter((item) => item.passed).length,
        failedCourses: results.filter((item) => !item.passed).length,
        semesters: groupResults(results),
        attendance: { overall: attendance.overall, courses: attendance.courses },
        enrollmentsCount: enrollments.length,
      };
    }

    if (path === '/api/reports/overview' && method === 'GET') {
      if (!user) fail('Please sign in to continue.');
      requireRole(user, ['faculty', 'admin']);
      const results = data.results;
      return {
        metrics: {
          totalStudents: data.students.length,
          totalFaculty: data.faculty.length,
          totalCourses: data.courses.length,
          totalResults: results.length,
          passRate: results.length ? Number((results.filter((item) => item.passed).length / results.length * 100).toFixed(1)) : 0,
          averageMarks: results.length ? Number((results.reduce((sum, item) => sum + Number(item.totalMarks || 0), 0) / results.length).toFixed(1)) : 0,
          averageAttendance: summarizeAttendance(data.attendance).overall.percentage,
          overallCgpa: computeGpa(results),
        },
        gradeDistribution: {},
        coursePerformance: [],
        topStudents: [],
      };
    }

    fail(`Unknown demo API route: ${method} ${path}`);
  }

  window.CampuslyDemo = { api };
})();
