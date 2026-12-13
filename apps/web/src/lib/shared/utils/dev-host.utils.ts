export const DEV_HOST_PREFIX = "dev.";

export const isDevHost = (host: string | null | undefined): boolean =>
  !!host && host.split(":")[0].startsWith(DEV_HOST_PREFIX);
