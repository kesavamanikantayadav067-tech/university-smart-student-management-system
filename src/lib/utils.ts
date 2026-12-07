import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(d);
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function toDateKey(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export interface GradeInfo {
  letter: string;
  gradePoint: number;
  remark: string;
  passed: boolean;
}

/**
 * Institutional 10-point University Grading Scale (O, A+, A, B+, B, C, F).
 */
export function calculateUniversityGrade(totalMarks: number): GradeInfo {
  if (totalMarks >= 90) return { letter: "O", gradePoint: 10, remark: "Outstanding", passed: true };
  if (totalMarks >= 80) return { letter: "A+", gradePoint: 9, remark: "Excellent", passed: true };
  if (totalMarks >= 70) return { letter: "A", gradePoint: 8, remark: "Very Good", passed: true };
  if (totalMarks >= 60) return { letter: "B+", gradePoint: 7, remark: "Good", passed: true };
  if (totalMarks >= 50) return { letter: "B", gradePoint: 6, remark: "Above Average", passed: true };
  if (totalMarks >= 40) return { letter: "C", gradePoint: 5, remark: "Pass", passed: true };
  return { letter: "F", gradePoint: 0, remark: "Re-Appear / Backlog", passed: false };
}

export const DAYS_OF_WEEK = [
  { value: 1, label: "Monday", short: "Mon" },
  { value: 2, label: "Tuesday", short: "Tue" },
  { value: 3, label: "Wednesday", short: "Wed" },
  { value: 4, label: "Thursday", short: "Thu" },
  { value: 5, label: "Friday", short: "Fri" },
  { value: 6, label: "Saturday", short: "Sat" },
] as const;

export function getDayLabel(day: number): string {
  return DAYS_OF_WEEK.find((d) => d.value === day)?.label ?? "Monday";
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function timesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const sA = timeToMinutes(startA);
  const eA = timeToMinutes(endA);
  const sB = timeToMinutes(startB);
  const eB = timeToMinutes(endB);
  return sA < eB && sB < eA;
}

export function calculateAttendanceStats(
  records: { status: "PRESENT" | "ABSENT" | "LATE" | "ON_DUTY" | "MEDICAL_LEAVE" }[]
) {
  const total = records.length;
  if (total === 0) {
    return {
      total: 0,
      present: 0,
      absent: 0,
      late: 0,
      onDuty: 0,
      medicalLeave: 0,
      percentage: 100,
      isShortage: false,
    };
  }
  const present = records.filter((r) => r.status === "PRESENT").length;
  const late = records.filter((r) => r.status === "LATE").length;
  const onDuty = records.filter((r) => r.status === "ON_DUTY").length;
  const medicalLeave = records.filter((r) => r.status === "MEDICAL_LEAVE").length;
  const absent = records.filter((r) => r.status === "ABSENT").length;

  const attended = present + late + onDuty + medicalLeave;
  const percentage = Math.round((attended / total) * 1000) / 10;
  return {
    total,
    present,
    absent,
    late,
    onDuty,
    medicalLeave,
    percentage,
    isShortage: percentage < 75,
  };
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
