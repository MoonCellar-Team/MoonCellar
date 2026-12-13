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

    const token: { id: string } = jwtDecode(request.cookies[ACCESS_TOKEN]);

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
