import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import mongoose from "mongoose";
import { GameMatcherService } from "../matching/game-matcher.service";
import {
  AddGameDto,
  FindGameImagesDto,
  FindGameImagesResponseDto,
  ImportGameImageDto,
  PossibleDuplicatesResponseDto,
  GameAiDraftDto,
  GameAiDraftRunDto,
  GameResponseDto,
  GetGameResponseDto,
  GetGamesByIdsDto,
  GetGamesDto,
  GetGamesResponseDto,
  GetGameSlugsDto,
  GetUpcomingCalendarDto,
  GetUpcomingDayGamesDto,
  GetUpcomingReleasesDto,
  GetWishlistUpcomingReleasesDto,
  GetGameSlugsResponseDto,
  GetRandomGameSlugResponseDto,
  GetRelatedGamesResponseDto,
  UpdateGameDto,
} from "../../../shared/zod/dto/games.dto";
import {
  GetGameFollowingsStatusRequestDto,
  GetGameFollowingsStatusResponseDto,
} from "../../../shared/zod/dto/game-followings-status.dto";
import {
  GetGamesStatsRequestDto,
  GetGameStatsResponseDto,
  GetGamesStatsResponseDto,
} from "../../../shared/zod/dto/game-stats.dto";
import { GetGameCommunityResponseDto } from "../../../shared/zod/dto/game-community.dto";
import { GamesService } from "../services/games.service";
import { GameAiDraftService } from "../services/game-ai-draft.service";
import { FileInterceptor } from "@nestjs/platform-express";
import { RolesGuard } from "../../roles/roles.guard";
import { Roles } from "../../roles/roles.decorator";
import { RolesEnum } from "@mooncellar/schemas";
import { UserIdGuard } from "../../auth/user.guard";
import { CacheInterceptor, CacheTTL } from "@nestjs/cache-manager";
import { HOUR, MINUTE } from "../../../shared/constants";
import { ADULT_CONSENT_HEADER } from "../../../shared/adult-consent";

const HUB_COUNTS_CACHE_CONTROL = "private, max-age=600";

const cacheHubCounts = (res: Response) => {
  res.setHeader("Cache-Control", HUB_COUNTS_CACHE_CONTROL);
  res.vary(ADULT_CONSENT_HEADER);
};

@ApiTags("Games")
@Controller("games")
export class GamesController {
  constructor(
    private readonly games: GamesService,
    private readonly gameAiDraft: GameAiDraftService,
    private readonly gameMatcher: GameMatcherService
  ) {}

