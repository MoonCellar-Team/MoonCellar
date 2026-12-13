import { dirname, join } from "path";

export const rootDir = join(dirname(process.argv[1]), "..");

const AUTH_COOKIE_PREFIX = process.env.AUTH_COOKIE_PREFIX ?? "";

export const ACCESS_TOKEN = `${AUTH_COOKIE_PREFIX}accessMoonToken`;
export const REFRESH_TOKEN = `${AUTH_COOKIE_PREFIX}refreshMoonToken`;

export const accessExpire = 7 * 24 * 60 * 60 * 1000;
export const refreshExpire = 30 * 24 * 60 * 60 * 1000;

export const CORS_MAX_AGE_SECONDS = 7200;

export const RA_MAIN_USER_NAME = "alexgrist14";

export const FRONT_URL = process.env.FRONT_URL || "https://mooncellar.space";
export const INDEXNOW_KEY =
  process.env.INDEXNOW_KEY || "74a6b85cd7164d77a0cccb5baae3d563";

export const mimeToExt = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/json": "json",
  "video/mp4": "mp4",
  "audio/mpeg": "mp3",
};

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const WEEK = 7 * DAY;
