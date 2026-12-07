"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CourseType, LeaveStatus, Role, SlotType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  TEACHING_ROLES,
  UNIVERSITY_ADMIN_ROLES,
} from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { timesOverlap } from "@/lib/utils";
import { validateStrongPassword } from "@/lib/security";

export async function createFacultySchoolAction(input: { name: string; code: string; deanName: string }) {
  const tenant = await assertTenantAction(UNIVERSITY_ADMIN_ROLES);
  const school = await prisma.facultySchool.create({
    data: {
      universityId: tenant.universityId,
      name: input.name.trim(),
      code: input.code.toUpperCase().trim(),
      deanName: input.deanName.trim(),
    },
  });
  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "FACULTY_SCHOOL_CREATED",
    entityType: "FacultySchool",
    entityId: school.id,
    details: input,
  });
  revalidatePath("/academics");
  return school;
}

const deptSchema = z.object({
  facultySchoolId: z.string().min(1),
  name: z.string().min(2),
  code: z.string().min(2).max(12),
  hodName: z.string().optional(),
  description: z.string().optional(),
});

export async function createDepartmentAction(input: z.infer<typeof deptSchema>) {
  const tenant = await assertTenantAction(UNIVERSITY_ADMIN_ROLES);
  const parsed = deptSchema.parse(input);
  const school = await prisma.facultySchool.findUnique({ where: { id: parsed.facultySchoolId } });
  if (!school) throw new Error("Faculty/School not found.");
  await assertTenantOwnership(school.universityId, tenant.universityId, tenant.user, "Department.School");

  const dept = await prisma.department.create({
    data: {
      universityId: tenant.universityId,
      ...parsed,
      code: parsed.code.toUpperCase().trim(),
    },
  });
  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "DEPARTMENT_CREATED",
    entityType: "Department",
    entityId: dept.id,
    details: { code: dept.code, name: dept.name },
  });
  revalidatePath("/academics");
  return dept;
}

export async function createProgramAction(input: {
  departmentId: string;
  name: string;
  code: string;
  degreeLevel: string;
  durationSemesters: number;
  totalCreditsRequired: number;
}) {
  const tenant = await assertTenantAction(UNIVERSITY_ADMIN_ROLES);
  const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
  if (!dept) throw new Error("Department not found.");
  await assertTenantOwnership(dept.universityId, tenant.universityId, tenant.user, "Program.Department");

  const prog = await prisma.program.create({
    data: {
      universityId: tenant.universityId,
      departmentId: input.departmentId,
      name: input.name.trim(),
      code: input.code.toUpperCase().trim(),
      degreeLevel: input.degreeLevel,
      durationSemesters: input.durationSemesters,
      totalCreditsRequired: input.totalCreditsRequired,
    },
  });
  revalidatePath("/academics");
  return prog;
}

export async function createBatchAndSemesterAction(input: {
  programId: string;
  batchName: string;
  startYear: number;
  endYear: number;
  semesterNumber: number;
  semesterLabel: string;
  startDate: string;
  endDate: string;
  sectionName: string;
  roomNumber: string;
}) {
  const tenant = await assertTenantAction(UNIVERSITY_ADMIN_ROLES);
  const program = await prisma.program.findUnique({ where: { id: input.programId } });
  if (!program) throw new Error("Program not found.");
  await assertTenantOwnership(program.universityId, tenant.universityId, tenant.user, "Batch.Program");

  const result = await prisma.$transaction(async (tx) => {
    const batch = await tx.academicBatch.upsert({
      where: { programId_name: { programId: program.id, name: input.batchName.trim() } },
      update: { currentSemesterNo: input.semesterNumber },
      create: {
        universityId: tenant.universityId,
        programId: program.id,
        name: input.batchName.trim(),
        startYear: input.startYear,
        endYear: input.endYear,
        currentSemesterNo: input.semesterNumber,
      },
    });

    const semester = await tx.semester.upsert({
      where: { batchId_semesterNumber: { batchId: batch.id, semesterNumber: input.semesterNumber } },
      update: { label: input.semesterLabel.trim(), isCurrent: true },
      create: {
        universityId: tenant.universityId,
        batchId: batch.id,
        semesterNumber: input.semesterNumber,
        label: input.semesterLabel.trim(),
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        isCurrent: true,
      },
    });

    const section = await tx.section.upsert({
      where: { semesterId_name: { semesterId: semester.id, name: input.sectionName.toUpperCase().trim() } },
      update: { roomNumber: input.roomNumber.trim() },
      create: {
        universityId: tenant.universityId,
        semesterId: semester.id,
        name: input.sectionName.toUpperCase().trim(),
        roomNumber: input.roomNumber.trim(),
      },
    });

    return { batch, semester, section };
  });

  revalidatePath("/academics");
  revalidatePath("/students/new");
  return result;
}

