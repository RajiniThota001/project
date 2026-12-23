'use strict';

const { JsonStore } = require('../shared/store');
const { hashPassword } = require('../shared/auth');
const { enrichResult } = require('../shared/grades');

function seed(force = false) {
  const authStore = new JsonStore('auth', { users: [] });
  const studentStore = new JsonStore('students', { students: [] });
  const facultyStore = new JsonStore('faculty', { faculty: [] });
  const courseStore = new JsonStore('courses', { departments: [], courses: [], enrollments: [] });
  const attendanceStore = new JsonStore('attendance', { records: [] });
  const resultStore = new JsonStore('results', { results: [] });

  const alreadySeeded = authStore.list('users').length > 0 && studentStore.list('students').length > 0;
  if (alreadySeeded && !force) {
    console.log('[seed] Existing data detected — skipping seed (use --force to reset).');
    return false;
  }

  const now = new Date().toISOString();

  // 1. Departments
  const departments = [
    { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', hodName: 'Dr. Priya Nair', building: 'Block A (Turing Hall)', description: 'Algorithms, Systems, Cloud Computing, and Software Engineering.', establishedYear: 2002, createdAt: now, updatedAt: now },
    { id: 'dept-aids', code: 'AIDS', name: 'Artificial Intelligence & Data Science', hodName: 'Dr. Rajesh Kulkarni', building: 'Block B (Ramanujan Block)', description: 'Machine Learning, Deep Learning, NLP, and Big Data Analytics.', establishedYear: 2019, createdAt: now, updatedAt: now },
    { id: 'dept-ece', code: 'ECE', name: 'Electronics & Communication', hodName: 'Dr. Meera Iyer', building: 'Block C (Tesla Wing)', description: 'Embedded Systems, VLSI Design, Signal Processing, and IoT.', establishedYear: 2004, createdAt: now, updatedAt: now },
    { id: 'dept-me', code: 'ME', name: 'Mechanical Engineering', hodName: 'Dr. Suresh Rao', building: 'Block D (Visvesvaraya Block)', description: 'CAD/CAM, Robotics, Thermal Systems, and Manufacturing.', establishedYear: 2001, createdAt: now, updatedAt: now },
  ];

  // 2. Faculty
  const faculty = [
    { id: 'fac-01', authUserId: 'usr-fac-01', employeeId: 'FAC-CSE-01', fullName: 'Dr. Priya Nair', email: 'priya.nair@campus.edu', phone: '+91 98450 11001', departmentCode: 'CSE', designation: 'Professor & HOD', qualification: 'Ph.D. (IISc Bangalore)', specialization: 'Distributed Systems & Microservices', officeRoom: 'A-301', officeHours: 'Mon–Wed 2:00 PM – 4:00 PM', joiningYear: 2012, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'fac-02', authUserId: 'usr-fac-02', employeeId: 'FAC-CSE-02', fullName: 'Prof. Vikram Menon', email: 'vikram.menon@campus.edu', phone: '+91 98450 11002', departmentCode: 'CSE', designation: 'Associate Professor', qualification: 'M.Tech (IIT Madras)', specialization: 'Database Systems & Cloud', officeRoom: 'A-305', officeHours: 'Tue–Thu 11:00 AM – 1:00 PM', joiningYear: 2015, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'fac-03', authUserId: 'usr-fac-03', employeeId: 'FAC-AIDS-01', fullName: 'Dr. Rajesh Kulkarni', email: 'rajesh.k@campus.edu', phone: '+91 98450 11003', departmentCode: 'AIDS', designation: 'Professor & HOD', qualification: 'Ph.D. (IIT Bombay)', specialization: 'Machine Learning & NLP', officeRoom: 'B-204', officeHours: 'Mon–Fri 3:00 PM – 4:30 PM', joiningYear: 2016, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'fac-04', authUserId: 'usr-fac-04', employeeId: 'FAC-ECE-01', fullName: 'Dr. Meera Iyer', email: 'meera.iyer@campus.edu', phone: '+91 98450 11004', departmentCode: 'ECE', designation: 'Professor & HOD', qualification: 'Ph.D. (NIT Trichy)', specialization: 'VLSI & Embedded Systems', officeRoom: 'C-108', officeHours: 'Tue–Thu 2:00 PM – 4:00 PM', joiningYear: 2013, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'fac-05', authUserId: null, employeeId: 'FAC-ME-01', fullName: 'Dr. Suresh Rao', email: 'suresh.rao@campus.edu', phone: '+91 98450 11005', departmentCode: 'ME', designation: 'Professor & HOD', qualification: 'Ph.D. (IIT Kharagpur)', specialization: 'Robotics & Automation', officeRoom: 'D-102', officeHours: 'Wed–Fri 10:00 AM – 12:00 PM', joiningYear: 2010, status: 'Active', createdAt: now, updatedAt: now },
  ];

  // 3. Students
  const students = [
    { id: 'stu-01', authUserId: 'usr-stu-01', rollNumber: 'CSE24-101', fullName: 'Aarav Sharma', email: 'aarav.sharma@campus.edu', phone: '+91 98765 43210', departmentCode: 'CSE', semester: 5, batch: '2024-2028', dateOfBirth: '2006-04-18', gender: 'Male', bloodGroup: 'O+', address: '42 Indiranagar 100ft Rd, Bengaluru', guardianName: 'Rakesh Sharma', guardianPhone: '+91 98765 40001', advisorName: 'Dr. Priya Nair', cgpa: 8.67, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'stu-02', authUserId: 'usr-stu-02', rollNumber: 'CSE24-102', fullName: 'Diya Reddy', email: 'diya.reddy@campus.edu', phone: '+91 98765 43211', departmentCode: 'CSE', semester: 5, batch: '2024-2028', dateOfBirth: '2006-07-09', gender: 'Female', bloodGroup: 'A+', address: '18 Jubilee Hills, Hyderabad', guardianName: 'Prakash Reddy', guardianPhone: '+91 98765 40002', advisorName: 'Dr. Priya Nair', cgpa: 9.17, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'stu-03', authUserId: 'usr-stu-03', rollNumber: 'CSE24-103', fullName: 'Rohan Verma', email: 'rohan.verma@campus.edu', phone: '+91 98765 43212', departmentCode: 'CSE', semester: 5, batch: '2024-2028', dateOfBirth: '2006-01-25', gender: 'Male', bloodGroup: 'B+', address: '77 Koramangala 4th Block, Bengaluru', guardianName: 'Anil Verma', guardianPhone: '+91 98765 40003', advisorName: 'Prof. Vikram Menon', cgpa: 7.50, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'stu-04', authUserId: null, rollNumber: 'AIDS24-201', fullName: 'Ananya Krishnan', email: 'ananya.k@campus.edu', phone: '+91 98765 43213', departmentCode: 'AIDS', semester: 5, batch: '2024-2028', dateOfBirth: '2006-09-12', gender: 'Female', bloodGroup: 'AB+', address: '9 Adyar Main Rd, Chennai', guardianName: 'Krishnan Nair', guardianPhone: '+91 98765 40004', advisorName: 'Dr. Rajesh Kulkarni', cgpa: 8.83, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'stu-05', authUserId: null, rollNumber: 'ECE24-301', fullName: 'Kabir Patel', email: 'kabir.patel@campus.edu', phone: '+91 98765 43214', departmentCode: 'ECE', semester: 5, batch: '2024-2028', dateOfBirth: '2005-12-03', gender: 'Male', bloodGroup: 'O-', address: '15 Satellite Rd, Ahmedabad', guardianName: 'Hitesh Patel', guardianPhone: '+91 98765 40005', advisorName: 'Dr. Meera Iyer', cgpa: 7.83, status: 'Active', createdAt: now, updatedAt: now },
    { id: 'stu-06', authUserId: null, rollNumber: 'ME24-401', fullName: 'Sneha Joshi', email: 'sneha.joshi@campus.edu', phone: '+91 98765 43215', departmentCode: 'ME', semester: 5, batch: '2024-2028', dateOfBirth: '2006-03-21', gender: 'Female', bloodGroup: 'B-', address: '29 Kothrud, Pune', guardianName: 'Milind Joshi', guardianPhone: '+91 98765 40006', advisorName: 'Dr. Suresh Rao', cgpa: 8.17, status: 'Active', createdAt: now, updatedAt: now },
  ];

  // 4. Auth Users
  const users = [
    { id: 'usr-admin-01', email: 'admin@campus.edu', fullName: 'Dr. Kavitha Rao (Admin)', role: 'admin', profileId: null, passwordHash: hashPassword('admin123'), active: true, createdAt: now, updatedAt: now },
    { id: 'usr-fac-01', email: 'priya.nair@campus.edu', fullName: 'Dr. Priya Nair', role: 'faculty', profileId: 'fac-01', passwordHash: hashPassword('faculty123'), active: true, createdAt: now, updatedAt: now },
    { id: 'usr-fac-02', email: 'vikram.menon@campus.edu', fullName: 'Prof. Vikram Menon', role: 'faculty', profileId: 'fac-02', passwordHash: hashPassword('faculty123'), active: true, createdAt: now, updatedAt: now },
    { id: 'usr-fac-03', email: 'rajesh.k@campus.edu', fullName: 'Dr. Rajesh Kulkarni', role: 'faculty', profileId: 'fac-03', passwordHash: hashPassword('faculty123'), active: true, createdAt: now, updatedAt: now },
    { id: 'usr-fac-04', email: 'meera.iyer@campus.edu', fullName: 'Dr. Meera Iyer', role: 'faculty', profileId: 'fac-04', passwordHash: hashPassword('faculty123'), active: true, createdAt: now, updatedAt: now },
    { id: 'usr-stu-01', email: 'aarav.sharma@campus.edu', fullName: 'Aarav Sharma', role: 'student', profileId: 'stu-01', passwordHash: hashPassword('student123'), active: true, createdAt: now, updatedAt: now },
    { id: 'usr-stu-02', email: 'diya.reddy@campus.edu', fullName: 'Diya Reddy', role: 'student', profileId: 'stu-02', passwordHash: hashPassword('student123'), active: true, createdAt: now, updatedAt: now },
    { id: 'usr-stu-03', email: 'rohan.verma@campus.edu', fullName: 'Rohan Verma', role: 'student', profileId: 'stu-03', passwordHash: hashPassword('student123'), active: true, createdAt: now, updatedAt: now },
  ];

  // 5. Courses
  const courses = [
    // Semester 4 (completed historical courses)
    { id: 'crs-cs401', code: 'CS401', title: 'Data Structures & Algorithms', departmentCode: 'CSE', semester: 4, credits: 4, type: 'Core', facultyId: 'fac-01', facultyName: 'Dr. Priya Nair', capacity: 60, schedule: 'Mon / Wed / Fri 9:00 AM', room: 'A-101', description: 'Trees, graphs, dynamic programming, greedy algorithms, and complexity analysis.', academicYear: '2025-26', createdAt: now, updatedAt: now },
    { id: 'crs-cs402', code: 'CS402', title: 'Database Management Systems', departmentCode: 'CSE', semester: 4, credits: 4, type: 'Core', facultyId: 'fac-02', facultyName: 'Prof. Vikram Menon', capacity: 60, schedule: 'Tue / Thu 10:00 AM', room: 'A-102', description: 'Relational algebra, SQL, normalization, indexing, and transactions.', academicYear: '2025-26', createdAt: now, updatedAt: now },
    { id: 'crs-cs403', code: 'CS403', title: 'Operating Systems', departmentCode: 'CSE', semester: 4, credits: 3, type: 'Core', facultyId: 'fac-01', facultyName: 'Dr. Priya Nair', capacity: 60, schedule: 'Mon / Wed 11:00 AM', room: 'A-104', description: 'Processes, threads, CPU scheduling, deadlocks, memory & file systems.', academicYear: '2025-26', createdAt: now, updatedAt: now },

    // Semester 5 (active semester)
    { id: 'crs-cs501', code: 'CS501', title: 'Software Engineering & Microservices', departmentCode: 'CSE', semester: 5, credits: 4, type: 'Core', facultyId: 'fac-01', facultyName: 'Dr. Priya Nair', capacity: 45, schedule: 'Mon / Wed / Fri 10:00 AM', room: 'A-201', description: 'Agile methodologies, REST APIs, distributed microservices, and CI/CD.', academicYear: '2026-27', createdAt: now, updatedAt: now },
    { id: 'crs-cs502', code: 'CS502', title: 'Computer Networks', departmentCode: 'CSE', semester: 5, credits: 3, type: 'Core', facultyId: 'fac-02', facultyName: 'Prof. Vikram Menon', capacity: 45, schedule: 'Tue / Thu 9:30 AM', room: 'A-203', description: 'TCP/IP stack, routing algorithms, DNS, HTTP/3, and network security.', academicYear: '2026-27', createdAt: now, updatedAt: now },
    { id: 'crs-cs503', code: 'CS503', title: 'Web Technologies & Full Stack', departmentCode: 'CSE', semester: 5, credits: 3, type: 'Core', facultyId: 'fac-02', facultyName: 'Prof. Vikram Menon', capacity: 40, schedule: 'Tue / Thu 2:00 PM', room: 'A-Lab 2', description: 'Modern HTML/CSS/JS, Node.js APIs, authentication, and responsive UIs.', academicYear: '2026-27', createdAt: now, updatedAt: now },
    { id: 'crs-ai501', code: 'AI501', title: 'Machine Learning Fundamentals', departmentCode: 'AIDS', semester: 5, credits: 4, type: 'Core', facultyId: 'fac-03', facultyName: 'Dr. Rajesh Kulkarni', capacity: 40, schedule: 'Mon / Wed 2:00 PM', room: 'B-201', description: 'Supervised & unsupervised learning, evaluation metrics, and neural nets.', academicYear: '2026-27', createdAt: now, updatedAt: now },
    { id: 'crs-ec501', code: 'EC501', title: 'IoT & Embedded Systems', departmentCode: 'ECE', semester: 5, credits: 3, type: 'Elective', facultyId: 'fac-04', facultyName: 'Dr. Meera Iyer', capacity: 35, schedule: 'Fri 1:30 PM – 4:00 PM', room: 'C-Lab 1', description: 'Microcontrollers, sensor networks, MQTT, and edge computing.', academicYear: '2026-27', createdAt: now, updatedAt: now },
    // Open Electives for Student Enrollment Demo
    { id: 'crs-cs504', code: 'CS504', title: 'Cloud Computing & DevOps', departmentCode: 'CSE', semester: 5, credits: 3, type: 'Elective', facultyId: 'fac-01', facultyName: 'Dr. Priya Nair', capacity: 30, schedule: 'Wed / Fri 3:00 PM', room: 'A-205', description: 'Containers, Kubernetes orchestration, serverless, and observability.', academicYear: '2026-27', createdAt: now, updatedAt: now },
    { id: 'crs-cs505', code: 'CS505', title: 'Cybersecurity Essentials', departmentCode: 'CSE', semester: 5, credits: 3, type: 'Elective', facultyId: 'fac-02', facultyName: 'Prof. Vikram Menon', capacity: 30, schedule: 'Thu 4:00 PM – 6:00 PM', room: 'A-206', description: 'Cryptography, OWASP Top 10, identity security, and threat modeling.', academicYear: '2026-27', createdAt: now, updatedAt: now },
  ];

  // 6. Enrollments
  const enrollments = [];
  const enrollPairs = [
    // Aarav Sharma (enrolled in 4 active Sem 5 courses — leaves CS504, CS505, EC501 open to register!)
    ['stu-01', 'crs-cs501'],
    ['stu-01', 'crs-cs502'],
    ['stu-01', 'crs-cs503'],
    ['stu-01', 'crs-ai501'],
    // Diya Reddy
    ['stu-02', 'crs-cs501'],
    ['stu-02', 'crs-cs502'],
    ['stu-02', 'crs-cs503'],
    ['stu-02', 'crs-cs504'],
    // Rohan Verma
    ['stu-03', 'crs-cs501'],
    ['stu-03', 'crs-cs502'],
    ['stu-03', 'crs-cs503'],
    // Ananya Krishnan
    ['stu-04', 'crs-ai501'],
    ['stu-04', 'crs-cs501'],
    ['stu-04', 'crs-cs504'],
    // Kabir Patel
    ['stu-05', 'crs-ec501'],
    ['stu-05', 'crs-cs502'],
    // Sneha Joshi
    ['stu-06', 'crs-ec501'],
    ['stu-06', 'crs-ai501'],
  ];

  const stuMap = new Map(students.map((s) => [s.id, s]));
  const crsMap = new Map(courses.map((c) => [c.id, c]));

  enrollPairs.forEach(([stuId, crsId], idx) => {
    const s = stuMap.get(stuId);
    const c = crsMap.get(crsId);
    enrollments.push({
      id: `enr-${String(idx + 1).padStart(3, '0')}`,
      studentId: s.id,
      studentName: s.fullName,
      studentRoll: s.rollNumber,
      courseId: c.id,
      courseCode: c.code,
      courseTitle: c.title,
      credits: c.credits,
      semester: c.semester,
      academicYear: c.academicYear,
      status: 'Enrolled',
      enrolledOn: '2026-08-05',
      createdAt: now,
      updatedAt: now,
    });
  });

  // 7. Attendance Records (10 class sessions per active enrolled course)
  const attendanceRecords = [];
  const dates = [
    '2026-11-16', '2026-11-19', '2026-11-23', '2026-11-26', '2026-11-30',
    '2026-12-03', '2026-12-07', '2026-12-10', '2026-12-14', '2026-12-17',
  ];

  let attSeq = 1;
  for (const enr of enrollments) {
    const c = crsMap.get(enr.courseId);
    // Deterministic patterns so numbers look realistic and highlight <75% shortage badge
    dates.forEach((date, i) => {
      let st = 'Present';
      if (enr.studentId === 'stu-01' && enr.courseId === 'crs-cs502') {
        // Aarav has 70% in Computer Networks (7/10) -> shortage alert demo!
        st = (i === 1 || i === 4 || i === 8) ? 'Absent' : 'Present';
      } else if (enr.studentId === 'stu-01' && enr.courseId === 'crs-cs501') {
        // Aarav has 90% in CS501 (8 Present, 1 Late, 1 Absent)
        st = i === 6 ? 'Absent' : i === 2 ? 'Late' : 'Present';
      } else if (enr.studentId === 'stu-01' && enr.courseId === 'crs-cs503') {
        // 100%
        st = 'Present';
      } else if (enr.studentId === 'stu-01' && enr.courseId === 'crs-ai501') {
        // 80%
        st = (i === 3 || i === 7) ? 'Absent' : 'Present';
      } else if (enr.studentId === 'stu-03') {
        // Rohan has lower attendance
        st = (i % 3 === 0) ? 'Absent' : 'Present';
      } else if ((attSeq + i) % 9 === 0) {
        st = 'Absent';
      } else if ((attSeq + i) % 13 === 0) {
        st = 'Late';
      }

      attendanceRecords.push({
        id: `att-${String(attSeq++).padStart(4, '0')}`,
        studentId: enr.studentId,
        studentName: enr.studentName,
        studentRoll: enr.studentRoll,
        courseId: enr.courseId,
        courseCode: c.code,
        courseTitle: c.title,
        semester: c.semester,
        date,
        session: 'Lecture 1',
        status: st,
        remarks: st === 'Late' ? 'Arrived 10m late' : '',
        markedBy: c.facultyName,
        createdAt: now,
        updatedAt: now,
      });
    });
  }

  // 8. Examination Results (Internal max 40, External max 60)
  const rawResults = [
    // Aarav Sharma - Semester 4
    { studentId: 'stu-01', courseId: 'crs-cs401', internalMarks: 36, externalMarks: 52, semester: 4, examType: 'Regular' },
    { studentId: 'stu-01', courseId: 'crs-cs402', internalMarks: 34, externalMarks: 49, semester: 4, examType: 'Regular' },
    { studentId: 'stu-01', courseId: 'crs-cs403', internalMarks: 32, externalMarks: 45, semester: 4, examType: 'Regular' },
    // Aarav Sharma - Semester 5
    { studentId: 'stu-01', courseId: 'crs-cs501', internalMarks: 38, externalMarks: 54, semester: 5, examType: 'Regular' },
    { studentId: 'stu-01', courseId: 'crs-cs502', internalMarks: 28, externalMarks: 40, semester: 5, examType: 'Regular' },
    { studentId: 'stu-01', courseId: 'crs-cs503', internalMarks: 37, externalMarks: 51, semester: 5, examType: 'Regular' },
    { studentId: 'stu-01', courseId: 'crs-ai501', internalMarks: 33, externalMarks: 46, semester: 5, examType: 'Regular' },

    // Diya Reddy
    { studentId: 'stu-02', courseId: 'crs-cs401', internalMarks: 39, externalMarks: 56, semester: 4, examType: 'Regular' },
    { studentId: 'stu-02', courseId: 'crs-cs402', internalMarks: 38, externalMarks: 54, semester: 4, examType: 'Regular' },
    { studentId: 'stu-02', courseId: 'crs-cs501', internalMarks: 39, externalMarks: 55, semester: 5, examType: 'Regular' },
    { studentId: 'stu-02', courseId: 'crs-cs502', internalMarks: 35, externalMarks: 50, semester: 5, examType: 'Regular' },
    { studentId: 'stu-02', courseId: 'crs-cs503', internalMarks: 36, externalMarks: 53, semester: 5, examType: 'Regular' },
    { studentId: 'stu-02', courseId: 'crs-cs504', internalMarks: 37, externalMarks: 52, semester: 5, examType: 'Regular' },

    // Rohan Verma
    { studentId: 'stu-03', courseId: 'crs-cs401', internalMarks: 27, externalMarks: 38, semester: 4, examType: 'Regular' },
    { studentId: 'stu-03', courseId: 'crs-cs501', internalMarks: 29, externalMarks: 41, semester: 5, examType: 'Regular' },
    { studentId: 'stu-03', courseId: 'crs-cs502', internalMarks: 19, externalMarks: 18, semester: 5, examType: 'Regular' },
    { studentId: 'stu-03', courseId: 'crs-cs503', internalMarks: 31, externalMarks: 44, semester: 5, examType: 'Regular' },

    // Ananya Krishnan
    { studentId: 'stu-04', courseId: 'crs-ai501', internalMarks: 37, externalMarks: 54, semester: 5, examType: 'Regular' },
    { studentId: 'stu-04', courseId: 'crs-cs501', internalMarks: 35, externalMarks: 49, semester: 5, examType: 'Regular' },
    { studentId: 'stu-04', courseId: 'crs-cs504', internalMarks: 36, externalMarks: 50, semester: 5, examType: 'Regular' },

    // Kabir Patel
    { studentId: 'stu-05', courseId: 'crs-ec501', internalMarks: 30, externalMarks: 43, semester: 5, examType: 'Regular' },
    { studentId: 'stu-05', courseId: 'crs-cs502', internalMarks: 28, externalMarks: 39, semester: 5, examType: 'Regular' },

    // Sneha Joshi
    { studentId: 'stu-06', courseId: 'crs-ec501', internalMarks: 33, externalMarks: 48, semester: 5, examType: 'Regular' },
    { studentId: 'stu-06', courseId: 'crs-ai501', internalMarks: 32, externalMarks: 45, semester: 5, examType: 'Regular' },
  ];

  const results = rawResults.map((rr, idx) => {
    const s = stuMap.get(rr.studentId);
    const c = crsMap.get(rr.courseId);
    return {
      id: `res-${String(idx + 1).padStart(3, '0')}`,
      ...enrichResult({
        studentId: s.id,
        studentName: s.fullName,
        studentRoll: s.rollNumber,
        departmentCode: s.departmentCode,
        courseId: c.id,
        courseCode: c.code,
        courseTitle: c.title,
        credits: c.credits,
        semester: rr.semester,
        academicYear: c.academicYear,
        examType: rr.examType,
        internalMarks: rr.internalMarks,
        externalMarks: rr.externalMarks,
        published: true,
        enteredBy: c.facultyName,
      }),
      createdAt: now,
      updatedAt: now,
    };
  });

  authStore.replaceAll({ users });
  studentStore.replaceAll({ students });
  facultyStore.replaceAll({ faculty });
  courseStore.replaceAll({ departments, courses, enrollments });
  attendanceStore.replaceAll({ records: attendanceRecords });
  resultStore.replaceAll({ results });

  console.log(
    `[seed] Seeded: ${users.length} users, ${students.length} students, ${faculty.length} faculty, ` +
    `${departments.length} departments, ${courses.length} courses, ${enrollments.length} enrollments, ` +
    `${attendanceRecords.length} attendance records, ${results.length} results.`
  );
  return true;
}

if (require.main === module) {
  const force = process.argv.includes('--force');
  seed(force);
}

module.exports = { seed };
