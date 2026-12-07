import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, GraduationCap, ShieldCheck, ArrowRight, PlusCircle } from "lucide-react";
import { Role, UniversityStatus } from "@prisma/client";
import { getSessionUser } from "@/lib/rbac";
import { getPlatformSettings } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect(user.role === Role.SUPER_ADMIN ? "/super-admin" : "/dashboard");
  }

  const [platform, activeCount, superAdminCount] = await Promise.all([
    getPlatformSettings(),
    prisma.university.count({ where: { status: UniversityStatus.ACTIVE, deletedAt: null } }),
    prisma.user.count({ where: { role: Role.SUPER_ADMIN } }),
  ]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 dark:from-[#070a11] dark:via-[#0b1120] dark:to-[#070a11] flex flex-col justify-between p-6 sm:p-10">
      <header className="mx-auto w-full max-w-6xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {platform.logoUrl ? (
            <img src={platform.logoUrl} alt={platform.platformName} className="h-11 w-11 rounded-xl border object-cover bg-white p-0.5" />
          ) : (
            <div
              className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ backgroundColor: platform.primaryColor }}
            >
              <GraduationCap className="h-6 w-6" />
            </div>
          )}
          <div>
            <p className="text-sm font-bold tracking-tight">{platform.platformName}</p>
            <p className="text-xs text-muted-foreground">{platform.tagline}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/universities">Select University</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/login">
              Sign In <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl my-12 grid gap-8 lg:grid-cols-12 items-center">
        <div className="lg:col-span-7 space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Multi-Tenant Institutional Platform • {activeCount} Active {activeCount === 1 ? "University" : "Universities"}
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
            {platform.platformName}
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl">
            Enterprise multi-university academic ERP &amp; student management platform featuring strict tenant
            isolation, 16 institutional roles, attendance, examinations, fees, library, hostel, transport,
            placements, and DPDP Act 2023 compliance.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild size="lg">
              <Link href="/login">
                Open Portal Sign In <ArrowRight className="h-4 w-4 ml-1.5" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/universities/register">
                <PlusCircle className="h-4 w-4 mr-1.5" /> Register Your University
              </Link>
            </Button>
            {superAdminCount === 0 && (
              <Button asChild size="lg" variant="secondary">
                <Link href="/setup">Initial Platform Setup</Link>
              </Button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 grid gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" /> Dedicated University Portals
              </CardTitle>
              <CardDescription>
                Each university receives its own login code, logo branding, administrators, and completely isolated PostgreSQL records.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href="/universities">Browse Universities</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/apply">Online Student Admission</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Security, Verification &amp; Privacy
              </CardTitle>
              <CardDescription>
                Cryptographic QR verification for student IDs and transcripts, immutable audit trails, and DPDP Act 2023 governance.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild size="sm" variant="ghost" className="px-0">
                <Link href="/privacy">Read Privacy Notice &amp; Data Rights &rarr;</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl border-t border-border pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{platform.platformName}</span>
        <div className="flex gap-4">
          <Link href="/privacy" className="hover:underline">Privacy &amp; DPDP Act 2023</Link>
          <Link href="/universities/register" className="hover:underline">Onboard Institution</Link>
          <Link href="/login" className="hover:underline">Sign In</Link>
        </div>
      </footer>
    </div>
  );
}