export async function createFacultyMemberAction(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
  departmentId: string;
  employeeId: string;
  designation: string;
  isHod: boolean;
  qualification: string;
  specialization: string;
}) {
  const tenant = await assertTenantAction([...UNIVERSITY_ADMIN_ROLES, Role.HR_MANAGER]);
  const pwdErr = validateStrongPassword(input.password);
  if (pwdErr) throw new Error(pwdErr);

  const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
  if (!dept) throw new Error("Department not found.");
  await assertTenantOwnership(dept.universityId, tenant.universityId, tenant.user, "Faculty.Department");

  const email = input.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new Error("Email already exists.");

  const passwordHash = await bcrypt.hash(input.password, 12);

  const faculty = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        universityId: tenant.universityId,
        name: input.name.trim(),
        email,
        phone: input.phone.trim(),
        passwordHash,
        role: input.isHod ? Role.DEPARTMENT_HEAD : Role.FACULTY,
        isActive: true,
        emailVerified: new Date(),
        consentGivenAt: new Date(),
        privacyPolicyVersion: "2026.1",
      },
    });

    return tx.facultyProfile.create({
      data: {
        universityId: tenant.universityId,
        userId: user.id,
        employeeId: input.employeeId.toUpperCase().trim(),
        departmentId: dept.id,
        designation: input.designation.trim(),
        isHod: input.isHod,
        qualification: input.qualification.trim(),
        specialization: input.specialization.trim(),
      },
    });
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "FACULTY_CREATED",
    entityType: "FacultyProfile",
    entityId: faculty.id,
    details: { employeeId: faculty.employeeId, email },
  });

  revalidatePath("/academics");
  revalidatePath("/users");
  return faculty;
}

const courseSchema = z.object({
  departmentId: z.string().min(1),
  programId: z.string().min(1),
  semesterNumber: z.number().int().min(1).max(10),
  code: z.string().min(2).max(16),
  title: z.string().min(2),
  courseType: z.nativeEnum(CourseType),
  lectureHours: z.number().int().min(0).max(6),
  tutorialHours: z.number().int().min(0).max(4),
  practicalHours: z.number().int().min(0).max(6),
  credits: z.number().int().min(1).max(8),
  syllabusSummary: z.string().optional(),
});

export async function createCourseAction(input: z.infer<typeof courseSchema>) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const parsed = courseSchema.parse(input);
  const [dept, prog] = await Promise.all([
    prisma.department.findUnique({ where: { id: parsed.departmentId } }),
    prisma.program.findUnique({ where: { id: parsed.programId } }),
  ]);
  if (!dept || !prog) throw new Error("Department or program not found.");
  await assertTenantOwnership(dept.universityId, tenant.universityId, tenant.user, "Course.Department");
  await assertTenantOwnership(prog.universityId, tenant.universityId, tenant.user, "Course.Program");

  const course = await prisma.course.create({
    data: {
      universityId: tenant.universityId,
      ...parsed,
      code: parsed.code.toUpperCase().trim(),
    },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "COURSE_CREATED",
    entityType: "Course",
    entityId: course.id,
    details: { code: course.code, credits: course.credits },
  });

  revalidatePath("/academics");
  return course;
}

