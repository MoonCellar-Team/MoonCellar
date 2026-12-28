import {
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import type { IGameAccount } from "@mooncellar/schemas";
import type { Request } from "express";
import { GameAuthService } from "./game-auth.service";

export interface IJwtOrGameRequest extends Request {
  gameAccount?: IGameAccount;
  gameSessionId?: string;
  user?: {
    _id: string;
    id: string;
    userName: string;
  };
}

@Injectable()
export class JwtOrGameAuthGuard extends AuthGuard("jwt") {
  constructor(private readonly gameAuth: GameAuthService) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<IJwtOrGameRequest>();
    const authHeader = request.headers?.authorization;
    const match = authHeader?.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();

    if (token) {
      const result = await this.gameAuth.introspect(token);
      if (!result.active || !result.account || !result.sessionId) {
        throw new UnauthorizedException("Invalid or revoked game token");
      }

      request.gameAccount = result.account;
      request.gameSessionId = result.sessionId;
      request.user = {
        _id: result.account.id,
        id: result.account.id,
        userName: result.account.userName,
      };
      return true;
    }

    return Boolean(await super.canActivate(context));
  }
}
