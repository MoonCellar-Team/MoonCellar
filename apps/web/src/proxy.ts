import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_TOKEN, REFRESH_TOKEN } from "@/src/lib/shared/constants";
import { getAdminAccessStatus } from "@/src/lib/shared/utils/admin-access.utils";
import { isDevHost } from "@/src/lib/shared/utils/dev-host.utils";
import { isAdminToken } from "@/src/lib/shared/utils/token.utils";

const NOT_FOUND_PATH = "/404";

const DEV_SEGMENT = "/dev";
const DEV_SIGN_IN_PATH = "/dev/login";
const DEV_NO_ACCESS_PATH = "/dev/no-access";

const isAdminPath = (pathname: string) =>
  pathname.startsWith("/admin") || pathname.startsWith("/stream");

const getDevSignInPath = (request: NextRequest) =>
  `${DEV_SIGN_IN_PATH}?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;

const getDevGateResponse = async (request: NextRequest) => {
  const { pathname } = request.nextUrl;

  if (pathname === DEV_SIGN_IN_PATH || pathname === DEV_NO_ACCESS_PATH) {
    return NextResponse.next();
  }

  if (
    !request.cookies.has(ACCESS_TOKEN) &&
    !request.cookies.has(REFRESH_TOKEN)
  ) {
    return NextResponse.redirect(
      new URL(getDevSignInPath(request), request.url)
    );
  }

  const status = await getAdminAccessStatus(
    request.headers.get("cookie") ?? ""
  );

  if (status === 200) return NextResponse.next();

  if (status === 403) {
    return NextResponse.rewrite(new URL(DEV_NO_ACCESS_PATH, request.url));
  }

  if (status === 401) {
    return NextResponse.rewrite(
      new URL(getDevSignInPath(request), request.url)
    );
  }

  return new NextResponse(
    "The developer server cannot be reached right now. Try again in a minute.",
    { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } }
  );
};

export const proxy = async (request: NextRequest) => {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host") ?? "";

  if (isDevHost(host)) return getDevGateResponse(request);

  if (pathname === DEV_SEGMENT || pathname.startsWith(`${DEV_SEGMENT}/`)) {
    return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
  }

  if (!isAdminPath(pathname)) return NextResponse.next();

  const accessToken = request.cookies.get(ACCESS_TOKEN)?.value;
  const hasRefreshToken = request.cookies.has(REFRESH_TOKEN);

  const isAllowed = accessToken ? isAdminToken(accessToken) : hasRefreshToken;

  return isAllowed
    ? NextResponse.next()
    : NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
};

export const config = {
  matcher: [
    "/admin/:path*",
    "/stream/:path*",
    "/((?!_next/|images/|img/|api/|metrics$|.*\\..*).*)",
  ],
};