export async function createCourseOfferingAction(input: {
  courseId: string;
  sectionId: string;
  semesterId: string;
  facultyId: string;
}) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const [course, section, faculty] = await Promise.all([
    prisma.course.findUnique({ where: { id: input.courseId } }),
    prisma.section.findUnique({ where: { id: input.sectionId } }),
    prisma.facultyProfile.findUnique({ where: { id: input.facultyId } }),
  ]);
  if (!course || !section || !faculty) throw new Error("Course, section, or faculty not found.");
  await assertTenantOwnership(course.universityId, tenant.universityId, tenant.user, "Offering.Course");
  await assertTenantOwnership(section.universityId, tenant.universityId, tenant.user, "Offering.Section");
  await assertTenantOwnership(faculty.universityId, tenant.universityId, tenant.user, "Offering.Faculty");

  const offering = await prisma.courseOffering.create({
    data: {
      universityId: tenant.universityId,
      courseId: course.id,
      sectionId: section.id,
      semesterId: input.semesterId,
      facultyId: faculty.id,
    },
  });

  // Enroll existing active students in that section automatically
  const sectionStudents = await prisma.student.findMany({
    where: { universityId: tenant.universityId, sectionId: section.id, status: "ACTIVE" },
    select: { id: true },
  });
  if (sectionStudents.length > 0) {
    await prisma.courseEnrollment.createMany({
      data: sectionStudents.map((s) => ({ studentId: s.id, courseOfferingId: offering.id })),
      skipDuplicates: true,
    });
  }

  revalidatePath("/academics");
  return offering;
}

const slotSchema = z.object({
  courseOfferingId: z.string().min(1),
  dayOfWeek: z.number().int().min(1).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  roomNumber: z.string().min(2),
  slotType: z.nativeEnum(SlotType),
});

export async function createTimetableSlotAction(input: z.infer<typeof slotSchema>) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const parsed = slotSchema.parse(input);

  if (parsed.startTime >= parsed.endTime) {
    throw new Error("End time must be after start time.");
  }

  const offering = await prisma.courseOffering.findUnique({
    where: { id: parsed.courseOfferingId },
    include: {
      course: true,
      faculty: { include: { user: { select: { name: true } } } },
      section: true,
    },
  });
  if (!offering) throw new Error("Course offering not found.");
  await assertTenantOwnership(offering.universityId, tenant.universityId, tenant.user, "Timetable.Offering");

  const sameDaySlots = await prisma.timetableSlot.findMany({
    where: {
      universityId: tenant.universityId,
      dayOfWeek: parsed.dayOfWeek,
      OR: [
        { sectionId: offering.sectionId },
        { facultyId: offering.facultyId },
        { roomNumber: parsed.roomNumber.trim() },
      ],
    },
    include: {
      courseOffering: { include: { course: true } },
      faculty: { include: { user: { select: { name: true } } } },
      section: true,
    },
  });

  for (const s of sameDaySlots) {
    if (timesOverlap(parsed.startTime, parsed.endTime, s.startTime, s.endTime)) {
      if (s.sectionId === offering.sectionId) {
        throw new Error(
          `Section Clash: Section ${s.section.name} already has ${s.courseOffering.course.code} (${s.startTime}-${s.endTime}).`
        );
      }
      if (s.facultyId === offering.facultyId) {
        throw new Error(
          `Faculty Clash: ${s.faculty.user.name} already has ${s.courseOffering.course.code} (${s.startTime}-${s.endTime}).`
        );
      }
      if (s.roomNumber === parsed.roomNumber.trim()) {
        throw new Error(
          `Room Clash: ${s.roomNumber} is already booked (${s.startTime}-${s.endTime}).`
        );
      }
    }
  }

  const slot = await prisma.timetableSlot.create({
    data: {
      universityId: tenant.universityId,
      courseOfferingId: offering.id,
      sectionId: offering.sectionId,
      facultyId: offering.facultyId,
      dayOfWeek: parsed.dayOfWeek,
      startTime: parsed.startTime,
      endTime: parsed.endTime,
      roomNumber: parsed.roomNumber.trim(),
      slotType: parsed.slotType,
    },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "TIMETABLE_SLOT_CREATED",
    entityType: "TimetableSlot",
    entityId: slot.id,
    details: { course: offering.course.code, dayOfWeek: parsed.dayOfWeek, time: `${parsed.startTime}-${parsed.endTime}` },
  });

  revalidatePath("/timetable");
  return slot;
}

