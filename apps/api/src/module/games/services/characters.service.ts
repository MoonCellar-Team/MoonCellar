import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import mongoose, { Model } from "mongoose";
import { Character, type CharacterDocument } from "../schemas/character.schema";
import { Game, type GameDocument } from "../schemas/game.schema";
import { User } from "../../user/schemas/user.schema";
import {
  ADULT_THEME_NAME,
  CHARACTERS_PAGE_SIZE,
  CHARACTER_PORTRAIT_CANDIDATES_MAX,
  PAGE_IMAGE_CANDIDATES_MAX,
  type IFindCharacterPortraitsRequest,
  type IFindCharacterPortraitsResponse,
  type IGetAdminCharactersQuery,
  type IGetAdminCharactersResponse,
  type IGetCharacterBySlugRequest,
  type IGetCharacterFilterOptionsResponse,
  type IGetCharactersCatalogueRequest,
  type IGetCharactersCatalogueResponse,
  type IGetCharactersRequest,
  type ISaveCharacterRequest,
} from "@mooncellar/schemas";
import { FileService } from "../../user/services/file-upload.service";
import { S3_FOLDERS } from "../../../shared/s3";
import { uniqueSlug } from "../../../shared/utils";
import { searchImages } from "../../../shared/searxng";
import {
  downloadRemoteImage,
  findPageImages,
  isHttpUrl,
} from "../../../shared/remote-image";
import { escapeRegExp } from "../../collections/utils/collections.utils";
import { sortCharactersByRole } from "../utils/character-order.utils";
import { isAdultAllowed } from "../../../shared/adult-consent";
import {
  areCharacterDerivedFieldsReady,
  refreshCharacterDerivedFields,
} from "../../../shared/character-derived";

const DEFAULT_CHARACTERS_TAKE = 50;

const PORTRAIT_SEARCH_LIMIT = 20;
const ADMIN_FETCH = { useSessions: true };
const FILTER_OPTIONS_TTL_MS = 24 * 60 * 60 * 1000;
const ADULT_GAMES_TTL_MS = 5 * 60 * 1000;

const normalizeFilterValues = (values: unknown[]) =>
  [
    ...new Set(
      values.filter(
        (value): value is string =>
          typeof value === "string" && !!value.trim()
      )
    ),
  ].sort((a, b) => a.localeCompare(b));

@Injectable()
export class CharactersService {
  private readonly logger = new Logger(CharactersService.name);
  private filterOptions: {
    data: IGetCharacterFilterOptionsResponse;
    fetchedAt: number;
  } | null = null;
  private filterOptionsRefresh: Promise<IGetCharacterFilterOptionsResponse> | null =
    null;
  private adultGameIdsCache: {
    ids: mongoose.Types.ObjectId[];
    fetchedAt: number;
  } | null = null;

  constructor(
    @InjectModel(Character.name)
    private Characters: Model<CharacterDocument>,
    @InjectModel(Game.name)
    private Games: Model<GameDocument>,
    @InjectModel(User.name)
    private Users: Model<User>,
    private fileService: FileService
  ) {}

  async findPortraits({
    query,
    page = 1,
  }: IFindCharacterPortraitsRequest): Promise<IFindCharacterPortraitsResponse> {
    if (isHttpUrl(query)) {
      if (page > 1) return { urls: [] };

      return {
        urls: await findPageImages(
          query,
          PAGE_IMAGE_CANDIDATES_MAX,
          ADMIN_FETCH
        ).catch((err: Error) => {
          throw new BadRequestException(
            `Could not read ${query}: ${err.message}`
          );
        }),
      };
    }

    const results = await searchImages(
      query,
      PORTRAIT_SEARCH_LIMIT,
      page
    ).catch((err: Error) => {
      this.logger.error(err, `Portrait search failed: ${query}`);
      throw new ServiceUnavailableException(
        `Image search failed: ${err.message}`
      );
    });
    const checked = await Promise.all(
      results.map(({ img_src }) =>
        img_src
          ? downloadRemoteImage(img_src, ADMIN_FETCH)
              .then(() => img_src)
              .catch(() => null)
          : null
      )
    );

    return {
      urls: [...new Set(checked.filter((url): url is string => !!url))].slice(
        0,
        CHARACTER_PORTRAIT_CANDIDATES_MAX
      ),
    };
  }

  private async adultCharactersFilter(): Promise<Record<string, unknown>> {
    if (isAdultAllowed()) return {};

    const now = Date.now();
    const cached = this.adultGameIdsCache;

    if (!cached || now - cached.fetchedAt > ADULT_GAMES_TTL_MS) {
      const ids = (await this.Games.distinct("_id", {
        themes: ADULT_THEME_NAME,
      })) as mongoose.Types.ObjectId[];

      this.adultGameIdsCache = { ids, fetchedAt: now };

      return ids.length ? { gameIds: { $nin: ids } } : {};
    }

    return cached.ids.length ? { gameIds: { $nin: cached.ids } } : {};
  }

