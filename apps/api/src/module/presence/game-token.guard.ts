import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { IGameAccount } from "@mooncellar/schemas";
import type { Request } from "express";
import { GameAuthService } from "../game-auth/game-auth.service";

export interface IGameAuthorizedRequest extends Request {
  gameAccount: IGameAccount;
  gameSessionId: string;
}

@Injectable()
export class GameTokenGuard implements CanActivate {
  constructor(private readonly gameAuth: GameAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<IGameAuthorizedRequest>();
    const authHeader = request.headers.authorization;
    const match = authHeader?.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();

    if (!token) {
      throw new UnauthorizedException("Missing Bearer game token");
    }

    const result = await this.gameAuth.introspect(token);
    if (!result.active || !result.account || !result.sessionId) {
      throw new UnauthorizedException("Invalid or revoked game token");
    }

    request.gameAccount = result.account;
    request.gameSessionId = result.sessionId;
    return true;
  }
}
