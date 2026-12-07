import Link from "next/link";
import { Building2, ArrowRight, PlusCircle, Search } from "lucide-react";
import { UniversityStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/platform";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function UniversitiesDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim() || "";

  const [platform, universities] = await Promise.all([
    getPlatformSettings(),
    prisma.university.findMany({
      where: {
        status: UniversityStatus.ACTIVE,
        deletedAt: null,
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { shortName: { contains: query, mode: "insensitive" } },
                { code: { contains: query, mode: "insensitive" } },
                { city: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-slate-100 dark:from-[#070a11] dark:to-[#0d1424] p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-primary">{platform.platformName}</p>
            <h1 className="text-2xl font-bold tracking-tight mt-1">Select Your University Portal</h1>
            <p className="text-sm text-muted-foreground">
              Choose an active institution or launch your university-specific login portal
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/login">Sign In</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/universities/register">
                <PlusCircle className="h-4 w-4 mr-1.5" /> Register University
              </Link>
            </Button>
          </div>
        </div>

        <form className="flex gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
            <input
              name="q"
              defaultValue={query}
              placeholder="Search by university name, code, or city..."
              className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm"
            />
          </div>
          <Button type="submit">Find</Button>
        </form>

        {universities.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <Building2 className="h-10 w-10 mx-auto text-muted-foreground" />
              <h2 className="text-lg font-semibold">No Active Universities Registered Yet</h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                The platform is ready for your institution. Submit a university onboarding request and have the Platform
                Super Admin approve it to create your dedicated environment.
              </p>
              <Button asChild>
                <Link href="/universities/register">Register First University</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {universities.map((u) => (
              <Card key={u.id} className="flex flex-col justify-between hover:border-primary/50 transition-colors">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    {u.logoUrl ? (
                      <img src={u.logoUrl} alt={u.name} className="h-11 w-11 rounded-xl border object-cover bg-white p-0.5" />
                    ) : (
                      <div
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-white font-bold text-sm"
                        style={{ backgroundColor: u.primaryColor }}
                      >
                        {u.shortName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <Badge variant="outline" className="font-mono">
                      {u.code}
                    </Badge>
                  </div>
                  <CardTitle className="text-base mt-3">{u.name}</CardTitle>
                  <CardDescription>
                    {u.city}, {u.state} • {u.accreditation}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex gap-2">
                  <Button asChild size="sm" className="flex-1">
                    <Link href={`/u/${encodeURIComponent(u.slug)}/login`}>
                      Portal Login <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/apply?uni=${encodeURIComponent(u.code)}`}>Apply</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
