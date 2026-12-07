import nodemailer from "nodemailer";
import { NotificationChannel, NotificationStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface EmailDispatchInput {
  universityId?: string | null;
  eventType: string;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  body: string;
  html?: string;
  payload?: Record<string, unknown>;
  attachment?: {
    filename: string;
    content: Uint8Array;
    contentType?: string;
  };
}

export interface WhatsAppDispatchInput {
  universityId?: string | null;
  eventType: string;
  recipientName: string;
  recipientPhone: string;
  body: string;
  payload?: Record<string, unknown>;
}

/**
 * Event-driven Multi-Channel NotificationService (Resend / Nodemailer SMTP + Meta WhatsApp Cloud / Twilio).
 * Scoped per universityId (or null for platform-level notifications) and logged to NotificationLog.
 */
export const NotificationService = {
  async sendEmail(input: EmailDispatchInput) {
    let status: NotificationStatus = NotificationStatus.SANDBOX;
    let providerMessageId: string | null = `email.sandbox.${Date.now()}`;
    let errorMessage: string | null = null;

    const resendKey = process.env.RESEND_API_KEY;
    const smtpHost = process.env.SMTP_HOST;
    const defaultFrom = process.env.EMAIL_FROM || "UniSmart SMS <noreply@unismart.edu>";

    try {
      if (resendKey) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: defaultFrom,
            to: [input.recipientEmail],
            subject: input.subject,
            html: input.html || `<p>${input.body}</p>`,
            attachments: input.attachment
              ? [
                  {
                    filename: input.attachment.filename,
                    content: Buffer.from(input.attachment.content).toString("base64"),
                  },
                ]
              : undefined,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { id?: string };
          status = NotificationStatus.SENT;
          providerMessageId = data.id ?? providerMessageId;
        } else {
          status = NotificationStatus.FAILED;
          errorMessage = await res.text();
        }
      } else if (smtpHost && process.env.SMTP_USER && process.env.SMTP_PASS) {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: Number(process.env.SMTP_PORT || 587),
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
        const info = await transporter.sendMail({
          from: defaultFrom,
          to: input.recipientEmail,
          subject: input.subject,
          text: input.body,
          html: input.html,
          attachments: input.attachment
            ? [
                {
                  filename: input.attachment.filename,
                  content: Buffer.from(input.attachment.content),
                  contentType: input.attachment.contentType || "application/pdf",
                },
              ]
            : undefined,
        });
        status = NotificationStatus.SENT;
        providerMessageId = info.messageId;
      }
    } catch (err) {
      status = NotificationStatus.FAILED;
      errorMessage = err instanceof Error ? err.message : "Email dispatch failed";
    }

    return prisma.notificationLog.create({
      data: {
        universityId: input.universityId ?? null,
        channel: NotificationChannel.EMAIL,
        eventType: input.eventType,
        recipientName: input.recipientName,
        recipientEmail: input.recipientEmail,
        subject: input.subject,
        body: input.body,
        payloadJson: (input.payload ?? {}) as Prisma.InputJsonValue,
        attachmentName: input.attachment?.filename ?? null,
        status,
        providerMessageId,
        errorMessage,
      },
    });
  },

  async sendWhatsApp(input: WhatsAppDispatchInput) {
    let status: NotificationStatus = NotificationStatus.SANDBOX;
    let providerMessageId: string | null = `wamid.sandbox.${Date.now()}`;
    let errorMessage: string | null = null;

    const metaToken = process.env.WHATSAPP_CLOUD_TOKEN;
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;

    try {
      if (metaToken && phoneId) {
        const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${metaToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: input.recipientPhone.replace(/[^+\d]/g, ""),
            type: "text",
            text: { body: input.body },
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { messages?: { id?: string }[] };
          status = NotificationStatus.SENT;
          providerMessageId = data.messages?.[0]?.id ?? providerMessageId;
        } else {
          status = NotificationStatus.FAILED;
          errorMessage = await res.text();
        }
      } else if (twilioSid && twilioToken) {
        const params = new URLSearchParams({
          From: process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+14155238886",
          To: `whatsapp:${input.recipientPhone}`,
          Body: input.body,
        });
        const res = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
          {
            method: "POST",
            headers: {
              Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: params.toString(),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as { sid?: string };
          status = NotificationStatus.SENT;
          providerMessageId = data.sid ?? providerMessageId;
        } else {
          status = NotificationStatus.FAILED;
          errorMessage = await res.text();
        }
      }
    } catch (err) {
      status = NotificationStatus.FAILED;
      errorMessage = err instanceof Error ? err.message : "WhatsApp dispatch failed";
    }

    return prisma.notificationLog.create({
      data: {
        universityId: input.universityId ?? null,
        channel: NotificationChannel.WHATSAPP,
        eventType: input.eventType,
        recipientName: input.recipientName,
        recipientPhone: input.recipientPhone,
        body: input.body,
        payloadJson: (input.payload ?? {}) as Prisma.InputJsonValue,
        status,
        providerMessageId,
        errorMessage,
      },
    });
  },

  async triggerAbsenceAlert(params: {
    universityId?: string | null;
    universityName?: string;
    studentName: string;
    enrollmentNo: string;
    studentEmail: string;
    guardianName: string;
    guardianEmail: string;
    guardianPhone: string;
    courseCode: string;
    courseTitle: string;
    slotTime: string;
    dateLabel: string;
  }) {
    const uni = params.universityName || "University ERP";
    const msg = `[${uni}] Attendance Alert: ${params.studentName} (${params.enrollmentNo}) was marked ABSENT in ${params.courseCode} (${params.courseTitle}) on ${params.dateLabel} (${params.slotTime}).`;
    return Promise.all([
      this.sendWhatsApp({
        universityId: params.universityId,
        eventType: "ABSENCE_ALERT",
        recipientName: `${params.studentName} (Guardian: ${params.guardianName})`,
        recipientPhone: params.guardianPhone,
        body: msg,
        payload: params,
      }),
      this.sendEmail({
        universityId: params.universityId,
        eventType: "ABSENCE_ALERT",
        recipientName: params.studentName,
        recipientEmail: params.guardianEmail || params.studentEmail,
        subject: `Attendance Alert: Absence Recorded in ${params.courseCode}`,
        body: msg,
        payload: params,
      }),
    ]);
  },

  async triggerShortageWarning(params: {
    universityId?: string | null;
    universityName?: string;
    studentName: string;
    enrollmentNo: string;
    studentEmail: string;
    guardianPhone: string;
    courseCode: string;
    percentage: number;
  }) {
    const uni = params.universityName || "University ERP";
    const body = `[${uni}] SHORTAGE WARNING: ${params.studentName} (${params.enrollmentNo}) attendance in ${params.courseCode} is ${params.percentage}% (below minimum threshold).`;
    return Promise.all([
      this.sendWhatsApp({
        universityId: params.universityId,
        eventType: "SHORTAGE_WARNING",
        recipientName: params.studentName,
        recipientPhone: params.guardianPhone,
        body,
        payload: params,
      }),
      this.sendEmail({
        universityId: params.universityId,
        eventType: "SHORTAGE_WARNING",
        recipientName: params.studentName,
        recipientEmail: params.studentEmail,
        subject: `URGENT: Attendance Shortage in ${params.courseCode}`,
        body,
        payload: params,
      }),
    ]);
  },

  async triggerPaymentReceipt(params: {
    universityId?: string | null;
    universityName?: string;
    studentName: string;
    enrollmentNo: string;
    studentEmail: string;
    guardianPhone: string;
    receiptNumber: string;
    invoiceNumber: string;
    amountInr: number;
    method: string;
    pdfBytes?: Uint8Array;
  }) {
    const uni = params.universityName || "University Accounts";
    const body = `Fee Payment Confirmed! INR ${params.amountInr.toLocaleString("en-IN")} received for ${params.studentName} (${params.enrollmentNo}) via ${params.method}. Receipt # ${params.receiptNumber}.`;
    return Promise.all([
      this.sendEmail({
        universityId: params.universityId,
        eventType: "PAYMENT_RECEIPT",
        recipientName: params.studentName,
        recipientEmail: params.studentEmail,
        subject: `Fee Receipt ${params.receiptNumber} — ${uni}`,
        body,
        payload: {
          receiptNumber: params.receiptNumber,
          invoiceNumber: params.invoiceNumber,
          amountInr: params.amountInr,
          method: params.method,
        },
        attachment: params.pdfBytes
          ? { filename: `${params.receiptNumber}.pdf`, content: params.pdfBytes }
          : undefined,
      }),
      this.sendWhatsApp({
        universityId: params.universityId,
        eventType: "PAYMENT_RECEIPT",
        recipientName: params.studentName,
        recipientPhone: params.guardianPhone,
        body,
        payload: { receiptNumber: params.receiptNumber, amountInr: params.amountInr },
      }),
    ]);
  },

  async triggerFeeReminder(params: {
    universityId?: string | null;
    universityName?: string;
    studentName: string;
    enrollmentNo: string;
    studentEmail: string;
    guardianPhone: string;
    invoiceNumber: string;
    balanceInr: number;
    dueDateLabel: string;
  }) {
    const uni = params.universityName || "University Accounts";
    const body = `[${uni}] Reminder: Invoice ${params.invoiceNumber} for ${params.studentName} (${params.enrollmentNo}) has pending dues of INR ${params.balanceInr.toLocaleString("en-IN")} due by ${params.dueDateLabel}.`;
    return Promise.all([
      this.sendWhatsApp({
        universityId: params.universityId,
        eventType: "FEE_REMINDER",
        recipientName: params.studentName,
        recipientPhone: params.guardianPhone,
        body,
        payload: params,
      }),
      this.sendEmail({
        universityId: params.universityId,
        eventType: "FEE_REMINDER",
        recipientName: params.studentName,
        recipientEmail: params.studentEmail,
        subject: `Fee Payment Reminder — ${params.invoiceNumber}`,
        body,
        payload: params,
      }),
    ]);
  },

  async triggerExamPublished(params: {
    universityId?: string | null;
    studentName: string;
    enrollmentNo: string;
    studentEmail: string;
    guardianPhone: string;
    summary: string;
    eventType: "EXAM_RESULT" | "HALL_TICKET";
  }) {
    return Promise.all([
      this.sendEmail({
        universityId: params.universityId,
        eventType: params.eventType,
        recipientName: params.studentName,
        recipientEmail: params.studentEmail,
        subject:
          params.eventType === "HALL_TICKET"
            ? `Admit Card Issued — ${params.enrollmentNo}`
            : `Semester Results Published — ${params.enrollmentNo}`,
        body: params.summary,
        payload: params,
      }),
      this.sendWhatsApp({
        universityId: params.universityId,
        eventType: params.eventType,
        recipientName: params.studentName,
        recipientPhone: params.guardianPhone,
        body: params.summary,
        payload: params,
      }),
    ]);
  },

  async triggerPlacementDriveAlert(params: {
    universityId?: string | null;
    studentName: string;
    studentEmail: string;
    studentPhone: string;
    companyName: string;
    roleTitle: string;
    packageLpa: number;
    deadlineLabel: string;
  }) {
    const body = `[T&P Cell] Eligible Campus Drive: ${params.companyName} (${params.roleTitle}, ${params.packageLpa} LPA). Apply via Placement Portal before ${params.deadlineLabel}.`;
    return Promise.all([
      this.sendWhatsApp({
        universityId: params.universityId,
        eventType: "PLACEMENT_DRIVE",
        recipientName: params.studentName,
        recipientPhone: params.studentPhone,
        body,
        payload: params,
      }),
      this.sendEmail({
        universityId: params.universityId,
        eventType: "PLACEMENT_DRIVE",
        recipientName: params.studentName,
        recipientEmail: params.studentEmail,
        subject: `Campus Placement Drive: ${params.companyName} (${params.packageLpa} LPA)`,
        body,
        payload: params,
      }),
    ]);
  },
};
