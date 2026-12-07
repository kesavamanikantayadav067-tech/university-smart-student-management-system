import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

const PUBLIC_PREFIXES = [
  "/login",
  "/universities",
  "/u/",
  "/setup",
  "/register",
  "/activate",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/unauthorized",
  "/session-expired",
  "/privacy",
  "/apply",
  "/api/auth",
  "/api/setup",
  "/api/universities",
  "/api/admissions/apply",
  "/api/webhooks/payments",
  "/api/health",
  "/verify",
  "/manifest.webmanifest",
  "/sw.js",
  "/icon",
  "/apple-icon",
];

export const proxy = auth((req) => {
  const { pathname } = req.nextUrl;

  if (
    pathname === "/" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon.ico") ||
    PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))
  ) {
    if (pathname === "/login" && req.auth?.user && !req.nextUrl.searchParams.has("force")) {
      return NextResponse.redirect(
        new URL(req.auth.user.role === "SUPER_ADMIN" ? "/super-admin" : "/dashboard", req.url)
      );
    }
    return NextResponse.next();
  }

  if (!req.auth?.user) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/session-expired", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const role = req.auth.user.role;

  // Platform Super Admin exclusive area
  if (pathname.startsWith("/super-admin")) {
    if (role !== "SUPER_ADMIN" || req.auth.user.universityId !== null) {
      return NextResponse.redirect(new URL("/unauthorized", req.url));
    }
    return NextResponse.next();
  }

  // Governance routes inside a university
  if (
    (pathname.startsWith("/users") ||
      pathname.startsWith("/notifications") ||
      pathname.startsWith("/settings")) &&
    !["COLLEGE_ADMIN", "PRINCIPAL", "HR_MANAGER", "SUPER_ADMIN"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/unauthorized", req.url));
  }

  // Admissions creation / management
  if (
    (pathname.startsWith("/students/new") || pathname.startsWith("/admissions")) &&
    !["COLLEGE_ADMIN", "PRINCIPAL", "ADMISSION_OFFICER", "RECEPTIONIST", "SUPER_ADMIN"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/unauthorized", req.url));
  }

  // Student & Parent directory guards
  if (pathname === "/students" && role === "STUDENT") {
    const sid = req.auth.user.studentId;
    return NextResponse.redirect(new URL(sid ? `/students/${sid}` : "/dashboard", req.url));
  }
  if (pathname === "/students" && role === "PARENT") {
    return NextResponse.redirect(new URL("/parent", req.url));
  }

  // Dedicated Parent portal guard
  if (pathname.startsWith("/parent") && role !== "PARENT" && role !== "COLLEGE_ADMIN") {
    return NextResponse.redirect(new URL("/unauthorized", req.url));
  }

  // Academics management
  if (
    pathname.startsWith("/academics") &&
    !["COLLEGE_ADMIN", "PRINCIPAL", "DEPARTMENT_HEAD", "FACULTY", "SUPER_ADMIN"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/unauthorized", req.url));
  }

  // Staff / HR management
  if (
    pathname.startsWith("/staff") &&
    !["COLLEGE_ADMIN", "PRINCIPAL", "HR_MANAGER", "SUPER_ADMIN"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/unauthorized", req.url));
  }

  // Fees access
  if (
    pathname.startsWith("/fees") &&
    !["COLLEGE_ADMIN", "PRINCIPAL", "FINANCE_OFFICER", "STUDENT", "PARENT", "SUPER_ADMIN"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/unauthorized", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
