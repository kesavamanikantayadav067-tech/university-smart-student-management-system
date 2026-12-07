"use server";

import { revalidatePath } from "next/cache";
import { LeaveStatus, LoanStatus, MessPlan, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  HOSTEL_STAFF_ROLES,
  LIBRARY_STAFF_ROLES,
  TRANSPORT_STAFF_ROLES,
} from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

export async function createHostelBlockAndRoomAction(input: {
  blockName: string;
  genderType: "BOYS" | "GIRLS";
  wardenName: string;
  roomNumber: string;
  roomType: string;
  capacity: number;
  semesterFee: number;
}) {
  const tenant = await assertTenantAction(HOSTEL_STAFF_ROLES);
  const block = await prisma.hostelBlock.upsert({
    where: { universityId_name: { universityId: tenant.universityId, name: input.blockName.trim() } },
    update: { wardenName: input.wardenName.trim() },
    create: {
      universityId: tenant.universityId,
      name: input.blockName.trim(),
      genderType: input.genderType,
      wardenName: input.wardenName.trim(),
      totalRooms: 1,
    },
  });

  const room = await prisma.hostelRoom.create({
    data: {
      blockId: block.id,
      roomNumber: input.roomNumber.trim(),
      roomType: input.roomType.trim(),
      capacity: input.capacity,
      semesterFee: input.semesterFee,
    },
  });

  revalidatePath("/campus");
  return room;
}

export async function allotHostelRoomAction(input: {
  studentId: string;
  roomId: string;
  bedNumber: string;
  messPlan: MessPlan;
}) {
  const tenant = await assertTenantAction(HOSTEL_STAFF_ROLES);
  const [room, student] = await Promise.all([
    prisma.hostelRoom.findUnique({ where: { id: input.roomId }, include: { block: true } }),
    prisma.student.findUnique({ where: { id: input.studentId } }),
  ]);
  if (!room || !student) throw new Error("Hostel room or student not found.");
  await assertTenantOwnership(room.block.universityId, tenant.universityId, tenant.user, "Hostel.Room");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Hostel.Student");

  if (room.occupiedCount >= room.capacity) {
    throw new Error(`Room ${room.roomNumber} is at full capacity (${room.capacity}).`);
  }

  const messFee =
    input.messPlan === MessPlan.NONE
      ? 0
      : input.messPlan === MessPlan.SPECIAL_DIET
      ? 22000
      : 18000;
  const totalHostelCharge = room.semesterFee + messFee;

  const allotment = await prisma.$transaction(async (tx) => {
    const created = await tx.hostelAllotment.create({
      data: {
        studentId: input.studentId,
        roomId: input.roomId,
        bedNumber: input.bedNumber,
        messPlan: input.messPlan,
        messSemesterFee: messFee,
      },
    });

    await tx.hostelRoom.update({
      where: { id: room.id },
      data: { occupiedCount: { increment: 1 } },
    });

    const latestInvoice = await tx.feeInvoice.findFirst({
      where: { universityId: tenant.universityId, studentId: input.studentId },
      orderBy: { createdAt: "desc" },
    });
    if (latestInvoice) {
      await tx.feeInvoice.update({
        where: { id: latestInvoice.id },
        data: {
          hostelAmount: latestInvoice.hostelAmount + totalHostelCharge,
          totalAmount: latestInvoice.totalAmount + totalHostelCharge,
          status: latestInvoice.status === "PAID" ? "PARTIAL" : latestInvoice.status,
        },
      });
    }

    return created;
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "HOSTEL_ALLOTTED",
    entityType: "HostelAllotment",
    entityId: allotment.id,
    details: { roomNumber: room.roomNumber, messPlan: input.messPlan, syncedFee: totalHostelCharge },
  });

  revalidatePath("/campus");
  revalidatePath("/fees");
  return allotment;
}

export async function createTransportRouteAction(input: {
  routeCode: string;
  routeName: string;
  vehicleNo: string;
  driverName: string;
  driverPhone: string;
  stops: string;
  semesterFee: number;
}) {
  const tenant = await assertTenantAction(TRANSPORT_STAFF_ROLES);
  const route = await prisma.transportRoute.create({
    data: {
      universityId: tenant.universityId,
      routeCode: input.routeCode.toUpperCase().trim(),
      routeName: input.routeName.trim(),
      vehicleNo: input.vehicleNo.toUpperCase().trim(),
      driverName: input.driverName.trim(),
      driverPhone: input.driverPhone.trim(),
      stops: input.stops.trim(),
      semesterFee: input.semesterFee,
    },
  });
  revalidatePath("/campus");
  return route;
}

