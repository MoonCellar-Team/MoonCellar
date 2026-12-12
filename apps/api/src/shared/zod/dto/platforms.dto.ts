import { createZodDto } from "nestjs-zod";
import { PlatformOptionSchema, PlatformSchema } from "@mooncellar/schemas";

export class PlatformResponseDto extends createZodDto(PlatformSchema) {}
export class PlatformOptionResponseDto extends createZodDto(
  PlatformOptionSchema
) {}
