import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose from "mongoose";
import { Game } from "../../games/schemas/game.schema";
import { User } from "./user.schema";

@Schema()
export class Rating {
  @Prop()
  rating: number;
  @Prop({ ref: Game.name })
  gameId: mongoose.Types.ObjectId;
  @Prop({ ref: User.name })
  userId: mongoose.Types.ObjectId;
}

export const UserRatingsDatabaseSchema = SchemaFactory.createForClass(Rating);

UserRatingsDatabaseSchema.index({ userId: 1, gameId: 1 });
UserRatingsDatabaseSchema.index({ gameId: 1 });
