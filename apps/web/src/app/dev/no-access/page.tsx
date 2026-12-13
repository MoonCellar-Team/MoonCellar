import { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { jwtDecode } from "jwt-decode";
import { ACCESS_TOKEN } from "@/src/lib/shared/constants";
import { StatusNoAccessPage } from "@/src/lib/pages/StatusNoAccessPage";
import { isDevHost } from "@/src/lib/shared/utils/dev-host.utils";
import { type IStatusViewer } from "@/src/lib/widgets/status/StatusShell";

export const metadata: Metadata = {
  title: "No access",
  robots: { index: false, follow: false },
};

export default async function DevNoAccessRoute() {
  if (!isDevHost((await headers()).get("host"))) notFound();

  const token = (await cookies()).get(ACCESS_TOKEN)?.value;

  if (!token) redirect("/dev/login");

  const { id, userName } = jwtDecode<IStatusViewer>(token);

  return (
    <StatusNoAccessPage
      viewer={{ id, userName }}
      signInPath="/dev/login"
      description={
        <>
          The developer server is open to MoonCellar admins. You are signed in
          as <strong>{userName}</strong>.
        </>
      }
    />
  );
}
