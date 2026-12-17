import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const UPSTREAM_TIMEOUT_MS = 10_000;

const MISSING_UPSTREAM_STATUSES = new Set([403, 404, 410]);

const DECOMMISSIONED_HOSTNAME_PATTERNS = [
  /^s3\.regru\.cloud$/,
  /^mooncellar-[^.]+\.s3\.regru\.cloud$/,
];

const ALLOWED_HOSTNAME_PATTERNS = [
  /^[^.]+\.sfo3\.cdn\.digitaloceanspaces\.com$/,
  /^[^.]+\.sfo3\.digitaloceanspaces\.com$/,
  /^cdn\.mooncellar\.space$/,
  /^images\.igdb\.com$/,
];

const GENERIC_BINARY_CONTENT_TYPES = new Set([
  "",
  "application/octet-stream",
  "binary/octet-stream",
]);

const SNIFF_BYTES_LENGTH = 12;

const isDecommissionedHostname = (hostname: string) =>
  DECOMMISSIONED_HOSTNAME_PATTERNS.some((pattern) => pattern.test(hostname));

const isAllowedHostname = (hostname: string) =>
  ALLOWED_HOSTNAME_PATTERNS.some((pattern) => pattern.test(hostname));

const matchesBytes = (bytes: Uint8Array, offset: number, expected: number[]) =>
  bytes.length >= offset + expected.length &&
  expected.every((value, index) => bytes[offset + index] === value);

const detectImageContentType = (bytes: Uint8Array): string | null => {
  if (matchesBytes(bytes, 0, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  if (
    matchesBytes(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return "image/png";
  }
  if (
    matchesBytes(bytes, 0, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
    matchesBytes(bytes, 0, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  ) {
    return "image/gif";
  }
  if (
    matchesBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
    matchesBytes(bytes, 8, [0x57, 0x45, 0x42, 0x50])
  ) {
    return "image/webp";
  }
  if (
    matchesBytes(bytes, 4, [0x66, 0x74, 0x79, 0x70]) &&
    (matchesBytes(bytes, 8, [0x61, 0x76, 0x69, 0x66]) ||
      matchesBytes(bytes, 8, [0x61, 0x76, 0x69, 0x73]))
  ) {
    return "image/avif";
  }
  if (matchesBytes(bytes, 0, [0x42, 0x4d])) {
    return "image/bmp";
  }
  if (matchesBytes(bytes, 0, [0x00, 0x00, 0x01, 0x00])) {
    return "image/x-icon";
  }
  return null;
};

const sniffImageStream = async (
  body: ReadableStream<Uint8Array>
): Promise<{
  contentType: string;
  stream: ReadableStream<Uint8Array>;
} | null> => {
  const reader = body.getReader();
  const bufferedChunks: Uint8Array[] = [];
  let bufferedLength = 0;
  let streamDone = false;

  try {
    while (bufferedLength < SNIFF_BYTES_LENGTH) {
      const { done, value } = await reader.read();
      if (done) {
        streamDone = true;
        break;
      }
      if (value && value.byteLength > 0) {
        bufferedChunks.push(value);
        bufferedLength += value.byteLength;
      }
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  }

  const headerBytes = new Uint8Array(
    Math.min(bufferedLength, SNIFF_BYTES_LENGTH)
  );
  let offset = 0;
  for (const chunk of bufferedChunks) {
    const slice = chunk.subarray(0, headerBytes.length - offset);
    headerBytes.set(slice, offset);
    offset += slice.length;
    if (offset >= headerBytes.length) break;
  }

  const detectedContentType = detectImageContentType(headerBytes);
  if (!detectedContentType) {
    await reader.cancel().catch(() => undefined);
    return null;
  }

  let prefixIndex = 0;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (prefixIndex < bufferedChunks.length) {
        controller.enqueue(bufferedChunks[prefixIndex++]);
        return;
      }
      if (streamDone) {
        controller.close();
        return;
      }
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          streamDone = true;
          controller.close();
          return;
        }
        if (value && value.byteLength > 0) {
          controller.enqueue(value);
          return;
        }
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  return { contentType: detectedContentType, stream };
};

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

  if (parsedUrl.protocol !== "https:") {
    return NextResponse.json({ message: "Host not allowed" }, { status: 403 });
  }

  if (isDecommissionedHostname(parsedUrl.hostname)) {
    return NextResponse.json(
      { message: "Image host retired" },
      {
        status: 410,
        headers: {
          "Cache-Control": "public, max-age=86400, s-maxage=86400",
        },
      }
    );
  }

  if (!isAllowedHostname(parsedUrl.hostname)) {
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

  const rawContentType = upstreamResponse.headers.get("content-type") ?? "";
  const normalizedContentType = rawContentType
    .split(";")[0]
    .trim()
    .toLowerCase();

  let responseContentType: string;
  let responseBody: ReadableStream<Uint8Array>;

  if (normalizedContentType.startsWith("image/")) {
    responseContentType = rawContentType;
    responseBody = upstreamResponse.body;
  } else if (GENERIC_BINARY_CONTENT_TYPES.has(normalizedContentType)) {
    const sniffed = await sniffImageStream(upstreamResponse.body);
    if (!sniffed) {
      return NextResponse.json({ message: "Not an image" }, { status: 502 });
    }
    responseContentType = sniffed.contentType;
    responseBody = sniffed.stream;
  } else {
    await upstreamResponse.body.cancel();
    return NextResponse.json({ message: "Not an image" }, { status: 502 });
  }

  return new NextResponse(responseBody, {
    headers: {
      "Content-Type": responseContentType,
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
