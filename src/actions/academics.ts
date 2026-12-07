"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CourseType, LeaveStatus, Role, SlotType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction, EXECUTIVE_ADMIN_ROLES, TEACHING_ROLES } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { timesOverlap } from "@/lib/utils";

const courseSchema = z.object({
  departmentId: z.string().min(1),
  programId: z.string().min(1),
  semesterNumber: z.number().int().min(1).max(8),
  code: z.string().min(3).max(12),
  title: z.string().min(3),
  courseType: z.nativeEnum(CourseType),
  lectureHours: z.number().int().min(0).max(6),
  tutorialHours: z.number().int().min(0).max(4),
  practicalHours: z.number().int().min(0).max(6),
  credits: z.number().int().min(1).max(6),
  syllabusSummary: z.string().optional(),
});

export async function createCourseAction(input: z.infer<typeof courseSchema>) {
  const actor = await assertRoleAction(TEACHING_ROLES);
  const parsed = courseSchema.parse(input);

  const course = await prisma.course.create({
    data: {
      ...parsed,
      code: parsed.code.toUpperCase().trim(),
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "COURSE_CREATED",
    entityType: "Course",
    entityId: course.id,
    details: { code: course.code, credits: course.credits },
  });

  revalidatePath("/academics");
  return course;
}

const deptSchema = z.object({
  facultySchoolId: z.string().min(1),
  name: z.string().min(3),
  code: z.string().min(2).max(10),
  hodName: z.string().optional(),
  description: z.string().optional(),
});

export async function createDepartmentAction(input: z.infer<typeof deptSchema>) {
  const actor = await assertRoleAction([Role.SUPER_ADMIN]);
  const parsed = deptSchema.parse(input);
  const dept = await prisma.department.create({
    data: { ...parsed, code: parsed.code.toUpperCase().trim() },
  });
  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "DEPARTMENT_CREATED",
    entityType: "Department",
    entityId: dept.id,
    details: { code: dept.code, name: dept.name },
  });
  revalidatePath("/academics");
  return dept;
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
  const actor = await assertRoleAction(TEACHING_ROLES);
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

  // Check clash detection across section, faculty, and room for the same day
  const sameDaySlots = await prisma.timetableSlot.findMany({
    where: {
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
          `Faculty Clash: ${s.faculty.user.name} is already teaching ${s.courseOffering.course.code} (${s.startTime}-${s.endTime}).`
        );
      }
      if (s.roomNumber === parsed.roomNumber.trim()) {
        throw new Error(
          `Room Clash: ${s.roomNumber} is already booked for ${s.courseOffering.course.code} (${s.startTime}-${s.endTime}).`
        );
      }
    }
  }

  const slot = await prisma.timetableSlot.create({
    data: {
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
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "TIMETABLE_SLOT_CREATED",
    entityType: "TimetableSlot",
    entityId: slot.id,
    details: { course: offering.course.code, dayOfWeek: parsed.dayOfWeek, time: `${parsed.startTime}-${parsed.endTime}` },
  });

  revalidatePath("/timetable");
  return slot;
}

export async function deleteTimetableSlotAction(slotId: string) {
  await assertRoleAction(TEACHING_ROLES);
  await prisma.timetableSlot.delete({ where: { id: slotId } });
  revalidatePath("/timetable");
}

export async function submitFacultyLeaveAction(input: {
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
}) {
  const actor = await assertRoleAction([Role.FACULTY, Role.DEPARTMENT_HEAD]);
  if (!actor.facultyId) throw new Error("Faculty profile missing.");

  const leave = await prisma.facultyLeaveRequest.create({
    data: {
      facultyId: actor.facultyId,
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
  const actor = await assertRoleAction(EXECUTIVE_ADMIN_ROLES);
  await prisma.facultyLeaveRequest.update({
    where: { id: leaveId },
    data: { status, reviewedBy: actor.name },
  });
  revalidatePath("/academics");
}

export async function createAcademicEventAction(input: {
  title: string;
  eventType: string;
  startDate: string;
  endDate: string;
  description?: string;
}) {
  await assertRoleAction(TEACHING_ROLES);
  const ev = await prisma.academicEvent.create({
    data: {
      title: input.title,
      eventType: input.eventType,
      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),
      description: input.description,
    },
  });
  revalidatePath("/academics");
  return ev;
}

export async function createLessonPlanAction(input: {
  courseOfferingId: string;
  unitNumber: number;
  topicTitle: string;
  plannedDate: string;
}) {
  await assertRoleAction(TEACHING_ROLES);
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
  await assertRoleAction(TEACHING_ROLES);
  await prisma.lessonPlan.update({
    where: { id },
    data: {
      status,
      completedDate: status === "COMPLETED" ? new Date() : null,
    },
  });
  revalidatePath("/academics");
}
