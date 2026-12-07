import Link from "next/link";
import { notFound } from "next/navigation";
import { UniversityStatus } from "@prisma/client";
import { getActiveUniversityByCode, getPlatformSettings } from "@/lib/platform";
import { UniversityLoginForm } from "@/components/auth/university-login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function UniversitySpecificLoginPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const [platform, uni] = await Promise.all([
    getPlatformSettings(),
    getActiveUniversityByCode(decodeURIComponent(code)),
  ]);

  if (!uni) {
    notFound();
  }

  if (uni.status !== UniversityStatus.ACTIVE) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>{uni.name}</CardTitle>
            <CardDescription>
              University Code <span className="font-mono">{uni.code}</span> is currently{" "}
              <span className="font-semibold">{uni.status}</span>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>
              {uni.status === "PENDING"
                ? "This institution is awaiting Platform Super Admin approval before its portal is activated."
                : "Access to this university portal has been temporarily restricted by platform governance."}
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link href="/login">Return to Platform Portal</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <UniversityLoginForm
      platformName={platform.platformName}
      platformLogoUrl={platform.logoUrl}
      lockedUniversity={uni}
      hasSuperAdmin={true}
    />
  );
}