  @Get("/:gameId/followings-status")
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), UserIdGuard)
  @ApiOperation({ summary: "Get followings status for a game" })
  @ApiCreatedResponse({ type: GetGameFollowingsStatusResponseDto })
  async getFollowingsStatus(
    @Param("gameId") gameId: string,
    @Query() dto: GetGameFollowingsStatusRequestDto
  ) {
    return this.games.getFollowingsStatus(gameId, dto);
  }

  @Get("/stats")
  @ApiOperation({ summary: "Get playthrough stats for games" })
  @ApiCreatedResponse({ type: GetGamesStatsResponseDto })
  async getGamesStats(@Query() dto: GetGamesStatsRequestDto) {
    return this.games.getGamesStats(dto.gameIds);
  }

  @Get("/:gameId/stats")
  @ApiOperation({ summary: "Get playthrough stats for a game" })
  @ApiCreatedResponse({ type: GetGameStatsResponseDto })
  async getGameStats(@Param("gameId") gameId: string) {
    return this.games.getGameStats(gameId);
  }

  @Get("/:gameId/community")
  @ApiOperation({
    summary:
      "Get the community record of a game: logged playtime and the games its accounts tracked too",
  })
  @ApiCreatedResponse({ type: GetGameCommunityResponseDto })
  async getGameCommunity(@Param("gameId") gameId: string) {
    return this.games.getGameCommunity(gameId);
  }

  @Get("/by-id/:id")
  @ApiOperation({ summary: "Get game by ID" })
  @ApiCreatedResponse({ type: GetGameResponseDto })
  async getGameById(
    @Param("id") id: string,
    @Query("_id") queryId?: string
  ) {
    return this.games.getGameById({ _id: queryId?.trim() || id.trim() });
  }

  @Get("/by-ids")
  @ApiOperation({ summary: "Get games" })
  @ApiCreatedResponse({ type: GetGamesResponseDto })
  async getGameByIds(@Query() dto: GetGamesByIdsDto) {
    return this.games.getGamesByIds(dto);
  }

  @Post("/by-ids")
  @ApiOperation({
    summary:
      "Get games by ids, optionally fuzzy-filtered by name within those ids. Use this instead of the GET variant when the id list is too long for a query string",
  })
  @ApiCreatedResponse({ type: GetGamesResponseDto })
  async getGameByIdsPost(@Body() dto: GetGamesByIdsDto) {
    return this.games.getGamesByIds(dto);
  }

  @Get("/by-slug/:slug")
  @ApiOperation({ summary: "Get game by slug" })
  @ApiCreatedResponse({ type: GetGameResponseDto })
  async getGameBySlug(
    @Param("slug") slug: string,
    @Query("slug") querySlug?: string
  ) {
    return this.games.getGameBySlug({ slug: querySlug?.trim() || slug.trim() });
  }

  @Get("/:gameId/related")
  @Header(
    "Cache-Control",
    "public, max-age=60, s-maxage=600, stale-while-revalidate=600"
  )
  @ApiOperation({ summary: "Get related games grouped by relation" })
  @ApiCreatedResponse({ type: GetRelatedGamesResponseDto })
  async getRelatedGames(@Param("gameId") gameId: string) {
    return this.games.getRelatedGames(gameId);
  }

  @Get("/top-rated-random")
  @UseInterceptors(CacheInterceptor)
  @CacheTTL(15 * MINUTE)
  @ApiOperation({ summary: "Get 3 random top rated games" })
  @ApiCreatedResponse({ type: GetGamesResponseDto })
  async getTopRatedRandomGames() {
    return this.games.getTopRatedRandomGames();
  }

  @Get("/count-by-genre")
  @ApiOperation({ summary: "Get total games count grouped by genre" })
  @ApiCreatedResponse({
    description: "Array of objects with genre and count",
    schema: {
      type: "array",
      items: {
        type: "object",
        properties: {
          genre: { type: "string" },
          count: { type: "number" },
        },
      },
    },
  })
  async getTotalGamesCountByGenre(@Res({ passthrough: true }) res: Response) {
    const counts = await this.games.getTotalGamesCountByGenre();

    cacheHubCounts(res);

    return counts;
  }

  @Get("/count-by-platform")
  @ApiOperation({ summary: "Get total games count grouped by platform" })
  @ApiCreatedResponse({
    description: "Array of objects with platform slug and count",
    schema: {
      type: "array",
      items: {
        type: "object",
        properties: {
          platform: { type: "string" },
          count: { type: "number" },
        },
      },
    },
  })
  async getTotalGamesCountByPlatform(
    @Res({ passthrough: true }) res: Response
  ) {
    const counts = await this.games.getTotalGamesCountByPlatform();

    cacheHubCounts(res);

    return counts;
  }

  @Get("/count-by-theme")
  @ApiOperation({
    summary: "Get total games count grouped by leading theme",
  })
  @ApiCreatedResponse({
    description:
      "Array of objects with theme and count, counting each game under its first theme only",
    schema: {
      type: "array",
      items: {
        type: "object",
        properties: {
          theme: { type: "string" },
          count: { type: "number" },
        },
      },
    },
  })
  async getTotalGamesCountByTheme(@Res({ passthrough: true }) res: Response) {
    const counts = await this.games.getTotalGamesCountByTheme();

    cacheHubCounts(res);

    return counts;
  }

  @Get("/upcoming")
  @UseInterceptors(CacheInterceptor)
  @CacheTTL(HOUR)
  @ApiOperation({ summary: "Get upcoming releases grouped by quarter" })
  @ApiCreatedResponse({
    description: "Array of quarter groups with games",
    schema: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          year: { type: "number" },
          quarter: { type: "number" },
          games: { type: "array", items: { type: "object" } },
        },
      },
    },
  })
  @ApiQuery({
    name: "perQuarter",
    required: false,
    description: "Most anticipated games to keep in each quarter",
  })
  @ApiQuery({
    name: "includeCancelled",
    required: false,
    description: "Keep cancelled games in their quarters",
  })
  @ApiQuery({
    name: "months",
    required: false,
    description: "Keep only releases within this many months from now",
  })
  @ApiQuery({
    name: "fromMonth",
    required: false,
    description:
      "Start the window this many months before the current month; months then counts from that start",
  })
  async getUpcomingReleases(@Query() dto: GetUpcomingReleasesDto) {
    return this.games.getUpcomingReleases(
      dto.perQuarter,
      dto.includeCancelled,
      dto.months,
      dto.fromMonth
    );
  }

  @Get("/upcoming/calendar")
  @UseInterceptors(CacheInterceptor)
  @CacheTTL(HOUR)
  @ApiOperation({
    summary: "Count the upcoming releases of every day in the window",
    description:
      "Returns one entry per day that has a release with an exact date, with its game count and up to three covers, plus the cancelled games of the window. The games of a single day come from GET /games/upcoming/day.",
  })
  @ApiOkResponse({
    description: "Per-day counts and the cancelled games of the window",
    schema: {
      type: "object",
      properties: {
        days: {
          type: "array",
          items: {
            type: "object",
            properties: {
              date: { type: "string" },
              count: { type: "number" },
              covers: { type: "array", items: { type: "string" } },
            },
          },
        },
        cancelled: { type: "array", items: { type: "object" } },
      },
    },
  })
  @ApiQuery({
    name: "months",
    required: false,
    description: "End the window this many months from now",
  })
  @ApiQuery({
    name: "fromMonth",
    required: false,
    description:
      "Start the window this many months before the current month; months then counts from that start",
  })
  async getUpcomingCalendar(@Query() dto: GetUpcomingCalendarDto) {
    return this.games.getUpcomingCalendar(dto.months, dto.fromMonth);
  }

  @Get("/upcoming/day")
  @UseInterceptors(CacheInterceptor)
  @CacheTTL(HOUR)
  @ApiOperation({
    summary: "Get the games released on one day",
    description:
      "Every game whose release label is that exact day, most anticipated first, without the per-quarter hype limit.",
  })
  @ApiOkResponse({
    description: "Games of the day",
    schema: { type: "array", items: { type: "object" } },
  })
  @ApiQuery({
    name: "date",
    required: true,
    description: "UTC day of the releases, YYYY-MM-DD",
  })
  async getUpcomingDayGames(@Query() dto: GetUpcomingDayGamesDto) {
    return this.games.getUpcomingDayGames(dto.date);
  }

  @Get("/upcoming/wishlist")
  @UseGuards(AuthGuard("jwt"))
  @ApiCookieAuth()
  @ApiOperation({
    summary: "Get the signed-in user's wished releases grouped by quarter",
    description:
      "Returns every game on the viewer's wishlist that releases within the given month window, without the per-quarter hype limit.",
  })
  @ApiOkResponse({
    description: "Array of quarter groups with the wished games",
    schema: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          year: { type: "number" },
          quarter: { type: "number" },
          games: { type: "array", items: { type: "object" } },
        },
      },
    },
  })
  @ApiQuery({
    name: "months",
    required: false,
    description: "End the window this many months from now",
  })
  @ApiQuery({
    name: "fromMonth",
    required: false,
    description:
      "Start the window this many months before the current month; months then counts from that start",
  })
  async getWishlistUpcomingReleases(
    @Query() dto: GetWishlistUpcomingReleasesDto,
    @Req() req: { user?: { _id: mongoose.Types.ObjectId } }
  ) {
    return this.games.getWishlistUpcomingReleases(
      req.user._id.toString(),
      dto.months,
      dto.fromMonth
    );
  }

  @Get("/slugs")
  @ApiOperation({
    summary: "Get slugs of all games",
    description:
      "Returns the `count` most popular game slugs (default 1000) by IGDB rating and rating count, plus the 100 most hyped releases of the next year. Used for sitemap generation.",
  })
  @ApiCreatedResponse({ type: GetGameSlugsResponseDto })
  async getAllSlugs(@Query() dto: GetGameSlugsDto) {
    return this.games.getAllSlugs(dto);
  }

  @Get("/random-slug")
  @ApiOperation({ summary: "Get a random game slug" })
  @ApiCreatedResponse({ type: GetRandomGameSlugResponseDto })
  async getRandomSlug() {
    return this.games.getRandomSlug();
  }

  @Get("/recent")
  @ApiOperation({ summary: "Get recently released games" })
  @ApiCreatedResponse({ type: GetGamesResponseDto })
  async getRecentReleases() {
    return this.games.getRecentReleases();
  }

  @Post("/")
  @ApiOperation({ summary: "Get games" })
  @ApiCreatedResponse({ type: GetGamesResponseDto })
  async getGames(@Body() dto: GetGamesDto) {
    return this.games.getGames(dto);
  }

  @Post("/add/duplicates")
  @ApiOperation({
    summary:
      "List catalogue games that look like the game about to be added, without adding it",
  })
  @ApiOkResponse({ type: PossibleDuplicatesResponseDto })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  async findDuplicates(@Body() dto: AddGameDto) {
    return { duplicates: await this.gameMatcher.findLikelyDuplicates(dto) };
  }

  @Post("/add")
  @ApiOperation({ summary: "Add game" })
  @ApiCreatedResponse({ type: GameResponseDto })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiQuery({
    name: "force",
    required: false,
    type: Boolean,
    description: "Create the game even when it looks like a duplicate",
  })
  async addGame(@Body() dto: AddGameDto, @Query("force") force?: string) {
    return this.games.addGame(dto, force === "true");
  }

  @Get("/ai-drafts")
  @ApiOperation({ summary: "Get the latest AI game draft runs" })
  @ApiCreatedResponse({ type: [GameAiDraftRunDto] })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  async getAiDrafts() {
    return this.gameAiDraft.getRuns();
  }

  @Post("/ai-drafts")
  @ApiOperation({
    summary: "Start an AI game draft",
    description:
      "Starts researching a game by name or link with OpenAI in the background and returns the run; poll GET /games/ai-drafts for its status and the unsaved add-game payload.",
  })
  @ApiCreatedResponse({ type: GameAiDraftRunDto })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  async startAiDraft(@Body() dto: GameAiDraftDto) {
    return this.gameAiDraft.startRun(dto.query);
  }

  @Post("/ai-drafts/:id/retry")
  @ApiOperation({ summary: "Run a finished AI game draft again" })
  @ApiCreatedResponse({ type: GameAiDraftRunDto })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  async retryAiDraft(@Param("id") id: string) {
    return this.gameAiDraft.retryRun(id);
  }

  @Delete("/ai-drafts/:id")
  @ApiOperation({ summary: "Delete a finished AI game draft run" })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAiDraft(@Param("id") id: string) {
    return this.gameAiDraft.deleteRun(id);
  }

  @Put("/update/:id")
  @ApiOperation({ summary: "Update game" })
  @ApiCreatedResponse({ type: GameResponseDto })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  async updateGame(@Param("id") id: string, @Body() dto: UpdateGameDto) {
    return this.games.updateGame(new mongoose.Types.ObjectId(id), dto);
  }

  @Delete("/delete/:id")
  @ApiOperation({ summary: "Delete game" })
  @ApiCreatedResponse({ type: GameResponseDto })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  async deleteGame(@Param("id") id: string) {
    return this.games.deleteGame(new mongoose.Types.ObjectId(id));
  }

  @Post("/parse-common")
  @ApiOperation({ summary: "Parse filters" })
  async parseCommon() {
    return this.games.parseFieldsToJson();
  }

  @Post("/image-candidates")
  @ApiOperation({
    summary:
      "Find cover, screenshot or artwork candidates on Steam, SteamGridDB and image search",
  })
  @ApiOkResponse({ type: FindGameImagesResponseDto })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  async findImageCandidates(@Body() dto: FindGameImagesDto) {
    return this.gameAiDraft.findImageCandidates(dto);
  }

  @Post("/import-image/:id")
  @ApiOperation({
    summary:
      "Copy an image from a link into the game's storage and return its URL",
  })
  @ApiOkResponse({ type: String })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  async importImage(@Param("id") id: string, @Body() dto: ImportGameImageDto) {
    if (!mongoose.isValidObjectId(id)) {
      throw new BadRequestException(`Invalid game id: ${id}`);
    }

    return this.games.importImage(
      new mongoose.Types.ObjectId(id),
      dto.url,
      dto.type
    );
  }

  @Post("/upload-image/:id")
  @ApiOperation({ summary: "Upload image" })
  @ApiCreatedResponse({ type: String })
  @ApiCookieAuth()
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(RolesEnum.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file"))
  @ApiQuery({
    name: "type",
    type: String,
    enum: ["cover", "screenshot", "artwork"],
  })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        file: {
          type: "string",
          format: "binary",
        },
      },
    },
  })
  async uploadImage(
    @Query("gameId") gameId: string,
    @Query("type") type: "cover" | "screenshot" | "artwork",
    @UploadedFile() image: Express.Multer.File
  ) {
    return this.games.uploadImage(
      new mongoose.Types.ObjectId(gameId),
      image,
      type
    );
  }
}
