import { PinoLogger } from "nestjs-pino";

export function runInCronLogContext<T>(
  pino: PinoLogger,
  cron: string,
  fn: () => Promise<T>
): Promise<T> {
  return pino.runInContext(() => fn(), { bindings: { job: "cron", cron } });
}
