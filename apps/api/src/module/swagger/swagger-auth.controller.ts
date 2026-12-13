import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { RolesEnum } from "@mooncellar/schemas";
import * as bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import type { Model } from "mongoose";
import { User } from "../user/schemas/user.schema";

const CACHE_MS = 60_000;
const CACHE_SIZE = 64;
const DUMMY_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const decodeBasic = (header: string) => {
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "basic" || !token) return null;

  const decoded = Buffer.from(token, "base64").toString("utf8");
  const separator = decoded.indexOf(":");
  if (separator < 0) return null;

  return {
    email: decoded.slice(0, separator).trim().toLowerCase(),
    password: decoded.slice(separator + 1),
  };
};

@Controller("swagger-auth")
export class SwaggerAuthController {
  private readonly verified = new Map<string, number>();

  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  @Get()
  @HttpCode(204)
  async check(@Headers("authorization") header = "") {
    const credentials = decodeBasic(header);
    if (!credentials) {
      throw new UnauthorizedException(
        "The API documentation is open to MoonCellar admins only"
      );
    }

    const key = createHash("sha256").update(header).digest("hex");
    const cachedUntil = this.verified.get(key);
    if (cachedUntil && cachedUntil > Date.now()) return;

    const user = await this.users.findOne({ email: credentials.email });
    const matched = await bcrypt.compare(
      credentials.password,
      user?.password ?? DUMMY_HASH
    );

    if (!user || !matched) {
      throw new UnauthorizedException(
        "The API documentation is open to MoonCellar admins only"
      );
    }

    if (!user.roles?.includes(RolesEnum.ADMIN)) {
      throw new ForbiddenException("This action needs the admin role");
    }

    if (this.verified.size >= CACHE_SIZE) this.verified.clear();
    this.verified.set(key, Date.now() + CACHE_MS);
  }
}
