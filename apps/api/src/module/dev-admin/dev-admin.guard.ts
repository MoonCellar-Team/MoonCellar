import {
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { RolesEnum } from "@mooncellar/schemas";

const OPEN_PATHS = ["/auth", "/health", "/metrics", "/swagger-auth"];

export const BaseJwtGuard = AuthGuard("jwt");

@Injectable()
export class DevAdminGuard extends BaseJwtGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;

    const request = context.switchToHttp().getRequest();
    const path: string = request.path ?? request.url ?? "";

    if (OPEN_PATHS.some((open) => path === open || path.startsWith(`${open}/`)))
      return true;

    if (!request.headers?.["x-forwarded-for"]) return true;

    const authenticated = (await super.canActivate(context)) as boolean;

    if (!authenticated) return false;

    if (!request.user?.roles?.includes(RolesEnum.ADMIN)) {
      throw new ForbiddenException("This action needs the admin role");
    }

    return true;
  }
}