export async function subscribeTransportAction(input: {
  studentId: string;
  routeId: string;
  boardingStop: string;
}) {
  const tenant = await assertTenantAction(TRANSPORT_STAFF_ROLES);
  const [route, student] = await Promise.all([
    prisma.transportRoute.findUnique({ where: { id: input.routeId } }),
    prisma.student.findUnique({ where: { id: input.studentId } }),
  ]);
  if (!route || !student) throw new Error("Transport route or student not found.");
  await assertTenantOwnership(route.universityId, tenant.universityId, tenant.user, "Transport.Route");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Transport.Student");

  const sub = await prisma.$transaction(async (tx) => {
    const s = await tx.transportSubscription.create({
      data: {
        studentId: input.studentId,
        routeId: input.routeId,
        boardingStop: input.boardingStop,
      },
    });
    const latestInvoice = await tx.feeInvoice.findFirst({
      where: { universityId: tenant.universityId, studentId: input.studentId },
      orderBy: { createdAt: "desc" },
    });
    if (latestInvoice) {
      await tx.feeInvoice.update({
        where: { id: latestInvoice.id },
        data: {
          transportAmount: latestInvoice.transportAmount + route.semesterFee,
          totalAmount: latestInvoice.totalAmount + route.semesterFee,
        },
      });
    }
    return s;
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "TRANSPORT_SUBSCRIBED",
    entityType: "TransportSubscription",
    entityId: sub.id,
    details: { route: route.routeCode, fee: route.semesterFee },
  });

  revalidatePath("/campus");
  revalidatePath("/fees");
  return sub;
}

export async function addLibraryBookAction(input: {
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  category: string;
  shelfCode: string;
  totalCopies: number;
}) {
  const tenant = await assertTenantAction(LIBRARY_STAFF_ROLES);
  const book = await prisma.libraryBook.create({
    data: {
      universityId: tenant.universityId,
      ...input,
      availableCopies: input.totalCopies,
    },
  });
  revalidatePath("/library");
  return book;
}

export async function issueBookAction(input: {
  bookId: string;
  studentId: string;
  days?: number;
}) {
  const tenant = await assertTenantAction(LIBRARY_STAFF_ROLES);
  const [book, student] = await Promise.all([
    prisma.libraryBook.findUnique({ where: { id: input.bookId } }),
    prisma.student.findUnique({ where: { id: input.studentId } }),
  ]);
  if (!book || !student) throw new Error("Book or student not found.");
  await assertTenantOwnership(book.universityId, tenant.universityId, tenant.user, "Library.Book");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Library.Student");

  if (book.availableCopies <= 0) {
    throw new Error("No available copies for circulation.");
  }

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + (input.days ?? 14));

  const loan = await prisma.$transaction(async (tx) => {
    const l = await tx.bookLoan.create({
      data: {
        bookId: input.bookId,
        studentId: input.studentId,
        dueDate,
        status: LoanStatus.ISSUED,
      },
    });
    await tx.libraryBook.update({
      where: { id: input.bookId },
      data: { availableCopies: { decrement: 1 } },
    });
    return l;
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "LIBRARY_BOOK_ISSUED",
    entityType: "BookLoan",
    entityId: loan.id,
    details: { isbn: book.isbn, studentId: input.studentId },
  });

  revalidatePath("/library");
  return loan;
}

