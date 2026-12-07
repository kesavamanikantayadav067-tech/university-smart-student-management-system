"use server";

import { revalidatePath } from "next/cache";
import { LeaveStatus, LoanStatus, MessPlan, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertRoleAction,
  HOSTEL_STAFF_ROLES,
  LIBRARY_STAFF_ROLES,
  TRANSPORT_STAFF_ROLES,
} from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

export async function allotHostelRoomAction(input: {
  studentId: string;
  roomId: string;
  bedNumber: string;
  messPlan: MessPlan;
}) {
  const actor = await assertRoleAction(HOSTEL_STAFF_ROLES);
  const room = await prisma.hostelRoom.findUnique({ where: { id: input.roomId } });
  if (!room) throw new Error("Hostel room not found.");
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

    // Sync hostel + mess fee to student's latest invoice
    const latestInvoice = await tx.feeInvoice.findFirst({
      where: { studentId: input.studentId },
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
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "HOSTEL_ALLOTTED",
    entityType: "HostelAllotment",
    entityId: allotment.id,
    details: { roomNumber: room.roomNumber, messPlan: input.messPlan, syncedFee: totalHostelCharge },
  });

  revalidatePath("/campus");
  revalidatePath("/fees");
  return allotment;
}

export async function subscribeTransportAction(input: {
  studentId: string;
  routeId: string;
  boardingStop: string;
}) {
  const actor = await assertRoleAction(TRANSPORT_STAFF_ROLES);
  const route = await prisma.transportRoute.findUnique({ where: { id: input.routeId } });
  if (!route) throw new Error("Transport route not found.");

  const sub = await prisma.$transaction(async (tx) => {
    const s = await tx.transportSubscription.create({
      data: {
        studentId: input.studentId,
        routeId: input.routeId,
        boardingStop: input.boardingStop,
      },
    });
    const latestInvoice = await tx.feeInvoice.findFirst({
      where: { studentId: input.studentId },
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
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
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
  await assertRoleAction(LIBRARY_STAFF_ROLES);
  const book = await prisma.libraryBook.create({
    data: {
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
  const actor = await assertRoleAction(LIBRARY_STAFF_ROLES);
  const book = await prisma.libraryBook.findUnique({ where: { id: input.bookId } });
  if (!book || book.availableCopies <= 0) {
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
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "LIBRARY_BOOK_ISSUED",
    entityType: "BookLoan",
    entityId: loan.id,
    details: { isbn: book.isbn, studentId: input.studentId },
  });

  revalidatePath("/library");
  return loan;
}

export async function returnBookAction(loanId: string) {
  const actor = await assertRoleAction(LIBRARY_STAFF_ROLES);
  const loan = await prisma.bookLoan.findUnique({ where: { id: loanId } });
  if (!loan || loan.status === LoanStatus.RETURNED) {
    throw new Error("Active loan not found.");
  }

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
        where: { studentId: loan.studentId },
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
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "LIBRARY_BOOK_RETURNED",
    entityType: "BookLoan",
    entityId: loan.id,
    details: { fineAmount: fine },
  });

  revalidatePath("/library");
  revalidatePath("/fees");
}

export async function requestBookRenewalAction(loanId: string) {
  const actor = await assertRoleAction([Role.STUDENT]);
  await prisma.bookLoan.updateMany({
    where: { id: loanId, studentId: actor.studentId ?? "__none__" },
    data: { renewalRequested: true },
  });
  revalidatePath("/library");
}

export async function approveBookRenewalAction(loanId: string) {
  await assertRoleAction(LIBRARY_STAFF_ROLES);
  const loan = await prisma.bookLoan.findUnique({ where: { id: loanId } });
  if (!loan) throw new Error("Loan not found.");
  const newDue = new Date(loan.dueDate);
  newDue.setDate(newDue.getDate() + 14);
  await prisma.bookLoan.update({
    where: { id: loanId },
    data: { dueDate: newDue, renewalRequested: false, renewedCount: { increment: 1 } },
  });
  revalidatePath("/library");
}

export async function applyHostelAction(input: { preferredRoomType: string; messPlan: MessPlan }) {
  const actor = await assertRoleAction([Role.STUDENT]);
  if (!actor.studentId) throw new Error("Student profile missing.");
  const app = await prisma.hostelApplication.create({
    data: {
      studentId: actor.studentId,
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
  await assertRoleAction(HOSTEL_STAFF_ROLES);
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
  await assertRoleAction(TRANSPORT_STAFF_ROLES);
  const m = await prisma.vehicleMaintenance.create({
    data: {
      ...input,
      serviceDate: new Date(input.serviceDate),
    },
  });
  revalidatePath("/campus");
  return m;
}
