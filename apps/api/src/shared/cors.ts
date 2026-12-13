export const getCorsOrigins = () => [
  ...(process.env.LOCAL_CONNECTION?.split(",") || []),
  ...(process.env.EXTRA_CORS_ORIGINS?.split(",").filter(Boolean) || []),
  "https://mooncellar.space",
  "https://status.mooncellar.space",
];
