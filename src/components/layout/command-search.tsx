"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import type { Role } from "@prisma/client";
import {
  Award,
  BellRing,
  BookMarked,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  FileBadge2,
  GraduationCap,
  LayoutDashboard,
  Library,
  Megaphone,
  Search,
  UserCheck,
  Users,
} from "lucide-react";

interface SearchHit {
  id: string;
  label: string;
  sub: string;
  href: string;
}

export function CommandSearch({
  role,
  studentId,
}: {
  role: Role;
  studentId?: string | null;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<{
    students: SearchHit[];
    courses: SearchHit[];
    invoices: SearchHit[];
    drives: SearchHit[];
  }>({ students: [], courses: [], invoices: [], drives: [] });
  const [loading, setLoading] = React.useState(false);
  const router = useRouter();

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  React.useEffect(() => {
    if (!open || !query.trim()) {
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (res.ok && active) {
          setResults(await res.json());
        }
      } catch {
        // ignore transient network errors
      } finally {
        if (active) setLoading(false);
      }
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    if (!val.trim()) {
      setResults({ students: [], courses: [], invoices: [], drives: [] });
    }
  };

  const navigate = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  const quickModules = [
    { label: "Executive Dashboard", href: "/dashboard", icon: LayoutDashboard, show: true },
    { label: "Student Directory & Admissions", href: "/students", icon: GraduationCap, show: role !== "STUDENT" },
    { label: "My Digital QR Profile", href: studentId ? `/students/${studentId}` : "/dashboard", icon: GraduationCap, show: role === "STUDENT" },
    { label: "Curriculum & Departments", href: "/academics", icon: BookOpen, show: role === "SUPER_ADMIN" || role === "FACULTY" },
    { label: "Clash-Free Timetable", href: "/timetable", icon: CalendarDays, show: true },
    { label: "Lecture Attendance & 75% Tracker", href: "/attendance", icon: ClipboardCheck, show: ["SUPER_ADMIN", "FACULTY", "STUDENT"].includes(role) },
    { label: "LMS-Lite & Assignments", href: "/lms", icon: BookMarked, show: ["SUPER_ADMIN", "FACULTY", "STUDENT"].includes(role) },
    { label: "Examinations, Hall Tickets & SGPA", href: "/exams", icon: Award, show: ["SUPER_ADMIN", "FACULTY", "STUDENT"].includes(role) },
    { label: "Fees, Razorpay Checkout & Ledger", href: "/fees", icon: CreditCard, show: ["SUPER_ADMIN", "FINANCE_OFFICER", "STUDENT"].includes(role) },
    { label: "Hostel, Mess & Transport", href: "/campus", icon: Building2, show: ["SUPER_ADMIN", "PLACEMENT_OFFICER", "STUDENT"].includes(role) },
    { label: "Library Circulation", href: "/library", icon: Library, show: ["SUPER_ADMIN", "PLACEMENT_OFFICER", "STUDENT"].includes(role) },
    { label: "Training & Placement Cell", href: "/placements", icon: Briefcase, show: ["SUPER_ADMIN", "PLACEMENT_OFFICER", "STUDENT"].includes(role) },
    { label: "Certificates & Helpdesk", href: "/certificates", icon: FileBadge2, show: ["SUPER_ADMIN", "FINANCE_OFFICER", "STUDENT"].includes(role) },
    { label: "Notifications & Delivery Logs", href: "/notifications", icon: BellRing, show: role === "SUPER_ADMIN" },
    { label: "Users, RBAC & Audit Logs", href: "/users", icon: Users, show: role === "SUPER_ADMIN" },
    { label: "University Notice Board", href: "/notices", icon: Megaphone, show: true },
  ].filter((m) => m.show);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full max-w-sm items-center justify-between gap-2 rounded-lg border border-input bg-background/80 px-3 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground cursor-pointer"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Jump to student, course, invoice, or module...</span>
        </span>
        <kbd className="hidden sm:inline-flex h-5 items-center gap-0.5 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
          ⌘K
        </kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-xs pt-20 px-4">
          <div className="fixed inset-0" onClick={() => setOpen(false)} aria-hidden="true" />
          <Command
            shouldFilter={false}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center border-b border-border px-3">
              <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
              <Command.Input
                value={query}
                onValueChange={handleQueryChange}
                placeholder="Search enrollment ID, course code, invoice #, company drive..."
                autoFocus
                className="flex h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted cursor-pointer"
              >
                ESC
              </button>
            </div>

            <Command.List className="max-h-96 overflow-y-auto p-2 text-sm">
              {loading && (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  Searching PostgreSQL index...
                </div>
              )}

              {results.students.length > 0 && (
                <Command.Group heading="Students" className="px-1 py-1.5 text-xs font-semibold text-muted-foreground">
                  {results.students.map((s) => (
                    <Command.Item
                      key={s.id}
                      onSelect={() => navigate(s.href)}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-foreground hover:bg-accent cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <UserCheck className="h-4 w-4 text-primary" />
                        {s.label}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">{s.sub}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {results.courses.length > 0 && (
                <Command.Group heading="Courses" className="px-1 py-1.5 text-xs font-semibold text-muted-foreground">
                  {results.courses.map((c) => (
                    <Command.Item
                      key={c.id}
                      onSelect={() => navigate(c.href)}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-foreground hover:bg-accent cursor-pointer"
                    >
                      <span className="font-medium">{c.label}</span>
                      <span className="font-mono text-xs text-muted-foreground">{c.sub}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {results.invoices.length > 0 && (
                <Command.Group heading="Fee Invoices" className="px-1 py-1.5 text-xs font-semibold text-muted-foreground">
                  {results.invoices.map((inv) => (
                    <Command.Item
                      key={inv.id}
                      onSelect={() => navigate(inv.href)}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-foreground hover:bg-accent cursor-pointer"
                    >
                      <span className="font-mono font-medium">{inv.label}</span>
                      <span className="text-xs text-muted-foreground">{inv.sub}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {results.drives.length > 0 && (
                <Command.Group heading="Placement Drives" className="px-1 py-1.5 text-xs font-semibold text-muted-foreground">
                  {results.drives.map((d) => (
                    <Command.Item
                      key={d.id}
                      onSelect={() => navigate(d.href)}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-foreground hover:bg-accent cursor-pointer"
                    >
                      <span className="font-medium">{d.label}</span>
                      <span className="font-mono text-xs text-muted-foreground">{d.sub}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              <Command.Group heading="Modules" className="px-1 py-1.5 text-xs font-semibold text-muted-foreground">
                {quickModules
                  .filter((m) => !query.trim() || m.label.toLowerCase().includes(query.toLowerCase()))
                  .slice(0, 8)
                  .map((m) => {
                    const Icon = m.icon;
                    return (
                      <Command.Item
                        key={m.href + m.label}
                        onSelect={() => navigate(m.href)}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-foreground hover:bg-accent cursor-pointer"
                      >
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span>{m.label}</span>
                      </Command.Item>
                    );
                  })}
              </Command.Group>
            </Command.List>
          </Command>
        </div>
      )}
    </>
  );
}
