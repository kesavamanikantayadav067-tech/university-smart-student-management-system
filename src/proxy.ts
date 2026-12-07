import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

const PUBLIC_PREFIXES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/apply",
  "/api/auth",
  "/api/admissions/apply",
  "/api/webhooks/payments",
  "/verify",
  "/manifest.webmanifest",
  "/sw.js",
  "/icon",
  "/apple-icon",
];

export const proxy = auth((req) => {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon.ico") ||
    PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))
  ) {
    if (pathname === "/login" && req.auth?.user) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
    return NextResponse.next();
  }

  if (!req.auth?.user) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const role = req.auth.user.role;

  // Super Admin / College Admin / Principal governance routes
  if (
    (pathname.startsWith("/users") ||
      pathname.startsWith("/notifications") ||
      pathname.startsWith("/settings")) &&
    !["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  // Admissions creation / management
  if (
    (pathname.startsWith("/students/new") || pathname.startsWith("/admissions")) &&
    !["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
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
  if (pathname.startsWith("/parent") && role !== "PARENT" && role !== "SUPER_ADMIN") {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  // Academics management
  if (
    pathname.startsWith("/academics") &&
    !["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "DEPARTMENT_HEAD", "FACULTY"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  // Fees access
  if (
    pathname.startsWith("/fees") &&
    !["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "FINANCE_OFFICER", "STUDENT", "PARENT"].includes(role)
  ) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
