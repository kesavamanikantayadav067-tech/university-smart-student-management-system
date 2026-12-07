"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { motion } from "framer-motion";
import type { Role } from "@prisma/client";
import {
  Award,
  BellRing,
  BookMarked,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileBadge2,
  GraduationCap,
  LayoutDashboard,
  Library,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareWarning,
  Moon,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ROLE_LABELS } from "@/lib/rbac";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CommandSearch } from "@/components/layout/command-search";

interface AppShellProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
    universityId?: string | null;
    studentId?: string | null;
    facultyId?: string | null;
    isHod?: boolean;
  };
  branding: {
    name: string;
    subLabel: string;
    logoUrl: string | null;
    primaryColor: string;
    universityCode: string | null;
    isSupportAccess?: boolean;
    supportReason?: string;
  };
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
  group: "Platform" | "Overview" | "Academics & LMS" | "Finance & Campus" | "Governance";
}

export function AppShell({ user, branding, children }: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);
  const { theme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const UNI_ROLES: Role[] = [
    "COLLEGE_ADMIN",
    "PRINCIPAL",
    "DEPARTMENT_HEAD",
    "FACULTY",
    "EXAM_CONTROLLER",
    "FINANCE_OFFICER",
    "ADMISSION_OFFICER",
    "LIBRARIAN",
    "RECEPTIONIST",
    "STUDENT",
    "PARENT",
    "TRANSPORT_MANAGER",
    "HOSTEL_WARDEN",
    "HR_MANAGER",
    "PLACEMENT_OFFICER",
  ];

  const ADMIN_ROLES: Role[] = ["COLLEGE_ADMIN", "PRINCIPAL"];
  const STAFF_DIR_ROLES: Role[] = UNI_ROLES.filter((r) => r !== "STUDENT" && r !== "PARENT");
  const TEACH_ROLES: Role[] = [...ADMIN_ROLES, "DEPARTMENT_HEAD", "FACULTY"];

  const supportRoles: Role[] = branding.isSupportAccess ? ["SUPER_ADMIN"] : [];

  const navItems: NavItem[] = [
    { label: "Super Admin Console", href: "/super-admin", icon: Shield, roles: ["SUPER_ADMIN"], group: "Platform" },

    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: [...UNI_ROLES, ...supportRoles], group: "Overview" },
    { label: "Parent Portal", href: "/parent", icon: Users, roles: ["PARENT", ...ADMIN_ROLES], group: "Overview" },
    { label: "Students", href: "/students", icon: GraduationCap, roles: [...STAFF_DIR_ROLES, ...supportRoles], group: "Overview" },
    { label: "Online Admissions", href: "/admissions", icon: UserPlus, roles: [...ADMIN_ROLES, "ADMISSION_OFFICER", "RECEPTIONIST", ...supportRoles], group: "Overview" },
    { label: "Alumni Directory", href: "/alumni", icon: Award, roles: [...ADMIN_ROLES, "PLACEMENT_OFFICER", "STUDENT"], group: "Overview" },
    { label: "My QR Profile", href: user.studentId ? `/students/${user.studentId}` : "/dashboard", icon: GraduationCap, roles: ["STUDENT"], group: "Overview" },
    { label: "AI Insights", href: "/ai-assistant", icon: Sparkles, roles: UNI_ROLES, group: "Overview" },

    { label: "Academics & Faculty", href: "/academics", icon: BookOpen, roles: [...TEACH_ROLES, ...supportRoles], group: "Academics & LMS" },
    { label: "Timetable & Calendar", href: "/timetable", icon: CalendarDays, roles: [...TEACH_ROLES, "STUDENT", "EXAM_CONTROLLER"], group: "Academics & LMS" },
    { label: "Attendance & Leaves", href: "/attendance", icon: ClipboardCheck, roles: [...TEACH_ROLES, "STUDENT", "RECEPTIONIST"], group: "Academics & LMS" },
    { label: "LMS & Assignments", href: "/lms", icon: BookMarked, roles: [...TEACH_ROLES, "STUDENT"], group: "Academics & LMS" },
    { label: "Exams & Results", href: "/exams", icon: Award, roles: [...TEACH_ROLES, "EXAM_CONTROLLER", "STUDENT"], group: "Academics & LMS" },

    { label: "Fees & Accounts", href: "/fees", icon: CreditCard, roles: [...ADMIN_ROLES, "FINANCE_OFFICER", "STUDENT", "PARENT", ...supportRoles], group: "Finance & Campus" },
    { label: "Hostel & Transport", href: "/campus", icon: Building2, roles: [...ADMIN_ROLES, "HOSTEL_WARDEN", "TRANSPORT_MANAGER", "STUDENT"], group: "Finance & Campus" },
    { label: "Library Catalog", href: "/library", icon: Library, roles: [...ADMIN_ROLES, "LIBRARIAN", "STUDENT"], group: "Finance & Campus" },
    { label: "Placements (T&P)", href: "/placements", icon: Briefcase, roles: [...ADMIN_ROLES, "PLACEMENT_OFFICER", "STUDENT"], group: "Finance & Campus" },
    { label: "Certificates & Helpdesk", href: "/certificates", icon: FileBadge2, roles: [...ADMIN_ROLES, "FINANCE_OFFICER", "RECEPTIONIST", "STUDENT", "PARENT"], group: "Finance & Campus" },
    { label: "Grievances & Privacy", href: "/grievances", icon: MessageSquareWarning, roles: UNI_ROLES, group: "Finance & Campus" },

    { label: "HR & Staff Ops", href: "/staff", icon: UserCheck, roles: [...ADMIN_ROLES, "HR_MANAGER"], group: "Governance" },
    { label: "Notice & Events", href: "/notices", icon: Megaphone, roles: UNI_ROLES, group: "Governance" },
    { label: "Notification Logs", href: "/notifications", icon: BellRing, roles: [...ADMIN_ROLES, ...supportRoles], group: "Governance" },
    { label: "Users & Audit Logs", href: "/users", icon: Users, roles: [...ADMIN_ROLES, "HR_MANAGER", ...supportRoles], group: "Governance" },
    { label: "University Settings", href: "/settings", icon: Settings, roles: [...ADMIN_ROLES, ...supportRoles], group: "Governance" },
    { label: "Profile & 2FA", href: "/profile", icon: UserCog, roles: ["SUPER_ADMIN", ...UNI_ROLES], group: "Governance" },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(user.role));
  const groups = ["Platform", "Overview", "Academics & LMS", "Finance & Campus", "Governance"] as const;
  const roleLabel = ROLE_LABELS[user.role] ?? user.role;

  const roleBadgeVariant =
    user.role === "SUPER_ADMIN" || ADMIN_ROLES.includes(user.role)
      ? "info"
      : TEACH_ROLES.includes(user.role)
      ? "success"
      : user.role === "FINANCE_OFFICER"
      ? "warning"
      : "secondary";

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-border px-4">
        <Link
          href={user.role === "SUPER_ADMIN" && !branding.isSupportAccess ? "/super-admin" : "/dashboard"}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={branding.name}
              className="h-9 w-9 shrink-0 rounded-xl border border-border object-cover bg-white p-0.5"
            />
          ) : (
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm font-bold text-xs"
              style={{ backgroundColor: branding.primaryColor }}
            >
              {(branding.universityCode || branding.name).slice(0, 2).toUpperCase()}
            </div>
          )}
          {!collapsed && (
            <div className="leading-tight truncate">
              <p className="text-sm font-bold tracking-tight truncate">{branding.name}</p>
              <p className="text-[10px] font-mono text-muted-foreground truncate">{branding.subLabel}</p>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted cursor-pointer"
          title="Toggle sidebar"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4">
        {groups.map((group) => {
          const items = visibleNav.filter((i) => i.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="space-y-1">
              {!collapsed && (
                <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group}
                </p>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/dashboard" || item.href === "/super-admin"
                    ? pathname === item.href
                    : pathname === item.href ||
                      (item.href !== "/students" && pathname.startsWith(item.href));

                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-primary/10 text-primary border border-primary/20"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-border p-3 space-y-2.5">
        {!collapsed && (
          <div className="rounded-lg border border-border bg-muted/40 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold">{user.name}</span>
              <Badge variant={roleBadgeVariant} className="text-[10px] px-1.5 py-0">
                {roleLabel}
              </Badge>
            </div>
            <p className="truncate text-[11px] font-mono text-muted-foreground mt-0.5">{user.email}</p>
          </div>
        )}
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start gap-2"
          onClick={() =>
            signOut({
              callbackUrl: branding.universityCode
                ? `/u/${encodeURIComponent(branding.universityCode.toLowerCase())}/login`
                : "/login",
            })
          }
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background">
      <aside
        className={cn(
          "no-print hidden lg:flex shrink-0 flex-col border-r border-border bg-card transition-all duration-200",
          collapsed ? "w-16" : "w-64"
        )}
      >
        {SidebarContent}
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-card border-r border-border flex flex-col">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-muted-foreground hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {branding.isSupportAccess && (
          <div className="no-print bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Audited Support Access Active ({branding.universityCode})</strong> — Reason:{" "}
              {branding.supportReason}
            </span>
            <Link href="/super-admin" className="underline font-semibold">
              Return to Super Admin Console
            </Link>
          </div>
        )}

        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/80 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Button
              variant="outline"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>
            <CommandSearch role={user.role} studentId={user.studentId} />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-mono text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{branding.universityCode ? `TENANT: ${branding.universityCode}` : "PLATFORM ROOT"}</span>
            </div>
            {mounted && (
              <Button
                variant="outline"
                size="icon"
                aria-label="Toggle theme"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            )}
          </div>
        </header>

        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}