export async function deleteTimetableSlotAction(slotId: string) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const slot = await prisma.timetableSlot.findUnique({ where: { id: slotId } });
  if (!slot) throw new Error("Slot not found.");
  await assertTenantOwnership(slot.universityId, tenant.universityId, tenant.user, "Timetable.Delete");
  await prisma.timetableSlot.delete({ where: { id: slotId } });
  revalidatePath("/timetable");
}

export async function submitFacultyLeaveAction(input: {
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
}) {
  const tenant = await assertTenantAction([Role.FACULTY, Role.DEPARTMENT_HEAD]);
  if (!tenant.user.facultyId) throw new Error("Faculty profile missing.");

  const leave = await prisma.facultyLeaveRequest.create({
    data: {
      facultyId: tenant.user.facultyId,
      leaveType: input.leaveType,
      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),
      reason: input.reason,
    },
  });
  revalidatePath("/academics");
  return leave;
}

export async function reviewFacultyLeaveAction(leaveId: string, status: LeaveStatus) {
  const tenant = await assertTenantAction([...UNIVERSITY_ADMIN_ROLES, Role.HR_MANAGER]);
  const leave = await prisma.facultyLeaveRequest.findUnique({
    where: { id: leaveId },
    include: { faculty: true },
  });
  if (!leave) throw new Error("Leave request not found.");
  await assertTenantOwnership(leave.faculty.universityId, tenant.universityId, tenant.user, "FacultyLeave");

  await prisma.facultyLeaveRequest.update({
    where: { id: leaveId },
    data: { status, reviewedBy: tenant.user.name },
  });
  revalidatePath("/academics");
}

export async function createAcademicEventAction(input: {
  title: string;
  eventType: string;
  startDate: string;
  endDate: string;
  location?: string;
  description?: string;
}) {
  const tenant = await assertTenantAction([...TEACHING_ROLES, Role.RECEPTIONIST]);
  const ev = await prisma.academicEvent.create({
    data: {
      universityId: tenant.universityId,
      title: input.title,
      eventType: input.eventType,
      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),
      location: input.location,
      description: input.description,
    },
  });
  revalidatePath("/academics");
  revalidatePath("/timetable");
  revalidatePath("/notices");
  return ev;
}

export async function createLessonPlanAction(input: {
  courseOfferingId: string;
  unitNumber: number;
  topicTitle: string;
  plannedDate: string;
}) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const off = await prisma.courseOffering.findUnique({ where: { id: input.courseOfferingId } });
  if (!off) throw new Error("Course offering not found.");
  await assertTenantOwnership(off.universityId, tenant.universityId, tenant.user, "LessonPlan");

  const lp = await prisma.lessonPlan.create({
    data: {
      courseOfferingId: input.courseOfferingId,
      unitNumber: input.unitNumber,
      topicTitle: input.topicTitle,
      plannedDate: new Date(input.plannedDate),
    },
  });
  revalidatePath("/academics");
  return lp;
}

export async function toggleLessonPlanStatusAction(id: string, status: string) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const lp = await prisma.lessonPlan.findUnique({ where: { id }, include: { courseOffering: true } });
  if (!lp) throw new Error("Lesson plan not found.");
  await assertTenantOwnership(lp.courseOffering.universityId, tenant.universityId, tenant.user, "LessonPlan.Update");

  await prisma.lessonPlan.update({
    where: { id },
    data: {
      status,
      completedDate: status === "COMPLETED" ? new Date() : null,
    },
  });
  revalidatePath("/academics");
}
