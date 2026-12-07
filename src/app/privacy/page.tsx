import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getPlatformSettings } from "@/lib/platform";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function PrivacyPolicyPage() {
  const platform = await getPlatformSettings();

  return (
    <div className="min-h-screen bg-background p-6 sm:p-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <ShieldCheck className="h-5 w-5 text-emerald-600" /> Data Protection &amp; Privacy Notice (DPDP Act, 2023)
            </CardTitle>
            <CardDescription>
              {platform.platformName} • Policy Version {platform.privacyPolicyVersion}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p className="text-foreground">{platform.dpdpNoticeText}</p>
            <div className="space-y-2">
              <h2 className="font-semibold text-foreground">1. Purpose &amp; Data Minimization</h2>
              <p>
                Only necessary academic, identity, guardian contact, attendance, examination, and fee records are
                processed inside each university&apos;s isolated tenant environment.
              </p>
              <h2 className="font-semibold text-foreground">2. Multi-University Isolation</h2>
              <p>
                University A cannot query, inspect, or export records belonging to University B. Platform Super Admin
                access to tenant records requires explicit, reason-logged, time-boxed Support Access Authorization.
              </p>
              <h2 className="font-semibold text-foreground">3. Consent, Retention &amp; Erasure Rights</h2>
              <p>
                Students, parents, and staff can request data export, correction, or erasure/archival through their
                Profile &amp; Data Privacy panel in accordance with institutional retention mandates.
              </p>
            </div>
            <div className="pt-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/login">Back to Sign In</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
