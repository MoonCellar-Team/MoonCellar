import { createZodDto } from "nestjs-zod";
import {
  PresenceHeartbeatRequestSchema,
  PresenceResponseSchema,
} from "@mooncellar/schemas";

export class PresenceHeartbeatRequestDto extends createZodDto(
  PresenceHeartbeatRequestSchema
) {}
export class PresenceResponseDto extends createZodDto(PresenceResponseSchema) {}
