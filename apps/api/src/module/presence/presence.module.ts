import { Global, Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { GameAuthModule } from "../game-auth/game-auth.module";
import { Game, GameDatabaseSchema } from "../games/schemas/game.schema";
import { GameTokenGuard } from "./game-token.guard";
import { PresenceController } from "./presence.controller";
import { PresenceService } from "./presence.service";

@Global()
@Module({
  imports: [
    GameAuthModule,
    MongooseModule.forFeature([{ name: Game.name, schema: GameDatabaseSchema }]),
  ],
  controllers: [PresenceController],
  providers: [PresenceService, GameTokenGuard],
  exports: [PresenceService],
})
export class PresenceModule {}