export async function returnBookAction(loanId: string) {
  const tenant = await assertTenantAction(LIBRARY_STAFF_ROLES);
  const loan = await prisma.bookLoan.findUnique({ where: { id: loanId }, include: { book: true } });
  if (!loan || loan.status === LoanStatus.RETURNED) {
    throw new Error("Active loan not found.");
  }
  await assertTenantOwnership(loan.book.universityId, tenant.universityId, tenant.user, "Library.Return");

  const now = new Date();
  const overdueDays = Math.max(
    0,
    Math.floor((now.getTime() - loan.dueDate.getTime()) / (1000 * 60 * 60 * 24))
  );
  const fine = Math.max(loan.fineAmount, overdueDays * 25);

  await prisma.$transaction(async (tx) => {
    await tx.bookLoan.update({
      where: { id: loan.id },
      data: {
        status: LoanStatus.RETURNED,
        returnedAt: now,
        fineAmount: fine,
        fineSyncedToLedger: fine > 0,
      },
    });
    await tx.libraryBook.update({
      where: { id: loan.bookId },
      data: { availableCopies: { increment: 1 } },
    });

    if (fine > 0 && !loan.fineSyncedToLedger) {
      const latestInv = await tx.feeInvoice.findFirst({
        where: { universityId: tenant.universityId, studentId: loan.studentId },
        orderBy: { createdAt: "desc" },
      });
      if (latestInv) {
        await tx.feeInvoice.update({
          where: { id: latestInv.id },
          data: {
            libraryFineAmount: latestInv.libraryFineAmount + fine,
            totalAmount: latestInv.totalAmount + fine,
          },
        });
      }
    }
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "LIBRARY_BOOK_RETURNED",
    entityType: "BookLoan",
    entityId: loan.id,
    details: { fineAmount: fine },
  });

  revalidatePath("/library");
  revalidatePath("/fees");
}

export async function requestBookRenewalAction(loanId: string) {
  const tenant = await assertTenantAction([Role.STUDENT]);
  await prisma.bookLoan.updateMany({
    where: {
      id: loanId,
      studentId: tenant.user.studentId ?? "__none__",
      student: { universityId: tenant.universityId },
    },
    data: { renewalRequested: true },
  });
  revalidatePath("/library");
}

export async function approveBookRenewalAction(loanId: string) {
  const tenant = await assertTenantAction(LIBRARY_STAFF_ROLES);
  const loan = await prisma.bookLoan.findUnique({ where: { id: loanId }, include: { book: true } });
  if (!loan) throw new Error("Loan not found.");
  await assertTenantOwnership(loan.book.universityId, tenant.universityId, tenant.user, "Library.Renewal");

  const newDue = new Date(loan.dueDate);
  newDue.setDate(newDue.getDate() + 14);
  await prisma.bookLoan.update({
    where: { id: loanId },
    data: { dueDate: newDue, renewalRequested: false, renewedCount: { increment: 1 } },
  });
  revalidatePath("/library");
}

export async function applyHostelAction(input: { preferredRoomType: string; messPlan: MessPlan }) {
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");
  const app = await prisma.hostelApplication.create({
    data: {
      studentId: tenant.user.studentId,
      preferredRoomType: input.preferredRoomType,
      messPlan: input.messPlan,
      status: LeaveStatus.PENDING,
    },
  });
  revalidatePath("/campus");
  return app;
}

export async function logHostelVisitorAction(input: {
  blockId: string;
  studentId: string;
  visitorName: string;
  relation: string;
  phone: string;
  purpose: string;
}) {
  const tenant = await assertTenantAction(HOSTEL_STAFF_ROLES);
  const [block, student] = await Promise.all([
    prisma.hostelBlock.findUnique({ where: { id: input.blockId } }),
    prisma.student.findUnique({ where: { id: input.studentId } }),
  ]);
  if (!block || !student) throw new Error("Hostel block or student not found.");
  await assertTenantOwnership(block.universityId, tenant.universityId, tenant.user, "Hostel.VisitorBlock");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Hostel.VisitorStudent");

  const v = await prisma.hostelVisitor.create({ data: input });
  revalidatePath("/campus");
  return v;
}

export async function logVehicleMaintenanceAction(input: {
  routeId: string;
  serviceType: string;
  serviceDate: string;
  costInr: number;
  odometerKm: number;
  notes?: string;
}) {
  const tenant = await assertTenantAction(TRANSPORT_STAFF_ROLES);
  const route = await prisma.transportRoute.findUnique({ where: { id: input.routeId } });
  if (!route) throw new Error("Route not found.");
  await assertTenantOwnership(route.universityId, tenant.universityId, tenant.user, "Transport.Maintenance");

  const m = await prisma.vehicleMaintenance.create({
    data: {
      ...input,
      serviceDate: new Date(input.serviceDate),
    },
  });
  revalidatePath("/campus");
  return m;
}
