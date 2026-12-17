import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const UPSTREAM_TIMEOUT_MS = 10_000;

const MISSING_UPSTREAM_STATUSES = new Set([403, 404, 410]);

const ALLOWED_HOSTNAME_PATTERNS = [
  /^s3\.regru\.cloud$/,
  /^mooncellar-[^.]+\.s3\.regru\.cloud$/,
  /^[^.]+\.sfo3\.cdn\.digitaloceanspaces\.com$/,
  /^[^.]+\.sfo3\.digitaloceanspaces\.com$/,
  /^cdn\.mooncellar\.space$/,
  /^images\.igdb\.com$/,
];

const isAllowedHostname = (hostname: string) =>
  ALLOWED_HOSTNAME_PATTERNS.some((pattern) => pattern.test(hostname));

export async function GET(request: NextRequest) {
  const targetUrl = request.nextUrl.searchParams.get("url");

  if (!targetUrl) {
    return NextResponse.json({ message: "Missing url" }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return NextResponse.json({ message: "Invalid url" }, { status: 400 });
  }

  if (
    parsedUrl.protocol !== "https:" ||
    !isAllowedHostname(parsedUrl.hostname)
  ) {
    return NextResponse.json({ message: "Host not allowed" }, { status: 403 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(parsedUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return NextResponse.json(
      { message: "Failed to fetch image" },
      { status: 502 }
    );
  }

  if (MISSING_UPSTREAM_STATUSES.has(upstreamResponse.status)) {
    await upstreamResponse.body?.cancel();
    return NextResponse.json({ message: "Image not found" }, { status: 404 });
  }

  if (!upstreamResponse.ok || !upstreamResponse.body) {
    await upstreamResponse.body?.cancel();
    return NextResponse.json(
      { message: "Failed to fetch image" },
      { status: 502 }
    );
  }

  const contentType = upstreamResponse.headers.get("content-type");
  if (!contentType || !contentType.startsWith("image/")) {
    await upstreamResponse.body.cancel();
    return NextResponse.json({ message: "Not an image" }, { status: 502 });
  }

  return new NextResponse(upstreamResponse.body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
