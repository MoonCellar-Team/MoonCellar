import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { type HydratedDocument } from "mongoose";
import { Game } from "./game.schema";

export type GameSearchNameDocument = HydratedDocument<GameSearchName>;

@Schema()
export class GameSearchName {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: Game.name,
    required: true,
  })
  gameId: mongoose.Types.ObjectId;
  @Prop({ type: [String], default: [] })
  names: string[];
  @Prop({ type: [String], default: [] })
  suffixes: string[];
  @Prop({ type: String, default: null })
  indexedAt: string | null;
  @Prop({ type: Number, default: 0 })
  indexVersion: number;
}

export const GameSearchNameDatabaseSchema =
  SchemaFactory.createForClass(GameSearchName);

GameSearchNameDatabaseSchema.index({ gameId: 1 }, { unique: true });
GameSearchNameDatabaseSchema.index({ suffixes: 1 });
