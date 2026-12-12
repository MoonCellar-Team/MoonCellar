import { Controller, Get, Header } from "@nestjs/common";
import { ApiCreatedResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PlatformsService } from "../services/platforms.service";
import {
  PlatformOptionResponseDto,
  PlatformResponseDto,
} from "../../../shared/zod/dto/platforms.dto";

const PLATFORM_OPTIONS_CACHE_CONTROL =
  "public, max-age=3600, stale-while-revalidate=86400";

@ApiTags("Platforms")
@Controller("platforms")
export class PlatformsController {
  constructor(private readonly platforms: PlatformsService) {}

  @Get("/")
  @ApiOperation({ summary: "Get platforms" })
  @ApiCreatedResponse({ type: PlatformResponseDto })
  async getPlatforms() {
    return this.platforms.getPlatforms();
  }

  @Get("/options")
  @Header("Cache-Control", PLATFORM_OPTIONS_CACHE_CONTROL)
  @ApiOperation({ summary: "Get platform names and slugs" })
  @ApiCreatedResponse({ type: PlatformOptionResponseDto, isArray: true })
  async getPlatformOptions() {
    return this.platforms.getPlatformOptions();
  }
}
