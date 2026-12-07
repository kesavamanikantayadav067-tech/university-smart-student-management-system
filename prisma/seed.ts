import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  AttendanceStatus,
  CategoryQuota,
  CertificateStatus,
  CertificateType,
  CourseType,
  ExamType,
  InvoiceStatus,
  LoanStatus,
  MaterialType,
  MessPlan,
  NotificationChannel,
  NotificationStatus,
  PaymentGatewayProvider,
  PaymentStatus,
  PlacementAppStatus,
  PlacementDriveStatus,
  Role,
  SlotType,
  StudentStatus,
  SubmissionStatus,
  TicketStatus,
} from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { signStudentQr, signTranscriptHash } from "../src/lib/crypto";

function computeGradeFromTotal(total: number): { letterGrade: string; gradePoint: number; isBacklog: boolean } {
  if (total >= 90) return { letterGrade: "O", gradePoint: 10, isBacklog: false };
  if (total >= 80) return { letterGrade: "A+", gradePoint: 9, isBacklog: false };
  if (total >= 70) return { letterGrade: "A", gradePoint: 8, isBacklog: false };
  if (total >= 60) return { letterGrade: "B+", gradePoint: 7, isBacklog: false };
  if (total >= 50) return { letterGrade: "B", gradePoint: 6, isBacklog: false };
  if (total >= 40) return { letterGrade: "C", gradePoint: 5, isBacklog: false };
  return { letterGrade: "F", gradePoint: 0, isBacklog: true };
}

const STUDENT_NAMES = [
  "Aarav Sharma",
  "Diya Patel",
  "Rohan Verma",
  "Ananya Reddy",
  "Kabir Malhotra",
  "Ishita Joshi",
  "Vivaan Nair",
  "Meera Krishnan",
  "Aditya Kulkarni",
  "Sanya Kapoor",
  "Arjun Deshmukh",
  "Tanvi Iyer",
  "Karthik Menon",
  "Neha Agarwal",
  "Siddharth Bhatia",
  "Riya Chatterjee",
  "Pranav Rao",
  "Kavya Srinivasan",
  "Devansh Mehta",
  "Shruti Gupta",
  "Nikhil Bansal",
  "Pooja Choudhary",
  "Harshvardhan Singh",
  "Aishwarya Pillai",
  "Yashwant Tiwari",
  "Nandini Saxena",
  "Manav Joshi",
  "Ritika Mishra",
  "Omkar Pawar",
  "Zoya Khan",
];

