import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import {
  PresenceHeartbeatRequestDto,
  PresenceResponseDto,
} from "../../shared/zod/dto/presence.dto";
import {
  GameTokenGuard,
  type IGameAuthorizedRequest,
} from "./game-token.guard";
import { PresenceService } from "./presence.service";

@ApiTags("Presence")
@Controller("presence")
export class PresenceController {
  constructor(private readonly presence: PresenceService) {}

  @Post("heartbeat")
  @UseGuards(GameTokenGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Report or refresh the game currently played by the device user",
  })
  @ApiOkResponse({ type: PresenceResponseDto })
  @HttpCode(HttpStatus.OK)
  heartbeat(
    @Req() request: IGameAuthorizedRequest,
    @Body() dto: PresenceHeartbeatRequestDto
  ) {
    return this.presence.heartbeat(request.gameAccount.id, dto);
  }

  @Delete()
  @UseGuards(GameTokenGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Clear the currently playing status for the device user",
  })
  @ApiNoContentResponse()
  @HttpCode(HttpStatus.NO_CONTENT)
  clear(@Req() request: IGameAuthorizedRequest) {
    this.presence.clear(request.gameAccount.id);
  }

  @Get(":userId")
  @ApiOperation({ summary: "Get the currently playing status of a user" })
  @ApiOkResponse({ type: PresenceResponseDto })
  async getByUserId(@Param("userId") userId: string) {
    return { nowPlaying: await this.presence.resolveForUser(userId) };
  }
}
