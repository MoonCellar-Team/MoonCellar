import { ReactNode } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ACCESS_TOKEN, REFRESH_TOKEN } from "@/src/lib/shared/constants";
import { isAdminAccessAllowed } from "@/src/lib/shared/utils/admin-access.utils";

export default async function StreamLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const hasRefreshToken = cookieStore.has(REFRESH_TOKEN);

  if (!cookieStore.has(ACCESS_TOKEN) && !hasRefreshToken) {
    notFound();
  }

  if (!(await isAdminAccessAllowed(cookieStore.toString(), hasRefreshToken))) {
    notFound();
  }

  return children;
}