async function main() {
  console.log("Seeding Vanguard University ERP PostgreSQL database...");

  const passwordHash = await bcrypt.hash("Password123!", 10);

  const existingUni = await prisma.university.findUnique({ where: { code: "VU-2026" } });
  if (existingUni) {
    console.log("Base VU-2026 data exists. Ensuring extended SMS roles & enterprise modules...");
    await seedExtendedEnterpriseModules(passwordHash);
    return;
  }

  // 1. University -> Faculties/Schools -> Departments -> Programs
  const university = await prisma.university.create({
    data: {
      name: "Vanguard Institute of Technology & Management",
      shortName: "Vanguard University",
      code: "VU-2026",
      address: "Sector 14, Knowledge Corridor, Bengaluru 560103",
      website: "https://vanguard.edu.in",
      registrarName: "Dr. Arvind Menon",
      accreditation: "NAAC A+ | NBA Tier-1 Autonomous University",
    },
  });

  const engSchool = await prisma.facultySchool.create({
    data: {
      universityId: university.id,
      name: "School of Engineering & Technology",
      code: "SOET",
      deanName: "Prof. Dr. S. Venkatesh",
    },
  });

  const mgmtSchool = await prisma.facultySchool.create({
    data: {
      universityId: university.id,
      name: "School of Management & Commerce",
      code: "SOMC",
      deanName: "Prof. Dr. Nandita Bose",
    },
  });

  const deptCse = await prisma.department.create({
    data: {
      facultySchoolId: engSchool.id,
      name: "Computer Science & Engineering",
      code: "CSE",
      hodName: "Prof. Dr. Ananya Iyer",
      description: "AI, Distributed Systems, Cloud Architecture, and Software Engineering.",
    },
  });

  const deptEce = await prisma.department.create({
    data: {
      facultySchoolId: engSchool.id,
      name: "Electronics & Communication",
      code: "ECE",
      hodName: "Prof. Meera Nair",
      description: "VLSI Design, Embedded Systems, IoT, and Signal Processing.",
    },
  });

  const deptMba = await prisma.department.create({
    data: {
      facultySchoolId: mgmtSchool.id,
      name: "Business Administration",
      code: "MBA",
      hodName: "Dr. Siddharth Verma",
      description: "Corporate Finance, Quantitative Analytics, and Strategic Operations.",
    },
  });

  const progBtechCse = await prisma.program.create({
    data: {
      departmentId: deptCse.id,
      name: "B.Tech Computer Science & Engineering",
      code: "BTECH-CSE",
      degreeLevel: "UG",
      durationSemesters: 8,
      totalCreditsRequired: 160,
    },
  });

  const progMba = await prisma.program.create({
    data: {
      departmentId: deptMba.id,
      name: "Master of Business Administration",
      code: "MBA-EXEC",
      degreeLevel: "PG",
      durationSemesters: 4,
      totalCreditsRequired: 84,
    },
  });

  // 2. Academic Batches, Semesters, Sections
  const batchCse25 = await prisma.academicBatch.create({
    data: {
      programId: progBtechCse.id,
      name: "2025-2029",
      startYear: 2025,
      endYear: 2029,
      currentSemesterNo: 3,
    },
  });

  const batchCse24 = await prisma.academicBatch.create({
    data: {
      programId: progBtechCse.id,
      name: "2024-2028",
      startYear: 2024,
      endYear: 2028,
      currentSemesterNo: 5,
    },
  });

  const batchMba25 = await prisma.academicBatch.create({
    data: {
      programId: progMba.id,
      name: "2025-2027",
      startYear: 2025,
      endYear: 2027,
      currentSemesterNo: 3,
    },
  });

  const semCse3 = await prisma.semester.create({
    data: {
      batchId: batchCse25.id,
      semesterNumber: 3,
      label: "B.Tech CSE • Semester 3 (Fall 2026)",
      startDate: new Date("2026-08-01"),
      endDate: new Date("2026-12-20"),
      isCurrent: true,
    },
  });

  const semCse5 = await prisma.semester.create({
    data: {
      batchId: batchCse24.id,
      semesterNumber: 5,
      label: "B.Tech CSE • Semester 5 (Fall 2026)",
      startDate: new Date("2026-08-01"),
      endDate: new Date("2026-12-20"),
      isCurrent: true,
    },
  });

  const semMba3 = await prisma.semester.create({
    data: {
      batchId: batchMba25.id,
      semesterNumber: 3,
      label: "MBA • Semester 3 (Fall 2026)",
      startDate: new Date("2026-08-01"),
      endDate: new Date("2026-12-20"),
      isCurrent: true,
    },
  });

  // 3. Staff & RBAC Users (Super Admin, Finance, Placement, 4 Faculty)
  const superAdmin = await prisma.user.create({
    data: {
      name: "Dr. Arvind Menon",
      email: "registrar@vanguard.edu.in",
      passwordHash,
      role: Role.SUPER_ADMIN,
      phone: "+919845000001",
    },
  });

  const financeOfficer = await prisma.user.create({
    data: {
      name: "CA Priya Deshmukh",
      email: "finance@vanguard.edu.in",
      passwordHash,
      role: Role.FINANCE_OFFICER,
      phone: "+919845000002",
    },
  });

  const placementOfficer = await prisma.user.create({
    data: {
      name: "Vikramaditya Rao",
      email: "placement@vanguard.edu.in",
      passwordHash,
      role: Role.PLACEMENT_OFFICER,
      phone: "+919845000003",
    },
  });

  const facultyConfigs = [
    {
      name: "Prof. Dr. Ananya Iyer",
      email: "hod.cse@vanguard.edu.in",
      empId: "FAC-CSE-101",
      deptId: deptCse.id,
      designation: "Professor & HOD (CSE)",
      isHod: true,
      qual: "Ph.D. (IISc Bengaluru)",
      spec: "Distributed Systems & Algorithms",
      phone: "+919845000101",
    },
    {
      name: "Dr. Rajesh Kulkarni",
      email: "faculty.dbms@vanguard.edu.in",
      empId: "FAC-CSE-102",
      deptId: deptCse.id,
      designation: "Associate Professor",
      isHod: false,
      qual: "Ph.D. (IIT Bombay)",
      spec: "Database Internals & Machine Learning",
      phone: "+919845000102",
    },
    {
      name: "Prof. Meera Nair",
      email: "faculty.ece@vanguard.edu.in",
      empId: "FAC-ECE-201",
      deptId: deptEce.id,
      designation: "Professor & HOD (ECE)",
      isHod: true,
      qual: "M.Tech, Ph.D. (IIT Madras)",
      spec: "Microprocessors & Embedded Systems",
      phone: "+919845000201",
    },
    {
      name: "Dr. Siddharth Verma",
      email: "faculty.mba@vanguard.edu.in",
      empId: "FAC-MBA-301",
      deptId: deptMba.id,
      designation: "Professor & HOD (MBA)",
      isHod: true,
      qual: "Ph.D., CFA (IIM Ahmedabad)",
      spec: "Corporate Finance & Operations",
      phone: "+919845000301",
    },
  ];

  const facultyProfiles = [];
  for (const fc of facultyConfigs) {
    const fUser = await prisma.user.create({
      data: {
        name: fc.name,
        email: fc.email,
        passwordHash,
        role: Role.FACULTY,
        phone: fc.phone,
      },
    });
    const fProfile = await prisma.facultyProfile.create({
      data: {
        userId: fUser.id,
        employeeId: fc.empId,
        departmentId: fc.deptId,
        designation: fc.designation,
        isHod: fc.isHod,
        qualification: fc.qual,
        specialization: fc.spec,
        maxWeeklyHours: 18,
      },
    });
    facultyProfiles.push(fProfile);
  }

  const [facAnanya, facRajesh, facMeera, facSiddharth] = facultyProfiles;

  // Sections
  const secCse3A = await prisma.section.create({
    data: { semesterId: semCse3.id, name: "A", roomNumber: "AB1-301", capacity: 60, advisorId: facAnanya.id },
  });
  const secCse3B = await prisma.section.create({
    data: { semesterId: semCse3.id, name: "B", roomNumber: "AB1-302", capacity: 60, advisorId: facRajesh.id },
  });
  const secCse5A = await prisma.section.create({
    data: { semesterId: semCse5.id, name: "A", roomNumber: "AB1-501", capacity: 60, advisorId: facAnanya.id },
  });
  const secMba3A = await prisma.section.create({
    data: { semesterId: semMba3.id, name: "A", roomNumber: "MB-201", capacity: 45, advisorId: facSiddharth.id },
  });

  // 4. 8 Credit Courses (L-T-P)
  const cCs301 = await prisma.course.create({
    data: {
      departmentId: deptCse.id,
      programId: progBtechCse.id,
      semesterNumber: 3,
      code: "CS301",
      title: "Data Structures & Algorithms",
      courseType: CourseType.CORE,
      lectureHours: 3,
      tutorialHours: 1,
      practicalHours: 2,
      credits: 4,
      syllabusSummary: "Trees, Graphs, Dynamic Programming, Greedy & NP-Completeness.",
    },
  });
  const cCs302 = await prisma.course.create({
    data: {
      departmentId: deptCse.id,
      programId: progBtechCse.id,
      semesterNumber: 3,
      code: "CS302",
      title: "Database Management Systems",
      courseType: CourseType.CORE,
      lectureHours: 3,
      tutorialHours: 0,
      practicalHours: 2,
      credits: 4,
      syllabusSummary: "Relational Algebra, SQL, Query Optimization, ACID & MVCC.",
    },
  });
  const cCs303 = await prisma.course.create({
    data: {
      departmentId: deptCse.id,
      programId: progBtechCse.id,
      semesterNumber: 3,
      code: "CS303",
      title: "Operating Systems Lab",
      courseType: CourseType.LAB,
      lectureHours: 0,
      tutorialHours: 0,
      practicalHours: 4,
      credits: 2,
      syllabusSummary: "POSIX threads, CPU scheduling simulations, Memory Allocators.",
    },
  });
  const cEc301 = await prisma.course.create({
    data: {
      departmentId: deptEce.id,
      programId: progBtechCse.id,
      semesterNumber: 3,
      code: "EC301",
      title: "Microprocessors & Embedded Systems",
      courseType: CourseType.CORE,
      lectureHours: 3,
      tutorialHours: 1,
      practicalHours: 0,
      credits: 4,
      syllabusSummary: "ARM Cortex-M architecture, Interrupts, DMA & RTOS fundamentals.",
    },
  });
  const cCs501 = await prisma.course.create({
    data: {
      departmentId: deptCse.id,
      programId: progBtechCse.id,
      semesterNumber: 5,
      code: "CS501",
      title: "Distributed Systems & Cloud",
      courseType: CourseType.CORE,
      lectureHours: 3,
      tutorialHours: 1,
      practicalHours: 0,
      credits: 4,
      syllabusSummary: "Raft consensus, Vector clocks, MapReduce, Kubernetes architecture.",
    },
  });
  const cCs502 = await prisma.course.create({
    data: {
      departmentId: deptCse.id,
      programId: progBtechCse.id,
      semesterNumber: 5,
      code: "CS502",
      title: "Machine Learning & Neural Nets",
      courseType: CourseType.ELECTIVE,
      lectureHours: 3,
      tutorialHours: 0,
      practicalHours: 2,
      credits: 4,
      syllabusSummary: "Regression, SVMs, Backpropagation, Transformers & Evaluation.",
    },
  });
  const cMg301 = await prisma.course.create({
    data: {
      departmentId: deptMba.id,
      programId: progMba.id,
      semesterNumber: 3,
      code: "MG301",
      title: "Corporate Finance & Valuation",
      courseType: CourseType.CORE,
      lectureHours: 3,
      tutorialHours: 1,
      practicalHours: 0,
      credits: 4,
      syllabusSummary: "DCF modeling, WACC, Capital Structure, M&A Valuation.",
    },
  });
  const cMg302 = await prisma.course.create({
    data: {
      departmentId: deptMba.id,
      programId: progMba.id,
      semesterNumber: 3,
      code: "MG302",
      title: "Strategic Operations & Analytics",
      courseType: CourseType.ELECTIVE,
      lectureHours: 3,
      tutorialHours: 0,
      practicalHours: 0,
      credits: 3,
      syllabusSummary: "Supply Chain Optimization, Six Sigma & Predictive Modeling.",
    },
  });

  // Course Offerings
  const offCs301A = await prisma.courseOffering.create({
    data: { courseId: cCs301.id, sectionId: secCse3A.id, semesterId: semCse3.id, facultyId: facAnanya.id },
  });
  const offCs302A = await prisma.courseOffering.create({
    data: { courseId: cCs302.id, sectionId: secCse3A.id, semesterId: semCse3.id, facultyId: facRajesh.id },
  });
  const offCs303A = await prisma.courseOffering.create({
    data: { courseId: cCs303.id, sectionId: secCse3A.id, semesterId: semCse3.id, facultyId: facRajesh.id },
  });
  const offEc301A = await prisma.courseOffering.create({
    data: { courseId: cEc301.id, sectionId: secCse3A.id, semesterId: semCse3.id, facultyId: facMeera.id },
  });
  const offCs301B = await prisma.courseOffering.create({
    data: { courseId: cCs301.id, sectionId: secCse3B.id, semesterId: semCse3.id, facultyId: facAnanya.id },
  });
  const offCs302B = await prisma.courseOffering.create({
    data: { courseId: cCs302.id, sectionId: secCse3B.id, semesterId: semCse3.id, facultyId: facRajesh.id },
  });
  const offCs501A = await prisma.courseOffering.create({
    data: { courseId: cCs501.id, sectionId: secCse5A.id, semesterId: semCse5.id, facultyId: facAnanya.id },
  });
  const offCs502A = await prisma.courseOffering.create({
    data: { courseId: cCs502.id, sectionId: secCse5A.id, semesterId: semCse5.id, facultyId: facRajesh.id },
  });
  const offMg301A = await prisma.courseOffering.create({
    data: { courseId: cMg301.id, sectionId: secMba3A.id, semesterId: semMba3.id, facultyId: facSiddharth.id },
  });
  const offMg302A = await prisma.courseOffering.create({
    data: { courseId: cMg302.id, sectionId: secMba3A.id, semesterId: semMba3.id, facultyId: facSiddharth.id },
  });

  // Clash-Free Timetable Slots
  await prisma.timetableSlot.createMany({
    data: [
      { courseOfferingId: offCs301A.id, sectionId: secCse3A.id, facultyId: facAnanya.id, dayOfWeek: 1, startTime: "09:00", endTime: "10:00", roomNumber: "AB1-301", slotType: SlotType.LECTURE },
      { courseOfferingId: offCs302A.id, sectionId: secCse3A.id, facultyId: facRajesh.id, dayOfWeek: 1, startTime: "10:00", endTime: "11:00", roomNumber: "AB1-301", slotType: SlotType.LECTURE },
      { courseOfferingId: offEc301A.id, sectionId: secCse3A.id, facultyId: facMeera.id, dayOfWeek: 1, startTime: "11:15", endTime: "12:15", roomNumber: "AB1-301", slotType: SlotType.LECTURE },
      { courseOfferingId: offCs303A.id, sectionId: secCse3A.id, facultyId: facRajesh.id, dayOfWeek: 2, startTime: "14:00", endTime: "16:00", roomNumber: "LAB-OS-01", slotType: SlotType.LAB },
      { courseOfferingId: offCs301A.id, sectionId: secCse3A.id, facultyId: facAnanya.id, dayOfWeek: 3, startTime: "09:00", endTime: "10:00", roomNumber: "AB1-301", slotType: SlotType.TUTORIAL },
      { courseOfferingId: offCs302A.id, sectionId: secCse3A.id, facultyId: facRajesh.id, dayOfWeek: 4, startTime: "10:00", endTime: "11:00", roomNumber: "AB1-301", slotType: SlotType.LECTURE },
      { courseOfferingId: offEc301A.id, sectionId: secCse3A.id, facultyId: facMeera.id, dayOfWeek: 5, startTime: "11:15", endTime: "12:15", roomNumber: "AB1-301", slotType: SlotType.LECTURE },
      // Sec 3B (non-overlapping faculty & rooms)
      { courseOfferingId: offCs301B.id, sectionId: secCse3B.id, facultyId: facAnanya.id, dayOfWeek: 1, startTime: "10:00", endTime: "11:00", roomNumber: "AB1-302", slotType: SlotType.LECTURE },
      { courseOfferingId: offCs302B.id, sectionId: secCse3B.id, facultyId: facRajesh.id, dayOfWeek: 2, startTime: "09:00", endTime: "10:00", roomNumber: "AB1-302", slotType: SlotType.LECTURE },
      // Sec 5A
      { courseOfferingId: offCs501A.id, sectionId: secCse5A.id, facultyId: facAnanya.id, dayOfWeek: 2, startTime: "11:15", endTime: "12:15", roomNumber: "AB1-501", slotType: SlotType.LECTURE },
      { courseOfferingId: offCs502A.id, sectionId: secCse5A.id, facultyId: facRajesh.id, dayOfWeek: 3, startTime: "11:15", endTime: "12:15", roomNumber: "AB1-501", slotType: SlotType.LECTURE },
      // MBA 3A
      { courseOfferingId: offMg301A.id, sectionId: secMba3A.id, facultyId: facSiddharth.id, dayOfWeek: 1, startTime: "09:00", endTime: "10:00", roomNumber: "MB-201", slotType: SlotType.LECTURE },
      { courseOfferingId: offMg302A.id, sectionId: secMba3A.id, facultyId: facSiddharth.id, dayOfWeek: 3, startTime: "10:00", endTime: "11:00", roomNumber: "MB-201", slotType: SlotType.LECTURE },
    ],
  });

  // 5. LMS Materials & Assignments
  await prisma.courseMaterial.createMany({
    data: [
      { courseOfferingId: offCs301A.id, title: "CS301 Complete Course Syllabus & Grading Policy", moduleName: "Course Overview", materialType: MaterialType.SYLLABUS, resourceUrl: "https://docs.vanguard.edu.in/cs301-syllabus.pdf", description: "L-T-P 3-1-2, 30% Internal + 20% Midterm + 50% End-Sem." },
      { courseOfferingId: offCs301A.id, title: "Unit 3: Red-Black Trees & AVL Rotations", moduleName: "Balanced Search Trees", materialType: MaterialType.SLIDES, resourceUrl: "https://docs.vanguard.edu.in/cs301-avl-rb.pdf", description: "Annotated lecture deck with amortized complexity proofs." },
      { courseOfferingId: offCs302A.id, title: "MVCC & Snapshot Isolation in PostgreSQL", moduleName: "Transactions & Concurrency", materialType: MaterialType.READING, resourceUrl: "https://docs.vanguard.edu.in/cs302-mvcc.pdf", description: "Deep dive into Postgres tuple visibility and WAL." },
      { courseOfferingId: offCs501A.id, title: "Raft Consensus Protocol Walkthrough", moduleName: "Distributed Consensus", materialType: MaterialType.VIDEO_LINK, resourceUrl: "https://docs.vanguard.edu.in/cs501-raft", description: "Leader election, log replication, and split-brain prevention." },
    ],
  });

  const assign1 = await prisma.assignment.create({
    data: {
      courseOfferingId: offCs301A.id,
      title: "Implement Lock-Free Concurrent SkipList",
      description: "Write a benchmarked C++/Rust SkipList and compare latency against std::map.",
      dueDate: new Date("2026-12-10"),
      maxMarks: 15,
      rubric: "Correctness (7), Benchmarks (5), Code Clarity (3)",
    },
  });

  const assign2 = await prisma.assignment.create({
    data: {
      courseOfferingId: offCs302A.id,
      title: "B+ Tree Page Index Serializer",
      description: "Design a 4KB slotted page layout supporting insert/split and range scans.",
      dueDate: new Date("2026-12-12"),
      maxMarks: 15,
      rubric: "Page Layout (6), Split Logic (6), Unit Tests (3)",
    },
  });

  // 6. Fee Structures & Scholarships
  await prisma.feeStructure.createMany({
    data: [
      { programId: progBtechCse.id, semesterNumber: 3, tuitionFee: 75000, examFee: 3500, labFee: 5000, libraryFee: 2000, lateFeePerDay: 100, dueDate: new Date("2026-11-15") },
      { programId: progBtechCse.id, semesterNumber: 5, tuitionFee: 78000, examFee: 3500, labFee: 5500, libraryFee: 2000, lateFeePerDay: 100, dueDate: new Date("2026-11-15") },
      { programId: progMba.id, semesterNumber: 3, tuitionFee: 115000, examFee: 4500, labFee: 3000, libraryFee: 2500, lateFeePerDay: 150, dueDate: new Date("2026-11-15") },
    ],
  });

  await prisma.scholarship.createMany({
    data: [
      { name: "Chancellor's Merit Scholarship", code: "MERIT-25", discountPercent: 25, fixedAmount: 0, criteria: "CGPA >= 9.0 & Zero Backlogs" },
      { name: "EWS Institutional Assistance", code: "EWS-15K", discountPercent: 0, fixedAmount: 15000, criteria: "Verified EWS Quota Certificate" },
    ],
  });

  // 7. Hostel Blocks & Rooms & Transport Routes
  const blockArya = await prisma.hostelBlock.create({
    data: { name: "Aryabhatta Residency (Boys)", genderType: "BOYS", wardenName: "Dr. R. K. Sharma", totalRooms: 6 },
  });
  const blockKalpana = await prisma.hostelBlock.create({
    data: { name: "Kalpana Chawla Hall (Girls)", genderType: "GIRLS", wardenName: "Prof. Sunita Menon", totalRooms: 6 },
  });

  const hostelRooms = [];
  for (let i = 1; i <= 6; i++) {
    hostelRooms.push(
      await prisma.hostelRoom.create({
        data: { blockId: blockArya.id, roomNumber: `A-${100 + i}`, roomType: i <= 3 ? "2-Seater AC" : "2-Seater Non-AC", capacity: 2, occupiedCount: 0, semesterFee: i <= 3 ? 38000 : 28000 },
      })
    );
    hostelRooms.push(
      await prisma.hostelRoom.create({
        data: { blockId: blockKalpana.id, roomNumber: `K-${200 + i}`, roomType: i <= 3 ? "2-Seater AC" : "2-Seater Non-AC", capacity: 2, occupiedCount: 0, semesterFee: i <= 3 ? 38000 : 28000 },
      })
    );
  }

  const routeNorth = await prisma.transportRoute.create({
    data: {
      routeCode: "RT-01",
      routeName: "Indiranagar – Hebbal Express",
      vehicleNo: "KA-01-VU-4421",
      driverName: "Mahesh Gowda",
      driverPhone: "+919900112233",
      stops: "Indiranagar Metro, Ulsoor, Mekhri Circle, Hebbal, Campus Gate",
      semesterFee: 12000,
    },
  });
  const routeSouth = await prisma.transportRoute.create({
    data: {
      routeCode: "RT-02",
      routeName: "Koramangala – HSR Shuttle",
      vehicleNo: "KA-01-VU-8812",
      driverName: "Suresh Babu",
      driverPhone: "+919900112244",
      stops: "Koramangala Water Tank, HSR Sector 2, Silk Board, Electronic City, Campus Gate",
      semesterFee: 13500,
    },
  });

  // 8. Library Catalog
  const books = await Promise.all([
    prisma.libraryBook.create({ data: { isbn: "978-0262046305", title: "Introduction to Algorithms (CLRS 4e)", author: "Cormen, Leiserson, Rivest, Stein", publisher: "MIT Press", category: "Computer Science", shelfCode: "CS-A1", totalCopies: 10, availableCopies: 8 } }),
    prisma.libraryBook.create({ data: { isbn: "978-1449373320", title: "Designing Data-Intensive Applications", author: "Martin Kleppmann", publisher: "O'Reilly Media", category: "Distributed Systems", shelfCode: "CS-B4", totalCopies: 8, availableCopies: 6 } }),
    prisma.libraryBook.create({ data: { isbn: "978-0131103627", title: "The C Programming Language", author: "Kernighan & Ritchie", publisher: "Prentice Hall", category: "Systems", shelfCode: "CS-A3", totalCopies: 6, availableCopies: 6 } }),
    prisma.libraryBook.create({ data: { isbn: "978-0078022159", title: "Database System Concepts (7e)", author: "Silberschatz, Korth, Sudarshan", publisher: "McGraw Hill", category: "Databases", shelfCode: "CS-C2", totalCopies: 9, availableCopies: 8 } }),
    prisma.libraryBook.create({ data: { isbn: "978-0133594140", title: "Operating Systems: Three Easy Pieces", author: "Remzi & Andrea Arpaci-Dusseau", publisher: "Arpaci-Dusseau Books", category: "Operating Systems", shelfCode: "CS-D1", totalCopies: 7, availableCopies: 7 } }),
    prisma.libraryBook.create({ data: { isbn: "978-0128099131", title: "ARM System Developer's Guide", author: "Andrew Sloss", publisher: "Morgan Kaufmann", category: "Embedded Systems", shelfCode: "EC-A2", totalCopies: 5, availableCopies: 5 } }),
    prisma.libraryBook.create({ data: { isbn: "978-1119425816", title: "Investment Valuation (4e)", author: "Aswath Damodaran", publisher: "Wiley", category: "Finance", shelfCode: "MG-F1", totalCopies: 6, availableCopies: 5 } }),
    prisma.libraryBook.create({ data: { isbn: "978-0262035613", title: "Deep Learning", author: "Ian Goodfellow, Yoshua Bengio", publisher: "MIT Press", category: "AI / ML", shelfCode: "CS-E2", totalCopies: 6, availableCopies: 6 } }),
  ]);

  // 9. 30 Students across multiple semesters
  const students = [];
  const quotas: CategoryQuota[] = [CategoryQuota.GENERAL, CategoryQuota.OBC, CategoryQuota.EWS, CategoryQuota.SC, CategoryQuota.GENERAL];

  // 15 lecture dates over past 3 weeks (Mon-Fri)
  const lectureDates: Date[] = [];
  const baseDate = new Date("2026-11-09T00:00:00Z");
  for (let w = 0; w < 3; w++) {
    for (let d = 0; d < 5; d++) {
      const dt = new Date(baseDate);
      dt.setUTCDate(baseDate.getUTCDate() + w * 7 + d);
      lectureDates.push(dt);
    }
  }

  for (let idx = 0; idx < 30; idx++) {
    const num = idx + 1;
    const name = STUDENT_NAMES[idx];
    const email = `student${num}@vanguard.edu.in`;
    const isFemale = idx % 2 === 1;

    // Group 1: idx 0..11 -> B.Tech CSE Sem 3 Sec A (12 students)
    // Group 2: idx 12..19 -> B.Tech CSE Sem 3 Sec B (8 students)
    // Group 3: idx 20..24 -> B.Tech CSE Sem 5 Sec A (5 students)
    // Group 4: idx 25..29 -> MBA Sem 3 Sec A (5 students)
    let programId = progBtechCse.id;
    let batchId = batchCse25.id;
    let sectionId = secCse3A.id;
    let semester = semCse3;
    let currentSemester = 3;
    let branchCode = "CSE";
    let yearPrefix = "2025";
    let offerings = [offCs301A, offCs302A, offCs303A, offEc301A];

    if (idx >= 12 && idx < 20) {
      sectionId = secCse3B.id;
      offerings = [offCs301B, offCs302B];
    } else if (idx >= 20 && idx < 25) {
      batchId = batchCse24.id;
      sectionId = secCse5A.id;
      semester = semCse5;
      currentSemester = 5;
      yearPrefix = "2024";
      offerings = [offCs501A, offCs502A];
    } else if (idx >= 25) {
      programId = progMba.id;
      batchId = batchMba25.id;
      sectionId = secMba3A.id;
      semester = semMba3;
      currentSemester = 3;
      branchCode = "MBA";
      offerings = [offMg301A, offMg302A];
    }

    const enrollmentNo = `UNI-${yearPrefix}-${branchCode}-${String(100 + num).padStart(4, "0")}`;
    const apaarAbcId = `4920${String(10000000 + num * 7919).slice(0, 8)}`;
    const rollNumber = `${branchCode}-${currentSemester}${String(num).padStart(2, "0")}`;

    const sUser = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: Role.STUDENT,
        phone: `+91988010${String(1000 + num)}`,
      },
    });

    // Give student2 (idx=1) and idx=7, idx=14 low attendance/backlogs for realistic alerts
    const isShortageStudent = idx === 1 || idx === 7 || idx === 14;
    const baseCgpa = idx === 0 ? 9.15 : isShortageStudent ? 6.45 : Number((7.2 + ((idx * 37) % 24) / 10).toFixed(2));
    const activeBacklogs = idx === 1 || idx === 14 ? 1 : 0;

    const student = await prisma.student.create({
      data: {
        userId: sUser.id,
        enrollmentNo,
        apaarAbcId,
        rollNumber,
        programId,
        batchId,
        sectionId,
        currentSemester,
        dateOfBirth: new Date(`200${currentSemester === 5 ? 5 : 6}-0${(idx % 9) + 1}-1${idx % 9}`),
        gender: isFemale ? "Female" : "Male",
        bloodGroup: ["O+", "A+", "B+", "AB+"][idx % 4],
        categoryQuota: quotas[idx % quotas.length],
        address: `${12 + idx}, Residency Layout, Bengaluru 5600${20 + idx}`,
        phone: `+91988010${String(1000 + num)}`,
        guardianName: `${name.split(" ")[1]} Senior`,
        guardianRelation: idx % 2 === 0 ? "Father" : "Mother",
        guardianPhone: `+91984590${String(1000 + num)}`,
        guardianEmail: `parent.student${num}@gmail.com`,
        parentAccessCode: `PAR-${1000 + num}`,
        docsVerified: {
          marksheet10th: true,
          marksheet12th: true,
          idProof: true,
          transferCert: idx !== 1,
          photo: true,
        },
        qrSignature: signStudentQr(enrollmentNo, apaarAbcId),
        cgpa: baseCgpa,
        activeBacklogs,
        status: StudentStatus.ACTIVE,
      },
    });
    students.push({ student, user: sUser, offerings, semester, isShortageStudent, branchCode, idx });

    // Enroll student in their section's offerings
    await prisma.courseEnrollment.createMany({
      data: offerings.map((off) => ({
        studentId: student.id,
        courseOfferingId: off.id,
      })),
    });

    // 3 weeks of attendance per offering
    const attendanceRows = [];
    for (const off of offerings) {
      for (let dIdx = 0; dIdx < lectureDates.length; dIdx++) {
        // Shortage student misses ~35% of lectures (65% attendance < 75%)
        const isAbsent = isShortageStudent
          ? dIdx % 3 === 0
          : (idx + dIdx) % 11 === 0;
        const status = isAbsent
          ? AttendanceStatus.ABSENT
          : dIdx === 7 && idx % 5 === 0
          ? AttendanceStatus.LATE
          : AttendanceStatus.PRESENT;
        attendanceRows.push({
          courseOfferingId: off.id,
          studentId: student.id,
          date: lectureDates[dIdx],
          slotTime: "09:00-10:00",
          topicCovered: `Lecture ${dIdx + 1}: Core Module Walkthrough`,
          status,
          markedById: off.facultyId,
        });
      }
    }
    await prisma.lectureAttendance.createMany({ data: attendanceRows });

    // Assignment submissions for Sem 3 Sec A
    if (idx < 12) {
      await prisma.assignmentSubmission.create({
        data: {
          assignmentId: assign1.id,
          studentId: student.id,
          submissionUrl: `https://github.com/vanguard-students/${enrollmentNo.toLowerCase()}-skiplist`,
          notes: "Implemented hazard pointers and ran criterion benchmarks.",
          status: idx < 6 ? SubmissionStatus.GRADED : SubmissionStatus.SUBMITTED,
          marksAwarded: idx < 6 ? 12 + (idx % 4) : null,
          feedback: idx < 6 ? "Clean memory management and solid latency benchmarks." : null,
          gradedAt: idx < 6 ? new Date("2026-11-28") : null,
        },
      });
      if (idx < 5) {
        await prisma.assignmentSubmission.create({
          data: {
            assignmentId: assign2.id,
            studentId: student.id,
            submissionUrl: `https://github.com/vanguard-students/${enrollmentNo.toLowerCase()}-btree`,
            status: SubmissionStatus.GRADED,
            marksAwarded: 13 + (idx % 3),
            feedback: "Well-structured slotted page headers.",
            gradedAt: new Date("2026-11-29"),
          },
        });
      }
    }

    // Exam Marks & SGPA Calculation
    let totalCreds = 0;
    let earnedCreds = 0;
    let weightedPoints = 0;

    for (let oIdx = 0; oIdx < offerings.length; oIdx++) {
      const off = offerings[oIdx];
      const courseCreds = off.id === offCs303A.id ? 2 : off.id === offMg302A.id ? 3 : 4;
      const internal = isShortageStudent ? 16 : 22 + ((idx + oIdx) % 8);
      const midterm = isShortageStudent ? 10 : 14 + ((idx + oIdx) % 6);
      const endSem = isShortageStudent && oIdx === 0 ? 11 : 35 + ((idx * 3 + oIdx) % 14);
      const total = internal + midterm + endSem;
      const g = computeGradeFromTotal(total);

      await prisma.examMark.create({
        data: {
          studentId: student.id,
          courseOfferingId: off.id,
          internalMarks: internal,
          midtermMarks: midterm,
          endSemMarks: endSem,
          totalMarks: total,
          letterGrade: g.letterGrade,
          gradePoint: g.gradePoint,
          isBacklog: g.isBacklog,
          isPublished: true,
          gradedById: off.facultyId,
        },
      });

      totalCreds += courseCreds;
      if (!g.isBacklog) earnedCreds += courseCreds;
      weightedPoints += g.gradePoint * courseCreds;
    }

    const sgpa = totalCreds > 0 ? Number((weightedPoints / totalCreds).toFixed(2)) : 0;

    // Hostel Allotment for first 8 students
    let hostelAmt = 0;
    let transportAmt = 0;
    if (idx < 8) {
      const room = isFemale ? hostelRooms[1 + idx] : hostelRooms[idx];
      if (room) {
        await prisma.hostelAllotment.create({
          data: {
            studentId: student.id,
            roomId: room.id,
            bedNumber: idx % 2 === 0 ? "Bed-A" : "Bed-B",
            messPlan: idx % 3 === 0 ? MessPlan.NON_VEG : MessPlan.VEG_STANDARD,
            messSemesterFee: 18000,
          },
        });
        await prisma.hostelRoom.update({
          where: { id: room.id },
          data: { occupiedCount: { increment: 1 } },
        });
        hostelAmt = room.semesterFee + 18000;
      }
    } else if (idx >= 8 && idx < 16) {
      const route = idx % 2 === 0 ? routeNorth : routeSouth;
      await prisma.transportSubscription.create({
        data: {
          studentId: student.id,
          routeId: route.id,
          boardingStop: idx % 2 === 0 ? "Indiranagar Metro" : "Koramangala Water Tank",
        },
      });
      transportAmt = route.semesterFee;
    }

    // Fee Invoices: Paid, Partial, Overdue
    const tuition = programId === progMba.id ? 115000 : currentSemester === 5 ? 78000 : 75000;
    const examAmt = programId === progMba.id ? 4500 : 3500;
    const labAmt = programId === progMba.id ? 3000 : 5000;
    const scholarshipDiscount = idx === 0 ? Math.round(tuition * 0.25) : 0;
    const libraryFine = idx === 1 ? 350 : 0;
    const isOverdue = idx === 1 || idx % 5 === 4;
    const isPartial = !isOverdue && idx % 3 === 2;
    const lateFee = isOverdue ? 1200 : 0;
    const totalDue = tuition + examAmt + labAmt + hostelAmt + transportAmt + libraryFine + lateFee - scholarshipDiscount;

    const paidAmount = isOverdue ? 0 : isPartial ? Math.round(totalDue * 0.5) : totalDue;
    const invStatus = isOverdue
      ? InvoiceStatus.OVERDUE
      : isPartial
      ? InvoiceStatus.PARTIAL
      : InvoiceStatus.PAID;

    const inv = await prisma.feeInvoice.create({
      data: {
        invoiceNumber: `INV-2026-${String(1000 + num)}`,
        studentId: student.id,
        semesterNumber: currentSemester,
        academicYear: "2026-27",
        tuitionAmount: tuition,
        examAmount: examAmt,
        labAmount: labAmt,
        hostelAmount: hostelAmt,
        transportAmount: transportAmt,
        libraryFineAmount: libraryFine,
        lateFeeAmount: lateFee,
        scholarshipDiscount,
        totalAmount: totalDue,
        paidAmount,
        dueDate: isOverdue ? new Date("2026-11-10") : new Date("2026-12-20"),
        status: invStatus,
        notes: idx === 0 ? "Chancellor's Merit 25% Tuition Scholarship Applied" : undefined,
      },
    });

    if (paidAmount > 0) {
      await prisma.paymentOrder.create({
        data: {
          invoiceId: inv.id,
          studentId: student.id,
          gatewayProvider: idx % 2 === 0 ? PaymentGatewayProvider.RAZORPAY : PaymentGatewayProvider.OFFLINE_NEFT,
          gatewayOrderId: `order_seed_${num}`,
          gatewayPaymentId: `pay_seed_${num}`,
          amountInPaise: paidAmount * 100,
          status: PaymentStatus.CAPTURED,
          method: idx % 2 === 0 ? "UPI" : "NEFT",
          receiptNumber: `RCPT-VU-2026-${String(5000 + num)}`,
          signatureVerified: true,
          paidAt: new Date("2026-11-05"),
        },
      });
    }

    // Hall Ticket (blocked if OVERDUE or <75% attendance!)
    const blockedReasons: string[] = [];
    if (isShortageStudent) blockedReasons.push("Attendance below 75% (66.7%)");
    if (isOverdue) blockedReasons.push("Overdue semester fee invoice");

    await prisma.hallTicket.create({
      data: {
        studentId: student.id,
        semesterId: semester.id,
        ticketNumber: `HT-2026-${branchCode}-${String(100 + num)}`,
        isEligible: blockedReasons.length === 0,
        blockReason: blockedReasons.length > 0 ? blockedReasons.join(" • ") : null,
      },
    });

    // Official Transcript for first 10 students
    if (idx < 10) {
      const tCode = `TR-2026-${branchCode}-${String(100 + num)}-S${currentSemester}`;
      await prisma.transcript.create({
        data: {
          transcriptCode: tCode,
          studentId: student.id,
          semesterId: semester.id,
          sgpa,
          cgpa: baseCgpa,
          totalCredits: totalCreds,
          earnedCredits: earnedCreds,
          verificationHash: signTranscriptHash(tCode, enrollmentNo, sgpa, baseCgpa),
        },
      });
    }
  }

  // 10. Exam Schedules
  await prisma.examSchedule.createMany({
    data: [
      { semesterId: semCse3.id, courseId: cCs301.id, examType: ExamType.END_SEM, examDate: new Date("2026-12-14"), startTime: "09:30", endTime: "12:30", roomNumber: "EXAM-HALL-A", seatRange: "Seat 01 - 45", invigilator: "Prof. Dr. Ananya Iyer" },
      { semesterId: semCse3.id, courseId: cCs302.id, examType: ExamType.END_SEM, examDate: new Date("2026-12-16"), startTime: "09:30", endTime: "12:30", roomNumber: "EXAM-HALL-A", seatRange: "Seat 01 - 45", invigilator: "Dr. Rajesh Kulkarni" },
      { semesterId: semCse3.id, courseId: cEc301.id, examType: ExamType.END_SEM, examDate: new Date("2026-12-18"), startTime: "09:30", endTime: "12:30", roomNumber: "EXAM-HALL-B", seatRange: "Seat 01 - 45", invigilator: "Prof. Meera Nair" },
      { semesterId: semMba3.id, courseId: cMg301.id, examType: ExamType.END_SEM, examDate: new Date("2026-12-15"), startTime: "14:00", endTime: "17:00", roomNumber: "MB-AUDI", seatRange: "Seat 01 - 40", invigilator: "Dr. Siddharth Verma" },
    ],
  });

  // 11. Book Loans (including 1 overdue with fine for student2)
  await prisma.bookLoan.createMany({
    data: [
      { bookId: books[0].id, studentId: students[0].student.id, dueDate: new Date("2026-12-15"), status: LoanStatus.ISSUED },
      { bookId: books[1].id, studentId: students[1].student.id, issuedAt: new Date("2026-10-15"), dueDate: new Date("2026-11-01"), fineAmount: 350, fineSyncedToLedger: true, status: LoanStatus.OVERDUE },
      { bookId: books[3].id, studentId: students[2].student.id, dueDate: new Date("2026-12-18"), status: LoanStatus.ISSUED },
      { bookId: books[6].id, studentId: students[25].student.id, dueDate: new Date("2026-12-20"), status: LoanStatus.ISSUED },
    ],
  });

  // 12. 3 Placement Drives & Applications
  const drive1 = await prisma.placementDrive.create({
    data: {
      companyName: "Atlassian",
      roleTitle: "Software Engineer - Platform",
      packageLpa: 32.5,
      location: "Bengaluru (Hybrid)",
      driveDate: new Date("2026-12-22"),
      deadline: new Date("2026-12-15"),
      minCgpa: 7.5,
      maxBacklogs: 0,
      allowedBranches: ["CSE", "ECE"],
      description: "Full-stack & distributed backend engineering across Jira & Confluence cloud.",
      status: PlacementDriveStatus.OPEN,
    },
  });
  const drive2 = await prisma.placementDrive.create({
    data: {
      companyName: "Razorpay",
      roleTitle: "Backend SDE (Payments Core)",
      packageLpa: 24.0,
      location: "Bengaluru",
      driveDate: new Date("2026-12-26"),
      deadline: new Date("2026-12-18"),
      minCgpa: 7.0,
      maxBacklogs: 0,
      allowedBranches: ["CSE"],
      description: "High-throughput payment orchestration, ledger reconciliation, and UPI routing.",
      status: PlacementDriveStatus.OPEN,
    },
  });
  const drive3 = await prisma.placementDrive.create({
    data: {
      companyName: "Goldman Sachs",
      roleTitle: "Quantitative Risk Analyst",
      packageLpa: 28.0,
      location: "Bengaluru / Hyderabad",
      driveDate: new Date("2026-12-29"),
      deadline: new Date("2026-12-20"),
      minCgpa: 7.5,
      maxBacklogs: 0,
      allowedBranches: ["CSE", "MBA"],
      description: "Derivatives pricing, credit risk modeling, and algorithmic treasury analytics.",
      status: PlacementDriveStatus.OPEN,
    },
  });

  await prisma.placementApplication.createMany({
    data: [
      { driveId: drive1.id, studentId: students[0].student.id, status: PlacementAppStatus.SHORTLISTED, resumeUrl: "https://vanguard.edu.in/resumes/aarav-sharma.pdf" },
      { driveId: drive2.id, studentId: students[0].student.id, status: PlacementAppStatus.INTERVIEW, resumeUrl: "https://vanguard.edu.in/resumes/aarav-sharma.pdf" },
      { driveId: drive1.id, studentId: students[2].student.id, status: PlacementAppStatus.APPLIED },
      { driveId: drive2.id, studentId: students[20].student.id, status: PlacementAppStatus.OFFERED, remarks: "Offered ₹24 LPA FTE" },
      { driveId: drive3.id, studentId: students[25].student.id, status: PlacementAppStatus.SHORTLISTED },
    ],
  });

  // 13. Certificate Requests & Medical Condonation
  await prisma.certificateRequest.createMany({
    data: [
      {
        requestNumber: "CERT-2026-001",
        studentId: students[0].student.id,
        certificateType: CertificateType.BONAFIDE,
        purpose: "Passport Renewal & Bank Education Loan Verification",
        status: CertificateStatus.ISSUED,
        accountsCleared: true,
        libraryCleared: true,
        hostelCleared: true,
        issuedCode: "BON-VU-2026-001",
        issuedAt: new Date("2026-11-25"),
        reviewedById: superAdmin.id,
      },
      {
        requestNumber: "CERT-2026-002",
        studentId: students[1].student.id,
        certificateType: CertificateType.BONAFIDE,
        purpose: "Internship Visa Letter",
        status: CertificateStatus.CLEARANCE_PENDING,
        accountsCleared: false,
        libraryCleared: false,
        hostelCleared: true,
        remarks: "Pending overdue semester invoice & ₹350 library fine.",
      },
    ],
  });

  await prisma.medicalCondonation.create({
    data: {
      studentId: students[1].student.id,
      courseOfferingId: offCs301A.id,
      fromDate: new Date("2026-11-16"),
      toDate: new Date("2026-11-18"),
      lecturesMissed: 3,
      reason: "Viral fever with hospitalization discharge summary attached.",
      documentRef: "MED-CERT-2026-882.pdf",
    },
  });

  // 14. Announcements, Helpdesk, Sample Notification Logs & Audit Logs
  await prisma.announcement.createMany({
    data: [
      {
        title: "End-Semester Examination Datesheet & Hall Ticket Window Open",
        content: "Students with >=75% lecture attendance and cleared semester dues can now download their digitally signed Admit Cards from the Examinations portal.",
        audience: "ALL",
        priority: "URGENT",
        isPinned: true,
        authorId: superAdmin.id,
      },
      {
        title: "Atlassian & Razorpay Campus Recruitment Drives Open",
        content: "Eligible CSE, ECE & MBA students (CGPA >= 7.0, 0 active backlogs) may apply in one click via the Placement Cell module before Dec 15.",
        audience: "STUDENTS",
        priority: "IMPORTANT",
        isPinned: true,
        authorId: placementOfficer.id,
      },
    ],
  });

  await prisma.helpdeskTicket.create({
    data: {
      ticketNumber: "TKT-2026-104",
      studentId: students[0].student.id,
      category: "HOSTEL",
      subject: "Wi-Fi Access Point upgrade in Aryabhatta Block A-101",
      description: "Signal strength drops near study desk during evening labs.",
      status: TicketStatus.IN_PROGRESS,
      resolution: "Network engineering team scheduled AP replacement for Dec 2.",
    },
  });

  await prisma.notificationLog.createMany({
    data: [
      {
        channel: NotificationChannel.WHATSAPP,
        eventType: "ABSENCE_ALERT",
        recipientName: "Diya Patel (Guardian: Patel Senior)",
        recipientPhone: "+919845901002",
        body: "[Vanguard University] Attendance Alert: Diya Patel (UNI-2025-CSE-0102) was marked ABSENT in CS301 (Data Structures & Algorithms) on 09:00-10:00.",
        payloadJson: { template: "absence_alert_v1", enrollmentNo: "UNI-2025-CSE-0102", courseCode: "CS301" },
        status: NotificationStatus.SANDBOX,
        providerMessageId: "wamid.sandbox.1001",
      },
      {
        channel: NotificationChannel.EMAIL,
        eventType: "SHORTAGE_WARNING",
        recipientName: "Diya Patel",
        recipientEmail: "student2@vanguard.edu.in",
        subject: "URGENT: Attendance Shortage Warning (<75%) — Detention Risk",
        body: "Dear Diya Patel, your cumulative attendance in CS301 is 66.7%, which is below the mandatory 75% threshold for End-Sem Hall Ticket eligibility.",
        payloadJson: { attendancePct: 66.7, threshold: 75, enrollmentNo: "UNI-2025-CSE-0102" },
        status: NotificationStatus.SANDBOX,
        providerMessageId: "email.sandbox.1002",
      },
      {
        channel: NotificationChannel.EMAIL,
        eventType: "PAYMENT_RECEIPT",
        recipientName: "Aarav Sharma",
        recipientEmail: "student1@vanguard.edu.in",
        subject: "Fee Payment Confirmed — Receipt RCPT-VU-2026-5001",
        body: "Payment of INR 1,22,625 captured via Razorpay UPI. Your official PDF receipt is attached.",
        payloadJson: { receiptNumber: "RCPT-VU-2026-5001", amountInr: 122625, method: "UPI" },
        attachmentName: "RCPT-VU-2026-5001.pdf",
        status: NotificationStatus.SANDBOX,
        providerMessageId: "email.sandbox.1003",
      },
      {
        channel: NotificationChannel.WHATSAPP,
        eventType: "PLACEMENT_DRIVE",
        recipientName: "Aarav Sharma",
        recipientPhone: "+919880101001",
        body: "[T&P Cell] New Campus Drive: Atlassian (SDE - Platform, 32.5 LPA). You meet the CGPA >= 7.5 eligibility criteria. Apply before Dec 15.",
        payloadJson: { company: "Atlassian", packageLpa: 32.5 },
        status: NotificationStatus.SANDBOX,
        providerMessageId: "wamid.sandbox.1004",
      },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      {
        actorId: superAdmin.id,
        actorEmail: superAdmin.email,
        actorRole: Role.SUPER_ADMIN,
        action: "CERTIFICATE_ISSUED",
        entityType: "CertificateRequest",
        entityId: "CERT-2026-001",
        detailsJson: { enrollmentNo: "UNI-2025-CSE-0101", type: "BONAFIDE", issuedCode: "BON-VU-2026-001" },
        ipAddress: "127.0.0.1",
      },
      {
        actorId: financeOfficer.id,
        actorEmail: financeOfficer.email,
        actorRole: Role.FINANCE_OFFICER,
        action: "SCHOLARSHIP_APPLIED",
        entityType: "FeeInvoice",
        entityId: "INV-2026-1001",
        detailsJson: { enrollmentNo: "UNI-2025-CSE-0101", scholarship: "MERIT-25", discountInr: 18750 },
        ipAddress: "127.0.0.1",
      },
      {
        actorId: placementOfficer.id,
        actorEmail: placementOfficer.email,
        actorRole: Role.PLACEMENT_OFFICER,
        action: "PLACEMENT_DRIVE_PUBLISHED",
        entityType: "PlacementDrive",
        entityId: drive1.id,
        detailsJson: { company: "Atlassian", minCgpa: 7.5, packageLpa: 32.5 },
        ipAddress: "127.0.0.1",
      },
    ],
  });

  console.log("Base seed completed. Seeding extended SMS roles & enterprise modules...");
  await seedExtendedEnterpriseModules(passwordHash);
}

