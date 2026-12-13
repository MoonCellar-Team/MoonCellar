import { Suspense } from "react";
import { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { REFRESH_TOKEN } from "@/src/lib/shared/constants";
import { StatusLoginPage } from "@/src/lib/pages/StatusLoginPage";
import { getAdminAccessStatus } from "@/src/lib/shared/utils/admin-access.utils";
import { isDevHost } from "@/src/lib/shared/utils/dev-host.utils";
import { isSafeStatusPath } from "@/src/lib/shared/utils/status-path.utils";
import { StatusGate } from "@/src/lib/widgets/status/StatusGate";

export const metadata: Metadata = {
  title: "Sign in to dev",
  robots: { index: false, follow: false },
};

export default async function DevLoginRoute({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (!isDevHost((await headers()).get("host"))) notFound();

  const cookieStore = await cookies();
  const status = await getAdminAccessStatus(cookieStore.toString());
  const { next } = await searchParams;

  if (status === 200) redirect(isSafeStatusPath(next) ? next : "/");

  if (status === 401 && cookieStore.has(REFRESH_TOKEN)) {
    return <StatusGate state="expired" signInPath="/dev/login" />;
  }

  return (
    <Suspense>
      <StatusLoginPage
        title="Sign in to the dev site"
        hint="The MoonCellar developer server is open to MoonCellar admins."
      />
    </Suspense>
  );
}