  async getCharacters(params: IGetCharactersRequest) {
    try {
      const { gameId, ids, search, take, page } = params;

      const filter: mongoose.FilterQuery<CharacterDocument> = {
        ...(await this.adultCharactersFilter()),
      };

      if (gameId) {
        filter.gameIds = new mongoose.Types.ObjectId(gameId);
      }

      if (ids) {
        const list = Array.isArray(ids) ? ids : [ids];
        filter._id = {
          $in: list.map((id) => new mongoose.Types.ObjectId(id)),
        };
      }

      if (search) {
        filter.name = { $regex: escapeRegExp(search), $options: "i" };
      }

      const limit = take || DEFAULT_CHARACTERS_TAKE;
      const skip = ((page || 1) - 1) * limit;

      if (gameId) {
        const [game, characters] = await Promise.all([
          this.Games.findById(gameId).select("vndb.vnId").lean(),
          this.Characters.find(filter),
        ]);

        return sortCharactersByRole(characters, game?.vndb?.vnId, gameId).slice(
          skip,
          skip + limit
        );
      }

      return await this.Characters.find(filter)
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit);
    } catch (err) {
      this.logger.error(err, "Failed to get characters");
      throw err;
    }
  }

  private async catalogueFilter(): Promise<
    mongoose.FilterQuery<CharacterDocument>
  > {
    if (!areCharacterDerivedFieldsReady()) {
      return {
        ...(await this.adultCharactersFilter()),
        name: { $nin: ["", null] },
        slug: { $nin: ["", null] },
      };
    }

    return {
      isListed: true,
      isAdult: isAdultAllowed() ? { $in: [true, false] } : false,
    };
  }

  async getCharactersCatalogue({
    search,
    gender,
    species,
    country,
    sortBy = "name",
    sortOrder = "asc",
    page = 1,
    take = CHARACTERS_PAGE_SIZE,
  }: IGetCharactersCatalogueRequest): Promise<IGetCharactersCatalogueResponse> {
    try {
      const filter = await this.catalogueFilter();

      if (gender) filter.gender = gender;
      if (species) filter.species = species;
      if (country) filter.countryName = country;

      if (search?.trim()) {
        filter.name = {
          $regex: escapeRegExp(search.trim()),
          $options: "i",
        };
      }

      const sortField = sortBy === "updatedAt" ? "updatedAt" : "name";
      const order = sortOrder === "desc" ? -1 : 1;
      const limit = take || CHARACTERS_PAGE_SIZE;
      const skip = ((page || 1) - 1) * limit;

      const [results, total] = await Promise.all([
        this.Characters.find(filter)
          .sort({ [sortField]: order, _id: order })
          .skip(skip)
          .limit(limit)
          .lean(),
        this.Characters.countDocuments(filter),
      ]);

      return { results, total } as unknown as IGetCharactersCatalogueResponse;
    } catch (err) {
      this.logger.error(err, "Failed to get the character catalogue");
      throw err;
    }
  }

  private refreshFilterOptions(): Promise<IGetCharacterFilterOptionsResponse> {
    if (this.filterOptionsRefresh) return this.filterOptionsRefresh;

    const startedAt = Date.now();

    this.filterOptionsRefresh = (async () => {
      try {
        const [genders, species, countries] = await Promise.all([
          this.Characters.distinct("gender"),
          this.Characters.distinct("species"),
          this.Characters.distinct("countryName"),
        ]);

        const data = {
          genders: normalizeFilterValues(genders),
          species: normalizeFilterValues(species),
          countries: normalizeFilterValues(countries),
        };

        this.filterOptions = { data, fetchedAt: startedAt };

        return data;
      } finally {
        this.filterOptionsRefresh = null;
      }
    })();

    return this.filterOptionsRefresh;
  }

  async getCharacterFilterOptions(): Promise<IGetCharacterFilterOptionsResponse> {
    if (!this.filterOptions) {
      return this.refreshFilterOptions();
    }

    if (Date.now() - this.filterOptions.fetchedAt >= FILTER_OPTIONS_TTL_MS) {
      void this.refreshFilterOptions().catch((err) => {
        this.logger.error(err, "Failed to refresh the character filter options");
      });
    }

    return this.filterOptions.data;
  }

  async getCharacterBySlug({ slug }: IGetCharacterBySlugRequest) {
    try {
      const character = await this.Characters.findOne({ slug });

      if (!character) {
        throw new NotFoundException(`Character not found: ${slug}`);
      }

      const gameIds = [
        ...(character.gameIds ?? []),
        ...(character.spoilerGameIds ?? []),
      ];

      const isAdult = gameIds.length
        ? await this.Games.exists({
            _id: { $in: gameIds },
            themes: ADULT_THEME_NAME,
          })
        : false;

      return { ...character.toObject(), isAdult: !!isAdult };
    } catch (err) {
      this.logger.error(err, `Failed to get character: ${slug}`);
      throw err;
    }
  }

  async getAdminCharacters({
    search,
    source,
    page,
    take,
  }: IGetAdminCharactersQuery): Promise<IGetAdminCharactersResponse> {
    const filter: mongoose.FilterQuery<CharacterDocument> = {};

    if (search) {
      const pattern = { $regex: escapeRegExp(search), $options: "i" };
      filter.$or = [{ name: pattern }, { akas: pattern }];
    }

    if (source === "igdb") filter["igdb.characterId"] = { $exists: true };
    if (source === "vndb") filter["vndb.characterId"] = { $exists: true };
    if (source === "manual") {
      filter["igdb.characterId"] = { $exists: false };
      filter["vndb.characterId"] = { $exists: false };
    }

    const [results, total] = await Promise.all([
      this.Characters.find(filter)
        .sort(search ? { name: 1 } : { updatedAt: -1 })
        .skip((page - 1) * take)
        .limit(take)
        .lean(),
      this.Characters.countDocuments(filter),
    ]);

    return { results, total } as unknown as IGetAdminCharactersResponse;
  }

  async saveCharacter(id: string | undefined, dto: ISaveCharacterRequest) {
    const existing = id ? await this.findCharacter(id) : null;
    const characterId = existing?._id ?? new mongoose.Types.ObjectId();
    const { mugShotUrl, gameIds, slug, roles, ...fields } = dto;

    if (!existing && !fields.name) {
      throw new BadRequestException("A name is required");
    }

    const set: Record<string, unknown> = {
      ...fields,
      updatedAt: new Date().toISOString(),
    };

    if (slug && slug !== existing?.slug) {
      if (await this.Characters.exists({ slug, _id: { $ne: characterId } })) {
        throw new ConflictException(`Slug already exists: ${slug}`);
      }

      set.slug = slug;
    }

    if (!existing && !set.slug) {
      set.slug = await uniqueSlug(
        (candidate) => this.Characters.exists({ slug: candidate }),
        fields.name!
      );
    }

    if (gameIds) {
      const found = await this.Games.find({
        _id: {
          $in: gameIds.map((gameId) => new mongoose.Types.ObjectId(gameId)),
        },
      })
        .select("_id")
        .lean();

      set.gameIds = found.map(({ _id }) => _id);
    }

    if (roles) {
      const linked = new Set(
        (
          (set.gameIds as mongoose.Types.ObjectId[] | undefined) ??
          existing?.gameIds ??
          []
        ).map(String)
      );

      set.roles = roles.filter(({ gameId }) => linked.has(gameId));
    }

    if (mugShotUrl) {
      try {
        set.mugShot = await this.fileService.uploadRemoteImage(
          mugShotUrl,
          `${characterId}/${new mongoose.Types.ObjectId()}`,
          S3_FOLDERS.characters,
          ADMIN_FETCH
        );
      } catch (err) {
        throw new BadRequestException(
          `Could not use the portrait link: ${(err as Error).message}`
        );
      }
    }

    if (existing) {
      await this.Characters.updateOne({ _id: characterId }, { $set: set });
    } else {
      await this.Characters.create({
        _id: characterId,
        akas: [],
        gameIds: [],
        createdAt: set.updatedAt,
        ...set,
      });
    }

    await refreshCharacterDerivedFields(
      { characters: this.Characters, games: this.Games },
      { _id: characterId }
    );

    return this.Characters.findById(characterId).lean();
  }

  async uploadCharacterImage(id: string, file: Express.Multer.File) {
    const character = await this.findCharacter(id);
    const mugShot = await this.fileService.uploadPublicImage(
      file,
      `${character._id}/${new mongoose.Types.ObjectId()}`,
      S3_FOLDERS.characters
    );

    await this.Characters.updateOne(
      { _id: character._id },
      { $set: { mugShot, updatedAt: new Date().toISOString() } }
    );

    return { mugShot };
  }

  async deleteCharacter(id: string) {
    const character = await this.findCharacter(id);

    await Promise.all([
      this.Characters.deleteOne({ _id: character._id }),
      this.Games.updateMany(
        { characters: character._id },
        { $pull: { characters: character._id } }
      ),
      this.Users.updateMany(
        { favoriteCharacters: character._id },
        { $pull: { favoriteCharacters: character._id } }
      ),
    ]);

    return { success: true };
  }

  private async findCharacter(id: string) {
    if (!mongoose.isValidObjectId(id)) {
      throw new BadRequestException(`Invalid character id: ${id}`);
    }

    const character = await this.Characters.findById(id).lean();

    if (!character) throw new NotFoundException(`Character not found: ${id}`);

    return character;
  }
}
