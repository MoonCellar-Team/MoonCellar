export const getCorsOrigins = () => [
  ...(process.env.LOCAL_CONNECTION?.split(",") || []),
  ...(process.env.CORS_ORIGIN?.split(",") || []),
  "https://mooncellar.space",
];
