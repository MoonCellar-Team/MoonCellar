import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { type HydratedDocument } from "mongoose";
import {
  type IAgeRatingField,
  type ICompanyField,
  type IExternalPageField,
  type IGDBField,
  type IHltbField,
  type ISteamAchievementsField,
  type ISteamGameField,
  type IMultiplayerModeField,
  type IReleaseDate,
  type IRelatedGamesField,
  type IRetroachievementsField,
  type IVndbField,
} from "@mooncellar/schemas";
import { Platform } from "./platform.schema";
import { Character } from "./character.schema";
import { normalizeTitle } from "../utils/title-match.utils";
import { getGameDerivedFields } from "../../../shared/game-derived";

export type GameDocument = HydratedDocument<Game>;

@Schema()
export class Game {
  @Prop()
  slug: string;
  @Prop()
  name: string;
  @Prop()
  nameNormalized: string;
  @Prop()
  type: string;
  @Prop()
  cover: string;
  @Prop()
  storyline: string;
  @Prop()
  summary: string;
  @Prop()
  modes: string[];
  @Prop()
  genres: string[];
  @Prop()
  keywords: string[];
  @Prop()
  themes: string[];
  @Prop()
  screenshots: string[];
  @Prop()
  artworks: string[];
  @Prop({ type: String })
  backgroundImage: string | null;
  @Prop({ type: String })
  bannerImage: string | null;
  @Prop()
  franchises: string[];
  @Prop()
  videos: string[];
  @Prop()
  alternative_names: string[];
  @Prop({ type: [Object] })
  companies: ICompanyField[];
  @Prop()
  websites: string[];
  @Prop()
  first_release: number;
  @Prop({ type: [Object] })
  release_dates: IReleaseDate[];
  @Prop({ type: [mongoose.Schema.Types.ObjectId], ref: Platform.name })
  platformIds: mongoose.Types.ObjectId[];
  @Prop()
  status: string;
  @Prop()
  versionTitle: string;
  @Prop()
  game_engines: string[];
  @Prop()
  player_perspectives: string[];
  @Prop({ type: [Object] })
  multiplayer_modes: IMultiplayerModeField[];
  @Prop({ type: [Object] })
  ageRatings: IAgeRatingField[];
  @Prop()
  languages: string[];
  @Prop({ type: [Object] })
  externalPages: IExternalPageField[];
  @Prop({ type: Object })
  relatedGames: IRelatedGamesField;
  @Prop({ ref: Character.name })
  characters: mongoose.Types.ObjectId[];
  @Prop({ type: [Object] })
  retroachievements: IRetroachievementsField[];
  @Prop()
  averageRating: number;
  @Prop()
  ratingsCount: number;
  @Prop({ default: false })
  isStopParsingPictures: boolean;
  @Prop({ default: false })
  isStopParsing: boolean;
  @Prop({ default: false })
  isCustom: boolean;
  @Prop({ type: Object })
  igdb: IGDBField;
  @Prop({ type: Object })
  vndb: IVndbField;
  @Prop({ type: Object })
  hltb: IHltbField;
  @Prop({ type: Object })
  steamAchievements?: ISteamAchievementsField;
  @Prop({ type: Object })
  steam?: ISteamGameField;
  @Prop()
  hltbNotFoundAt: string;
  @Prop()
  createdAt: string;
  @Prop()
  updatedAt: string;
  @Prop({ type: Number, default: null, select: false })
  combinedRating: number | null;
  @Prop({ type: Number, default: null, select: false })
  combinedRatingsCount: number | null;
  @Prop({ type: Number, default: null, select: false })
  weightedRating: number | null;
  @Prop({ type: Boolean, default: false, select: false })
  isAdult: boolean;
}