async function seedExtendedEnterpriseModules(passwordHash: string) {
  // 1. Seed all additional institutional roles idempotently
  const staffRoles: { name: string; email: string; role: Role; phone: string }[] = [
    { name: "Dr. Kavita Rao", email: "college.admin@vanguard.edu.in", role: Role.COLLEGE_ADMIN, phone: "+919845000011" },
    { name: "Prof. Dr. S. Venkatesh", email: "principal@vanguard.edu.in", role: Role.PRINCIPAL, phone: "+919845000012" },
    { name: "Ramesh Iyer (Chief Librarian)", email: "librarian@vanguard.edu.in", role: Role.LIBRARIAN, phone: "+919845000013" },
    { name: "Dr. Meenakshi Sundaram", email: "exam.controller@vanguard.edu.in", role: Role.EXAM_CONTROLLER, phone: "+919845000014" },
    { name: "Dr. R. K. Sharma (Warden)", email: "hostel.warden@vanguard.edu.in", role: Role.HOSTEL_WARDEN, phone: "+919845000015" },
    { name: "Nagaraj Gowda (Fleet Mgr)", email: "transport@vanguard.edu.in", role: Role.TRANSPORT_MANAGER, phone: "+919845000016" },
  ];

  for (const sr of staffRoles) {
    await prisma.user.upsert({
      where: { email: sr.email },
      update: { role: sr.role, emailVerified: new Date() },
      create: {
        name: sr.name,
        email: sr.email,
        passwordHash,
        role: sr.role,
        phone: sr.phone,
        emailVerified: new Date(),
      },
    });
  }

  // Upgrade HOD CSE account to DEPARTMENT_HEAD role
  await prisma.user.updateMany({
    where: { email: "hod.cse@vanguard.edu.in" },
    data: { role: Role.DEPARTMENT_HEAD, emailVerified: new Date() },
  });

  // Create dedicated Parent account & link to Aarav Sharma & Diya Patel
  const parentUser = await prisma.user.upsert({
    where: { email: "parent1@vanguard.edu.in" },
    update: { role: Role.PARENT, emailVerified: new Date() },
    create: {
      name: "Rajesh Sharma (Parent)",
      email: "parent1@vanguard.edu.in",
      passwordHash,
      role: Role.PARENT,
      phone: "+919845901001",
      emailVerified: new Date(),
    },
  });

  const parentProfile = await prisma.parentProfile.upsert({
    where: { userId: parentUser.id },
    update: {},
    create: {
      userId: parentUser.id,
      phone: "+919845901001",
      occupation: "Engineering Architect",
      address: "12 Residency Layout, Bengaluru",
    },
  });

  const student1 = await prisma.student.findUnique({ where: { enrollmentNo: "UNI-2025-CSE-0101" } });
  const student2 = await prisma.student.findUnique({ where: { enrollmentNo: "UNI-2025-CSE-0102" } });
  if (student1 && !student1.parentId) {
    await prisma.student.update({ where: { id: student1.id }, data: { parentId: parentProfile.id } });
  }
  if (student2 && !student2.parentId) {
    await prisma.student.update({ where: { id: student2.id }, data: { parentId: parentProfile.id } });
  }

  // 2. Institution Settings
  await prisma.institutionSetting.upsert({
    where: { key: "DEFAULT" },
    update: {},
    create: {
      key: "DEFAULT",
      institutionName: "Vanguard Institute of Technology & Management",
      shortName: "Vanguard University",
      address: "Sector 14, Knowledge Corridor, Bengaluru 560103",
      contactEmail: "registrar@vanguard.edu.in",
      contactPhone: "+91-80-4100-2026",
      academicYearLabel: "2026-2027",
      minAttendancePct: 75,
      notificationsEnabled: true,
      gradingRulesJson: [
        { grade: "O", minMarks: 90, point: 10 },
        { grade: "A+", minMarks: 80, point: 9 },
        { grade: "A", minMarks: 70, point: 8 },
        { grade: "B+", minMarks: 60, point: 7 },
        { grade: "B", minMarks: 50, point: 6 },
        { grade: "C", minMarks: 40, point: 5 },
        { grade: "F", minMarks: 0, point: 0 },
      ],
    },
  });

  // 3. Online Admission Applications
  const admCount = await prisma.admissionApplication.count();
  const progCse = await prisma.program.findUnique({ where: { code: "BTECH-CSE" } });
  if (admCount === 0 && progCse) {
    await prisma.admissionApplication.createMany({
      data: [
        {
          applicationNo: "APP-2026-001",
          applicantName: "Tanmay Hegde",
          email: "tanmay.hegde@example.com",
          phone: "+919900221100",
          dateOfBirth: new Date("2007-04-12"),
          gender: "Male",
          categoryQuota: CategoryQuota.GENERAL,
          programId: progCse.id,
          previousSchool: "National Public School, Indiranagar",
          previousScorePct: 95.4,
          meritRank: 12,
          guardianName: "Suresh Hegde",
          guardianPhone: "+919900221101",
          guardianEmail: "suresh.hegde@example.com",
          admissionFeePaid: true,
          status: "MERIT_LISTED",
          remarks: "Verified 12th PCM score 95.4%.",
        },
        {
          applicationNo: "APP-2026-002",
          applicantName: "Niharika Nair",
          email: "niharika.n@example.com",
          phone: "+919900221102",
          dateOfBirth: new Date("2007-08-22"),
          gender: "Female",
          categoryQuota: CategoryQuota.EWS,
          programId: progCse.id,
          previousSchool: "Kendriya Vidyalaya Hebbal",
          previousScorePct: 91.8,
          meritRank: 28,
          guardianName: "Raghavan Nair",
          guardianPhone: "+919900221103",
          guardianEmail: "raghavan.n@example.com",
          admissionFeePaid: false,
          status: "UNDER_REVIEW",
          remarks: "EWS certificate pending final verification.",
        },
      ],
    });
  }

  // 4. Academic Calendar & Lesson Plans
  const eventCount = await prisma.academicEvent.count();
  if (eventCount === 0) {
    await prisma.academicEvent.createMany({
      data: [
        { title: "End-Semester Theory Examinations", eventType: "EXAM", startDate: new Date("2026-12-14"), endDate: new Date("2026-12-23"), description: "Hall tickets mandatory for all candidates." },
        { title: "Winter Recess & Faculty Research Week", eventType: "SEMESTER_BREAK", startDate: new Date("2026-12-24"), endDate: new Date("2027-01-03"), description: "Campus administrative offices remain open." },
        { title: "Annual Tech Symposium & Hackathon", eventType: "WORKSHOP", startDate: new Date("2027-01-18"), endDate: new Date("2027-01-20"), description: "Inter-departmental AI & Cloud showcase." },
      ],
    });
  }

  const cs301Off = await prisma.courseOffering.findFirst({ where: { course: { code: "CS301" } } });
  if (cs301Off && (await prisma.lessonPlan.count()) === 0) {
    await prisma.lessonPlan.createMany({
      data: [
        { courseOfferingId: cs301Off.id, unitNumber: 1, topicTitle: "Asymptotic Notation & Recurrence Relations", plannedDate: new Date("2026-08-10"), completedDate: new Date("2026-08-12"), status: "COMPLETED" },
        { courseOfferingId: cs301Off.id, unitNumber: 2, topicTitle: "Balanced Search Trees (AVL & Red-Black)", plannedDate: new Date("2026-09-05"), completedDate: new Date("2026-09-07"), status: "COMPLETED" },
        { courseOfferingId: cs301Off.id, unitNumber: 3, topicTitle: "Shortest Paths, Flows & NP-Completeness", plannedDate: new Date("2026-11-25"), status: "IN_PROGRESS" },
      ],
    });
  }

  // 5. Online Quiz in LMS
  if (cs301Off && (await prisma.quiz.count()) === 0) {
    await prisma.quiz.create({
      data: {
        courseOfferingId: cs301Off.id,
        title: "CS301 Unit 3 Checkpoint: Graph & Tree Complexity",
        description: "Timed 10-minute MCQ evaluation covering AVL rotations and Dijkstra complexity.",
        durationMinutes: 10,
        totalMarks: 3,
        isPublished: true,
        questions: {
          create: [
            {
              questionText: "What is the worst-case search time complexity of a Red-Black Tree with n nodes?",
              options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
              correctIndex: 1,
              marks: 1,
            },
            {
              questionText: "Which algorithm finds Minimum Spanning Tree by greedily adding minimum-weight safe edges using Union-Find?",
              options: ["Dijkstra", "Kruskal", "Bellman-Ford", "Floyd-Warshall"],
              correctIndex: 1,
              marks: 1,
            },
            {
              questionText: "What is the time complexity of Dijkstra with a binary heap on V vertices and E edges?",
              options: ["O(V^2)", "O((V + E) log V)", "O(V * E)", "O(E log E^2)"],
              correctIndex: 1,
              marks: 1,
            },
          ],
        },
      },
    });
  }

  // 6. Faculty Payroll & Attendance
  const faculties = await prisma.facultyProfile.findMany();
  if ((await prisma.salaryRecord.count()) === 0) {
    for (let i = 0; i < faculties.length; i++) {
      const f = faculties[i];
      const basic = f.isHod ? 115000 : 88000;
      const allowances = f.isHod ? 32000 : 24000;
      const deductions = 12500;
      await prisma.salaryRecord.create({
        data: {
          facultyId: f.id,
          monthLabel: "November 2026",
          basicPay: basic,
          allowances,
          deductions,
          netSalary: basic + allowances - deductions,
          status: "PAID",
          paidAt: new Date("2026-11-30"),
        },
      });
    }
  }

  // 7. Hostel Visitors, Vehicle Maintenance & Parent Message
  const blockArya = await prisma.hostelBlock.findFirst();
  if (blockArya && student1 && (await prisma.hostelVisitor.count()) === 0) {
    await prisma.hostelVisitor.create({
      data: {
        blockId: blockArya.id,
        studentId: student1.id,
        visitorName: "Rajesh Sharma",
        relation: "Father",
        phone: "+919845901001",
        purpose: "Weekend parent visit",
      },
    });
  }

  const route1 = await prisma.transportRoute.findFirst();
  if (route1 && (await prisma.vehicleMaintenance.count()) === 0) {
    await prisma.vehicleMaintenance.create({
      data: {
        routeId: route1.id,
        serviceType: "Quarterly Brake & Engine Inspection",
        serviceDate: new Date("2026-11-20"),
        costInr: 14500,
        odometerKm: 48200,
        notes: "Cleared fitness certificate & GPS tracker check.",
      },
    });
  }

  if (student1 && faculties[0] && (await prisma.parentMessage.count()) === 0) {
    await prisma.parentMessage.create({
      data: {
        parentId: parentProfile.id,
        facultyId: faculties[0].id,
        studentId: student1.id,
        subject: "End-Semester Project Review Feedback",
        message: "Respected Prof. Ananya, kindly share Aarav's lab readiness ahead of the Dec 14 exams.",
        replyText: "Aarav is performing excellently in CS301 and has 93% attendance.",
        repliedAt: new Date("2026-11-28"),
      },
    });
  }

  console.log("Extended SMS roles & enterprise modules seeded successfully.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
