import { createHash, timingSafeEqual } from "node:crypto";

export const dynamic = "force-dynamic";

type CacheStats = {
  cache: Map<unknown, unknown>;
  totalSize: number;
  maxSize: number;
};

const digest = (value: string) => createHash("sha256").update(value).digest();

const isAuthorized = (header: string | null) => {
  const token = process.env.METRICS_TOKEN;
  if (!token || !header) return false;
  return timingSafeEqual(digest(header), digest(`Bearer ${token}`));
};

const metric = (
  name: string,
  help: string,
  type: string,
  value: number
): string => {
  const safe = Number.isFinite(value) ? value : 0;
  return `# HELP ${name} ${help}\n# TYPE ${name} ${type}\n${name} ${safe}\n`;
};

const labeledMetric = (
  name: string,
  labels: Record<string, string>,
  value: number
): string => {
  const rendered = Object.entries(labels)
    .map(([key, label]) => `${key}="${label}"`)
    .join(",");
  const safe = Number.isFinite(value) ? value : 0;
  return `${name}{${rendered}} ${safe}\n`;
};

export async function GET(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor && !isAuthorized(request.headers.get("authorization"))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const memory = process.memoryUsage();
  const cpu = process.cpuUsage();
  const cache = (
    globalThis as typeof globalThis & { __mooncellarCache?: CacheStats }
  ).__mooncellarCache;

  let body = "";
  body += metric(
    "mooncellar_web_process_resident_memory_bytes",
    "Resident memory of the Next.js server process.",
    "gauge",
    memory.rss
  );
  body += metric(
    "mooncellar_web_process_heap_used_bytes",
    "JavaScript heap used by the Next.js server process.",
    "gauge",
    memory.heapUsed
  );
  body += metric(
    "mooncellar_web_process_uptime_seconds",
    "Seconds since the Next.js server process started.",
    "counter",
    process.uptime()
  );
  body +=
    "# HELP mooncellar_web_process_cpu_seconds_total CPU time used by the Next.js server process.\n" +
    "# TYPE mooncellar_web_process_cpu_seconds_total counter\n";
  body += labeledMetric(
    "mooncellar_web_process_cpu_seconds_total",
    { mode: "user" },
    cpu.user / 1e6
  );
  body += labeledMetric(
    "mooncellar_web_process_cpu_seconds_total",
    { mode: "system" },
    cpu.system / 1e6
  );

  if (cache) {
    body += metric(
      "mooncellar_web_isr_cache_entries",
      "Entries held by the in-memory ISR cache.",
      "gauge",
      cache.cache.size
    );
    body += metric(
      "mooncellar_web_isr_cache_bytes",
      "Estimated bytes held by the in-memory ISR cache.",
      "gauge",
      cache.totalSize
    );
    body += metric(
      "mooncellar_web_isr_cache_max_bytes",
      "Budget of the in-memory ISR cache.",
      "gauge",
      cache.maxSize
    );
  }

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
