import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { type HydratedDocument } from "mongoose";
import { User } from "../../user/schemas/user.schema";
import { type CategoriesType } from "../../user/types/actions";
import { Platform } from "./platform.schema";
import { Game } from "./game.schema";

export type IPlaythroughDocument = HydratedDocument<Playthrough>;

@Schema()
export class Playthrough {
  @Prop({ ref: User.name })
  userId: mongoose.Schema.Types.ObjectId;
  @Prop({ type: String })
  category: CategoriesType;
  @Prop()
  date: string;
  @Prop()
  time: number;
  @Prop()
  comment: string;
  @Prop({ ref: Game.name })
  gameId: mongoose.Schema.Types.ObjectId;
  @Prop({ ref: Platform.name })
  platformId: mongoose.Schema.Types.ObjectId;
  @Prop()
  isMastered: boolean;
  @Prop()
  isPublic: boolean;
  @Prop()
  isSpoiler: boolean;
  @Prop()
  raGameId?: number;
  @Prop()
  steamAppId?: number;
  @Prop({ default: 0 })
  helpfulCount: number;
  @Prop()
  createdAt: string;
  @Prop()
  updatedAt: string;
}

export const PlaythroughDatabaseSchema =
  SchemaFactory.createForClass(Playthrough);

PlaythroughDatabaseSchema.index({ gameId: 1, userId: 1 });
PlaythroughDatabaseSchema.index({ gameId: 1, isPublic: 1, helpfulCount: -1 });
PlaythroughDatabaseSchema.index({ userId: 1, updatedAt: -1 });
