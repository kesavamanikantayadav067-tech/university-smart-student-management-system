import Link from "next/link";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function SessionExpiredPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  const loginHref = callbackUrl ? `/login?force=1&callbackUrl=${encodeURIComponent(callbackUrl)}` : "/login?force=1";

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-md w-full shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-amber-600" /> Session Expired or Sign-In Required
          </CardTitle>
          <CardDescription>
            For institutional security, your authenticated session has expired or has not started.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button asChild className="flex-1">
            <Link href={loginHref}>Sign In Again</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/universities">Select University</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
