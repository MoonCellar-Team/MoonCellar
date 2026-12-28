import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
  BadRequestException,
} from "@nestjs/common";
import { jwtDecode } from "jwt-decode";
import { ACCESS_TOKEN } from "../../shared/constants";

@Injectable()
export class UserIdGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    const userIdFromClient = request.headers["x-user-id"];
    const gameAccountId: string | undefined = request.gameAccount?.id;

    if (gameAccountId) {
      const candidates = [
        userIdFromClient,
        request.params?.userId,
        request.body?.userId,
        request.query?.userId,
      ].filter((value) => value !== undefined && value !== null && value !== "");

      if (candidates.some((value) => String(value) !== gameAccountId)) {
        throw new BadRequestException("Wrong user");
      }

      return true;
    }

    const accessToken = request.cookies?.[ACCESS_TOKEN];
    if (!accessToken) {
      throw new BadRequestException("Wrong user");
    }

    const token: { id: string } = jwtDecode(accessToken);

    if (
      !token?.id ||
      !userIdFromClient ||
      token.id !== String(userIdFromClient)
    ) {
      throw new BadRequestException("Wrong user");
    }

    return true;
  }
}
