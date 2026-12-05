import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_TOKEN, REFRESH_TOKEN } from "@/src/lib/shared/constants";
import { isAdminToken } from "@/src/lib/shared/utils/token.utils";

const NOT_FOUND_PATH = "/404";

export const proxy = (request: NextRequest) => {
  const accessToken = request.cookies.get(ACCESS_TOKEN)?.value;
  const hasRefreshToken = request.cookies.has(REFRESH_TOKEN);

  const isAllowed = accessToken ? isAdminToken(accessToken) : hasRefreshToken;

  return isAllowed
    ? NextResponse.next()
    : NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
};

export const config = {
  matcher: ["/admin/:path*", "/stream/:path*"],
};