export const GameDatabaseSchema = SchemaFactory.createForClass(Game);
GameDatabaseSchema.index({ slug: 1 }, { unique: true });
GameDatabaseSchema.index({ "igdb.gameId": 1 });
GameDatabaseSchema.index(
  { "vndb.syncedAt": 1 },
  { partialFilterExpression: { "vndb.vnId": { $exists: true } } }
);
GameDatabaseSchema.index(
  { "vndb.vnId": 1 },
  { unique: true, partialFilterExpression: { "vndb.vnId": { $exists: true } } }
);
GameDatabaseSchema.index({ "hltb.updatedAt": 1, _id: 1 });
GameDatabaseSchema.index(
  { "hltb.hltbId": 1 },
  { partialFilterExpression: { "hltb.hltbId": { $exists: true } } }
);
GameDatabaseSchema.index({ "externalPages.name": 1, "externalPages.uid": 1 });
GameDatabaseSchema.index({ "retroachievements.gameId": 1 });
GameDatabaseSchema.index({ hltbNotFoundAt: 1 });
GameDatabaseSchema.index({ createdAt: -1 });
GameDatabaseSchema.index({ "igdb.total_rating_count": -1 });
GameDatabaseSchema.index({ "igdb.total_rating": -1 });
GameDatabaseSchema.index({ first_release: -1 });
GameDatabaseSchema.index({ name: 1 });
GameDatabaseSchema.index({ nameNormalized: 1 });
GameDatabaseSchema.index({ characters: 1 });
GameDatabaseSchema.index({ genres: 1 });
GameDatabaseSchema.index({ keywords: 1 });
GameDatabaseSchema.index({ themes: 1 });
GameDatabaseSchema.index({ platformIds: 1 });
GameDatabaseSchema.index({ isAdult: 1, type: 1, weightedRating: -1 });
GameDatabaseSchema.index({ isAdult: 1, type: 1, combinedRatingsCount: -1 });
GameDatabaseSchema.index({ genres: 1, isAdult: 1, type: 1, weightedRating: -1 });
GameDatabaseSchema.index({ genres: 1, isAdult: 1, type: 1, combinedRatingsCount: 1 });
GameDatabaseSchema.index({
  "themes.0": 1,
  isAdult: 1,
  type: 1,
  weightedRating: -1,
});
GameDatabaseSchema.index({
  "themes.0": 1,
  isAdult: 1,
  type: 1,
  combinedRatingsCount: 1,
});
GameDatabaseSchema.index({ themes: 1, isAdult: 1, type: 1, weightedRating: -1 });
GameDatabaseSchema.index({
  "genres.0": 1,
  isAdult: 1,
  type: 1,
  weightedRating: -1,
});
GameDatabaseSchema.index({
  "genres.0": 1,
  isAdult: 1,
  type: 1,
  combinedRatingsCount: 1,
});
GameDatabaseSchema.index({
  platformIds: 1,
  isAdult: 1,
  type: 1,
  weightedRating: -1,
});
GameDatabaseSchema.index({
  platformIds: 1,
  isAdult: 1,
  type: 1,
  combinedRatingsCount: 1,
});

GameDatabaseSchema.pre("save", function (next) {
  Object.assign(this, getGameDerivedFields(this));

  if (this.isModified("name")) {
    const normalized = normalizeTitle(this.name);

    normalized
      ? (this.nameNormalized = normalized)
      : (this.nameNormalized = undefined);
  }

  next();
});

GameDatabaseSchema.pre(
  ["findOneAndUpdate", "updateOne", "updateMany"],
  function (next) {
    const update = this.getUpdate();

    if (!update || Array.isArray(update)) return next();

    const name = update.$set?.name ?? (update as Record<string, unknown>).name;

    if (typeof name !== "string") return next();

    const normalized = normalizeTitle(name);

    if (normalized) {
      if (update.$set) {
        update.$set.nameNormalized = normalized;
      } else {
        (update as Record<string, unknown>).nameNormalized = normalized;
      }
    } else {
      delete update.$set?.nameNormalized;
      delete (update as Record<string, unknown>).nameNormalized;
      update.$unset = { ...update.$unset, nameNormalized: "" };
    }

    this.setUpdate(update);

    next();
  }
);
