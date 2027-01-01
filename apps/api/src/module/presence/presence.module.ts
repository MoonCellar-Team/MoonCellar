import { Global, Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { GameAuthModule } from "../game-auth/game-auth.module";
import { Game, GameDatabaseSchema } from "../games/schemas/game.schema";
import {
  Playthrough,
  PlaythroughDatabaseSchema,
} from "../games/schemas/playthroughs.schema";
import {
  SteamLibrary,
  SteamLibrarySchema,
} from "../steam/schemas/steam-library.schema";
import { User, UserSchema } from "../user/schemas/user.schema";
import { GameTokenGuard } from "./game-token.guard";
import { PresenceController } from "./presence.controller";
import { PresenceGateway } from "./presence.gateway";
import { PresenceService } from "./presence.service";
import { SteamPresenceProvider } from "./providers/steam-presence.provider";

@Global()
@Module({
  imports: [
    GameAuthModule,
    MongooseModule.forFeature([
      { name: Game.name, schema: GameDatabaseSchema },
      { name: User.name, schema: UserSchema },
      { name: Playthrough.name, schema: PlaythroughDatabaseSchema },
      { name: SteamLibrary.name, schema: SteamLibrarySchema },
    ]),
  ],
  controllers: [PresenceController],
  providers: [
    PresenceService,
    PresenceGateway,
    SteamPresenceProvider,
    GameTokenGuard,
  ],
  exports: [PresenceService],
})
export class PresenceModule {}
