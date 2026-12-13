import { type ExecutionContext, ForbiddenException } from "@nestjs/common";
import { RolesEnum } from "@mooncellar/schemas";
import { BaseJwtGuard, DevAdminGuard } from "./dev-admin.guard";

const canActivateBase = jest.spyOn(BaseJwtGuard.prototype, "canActivate");

function ctx(
  path: string,
  forwardedFor = "203.0.113.1",
  user?: { roles: string[] }
): ExecutionContext {
  return {
    getType: () => "http",
    switchToHttp: () => ({
      getRequest: () => ({
        path,
        headers: forwardedFor ? { "x-forwarded-for": forwardedFor } : {},
        user,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe("DevAdminGuard", () => {
  beforeEach(() => {
    canActivateBase.mockReset();
  });

  it("lets a call from inside the stack through without a session", async () => {
    canActivateBase.mockResolvedValue(false);

    await expect(
      new DevAdminGuard().canActivate(ctx("/games", ""))
    ).resolves.toBe(true);
    expect(canActivateBase).not.toHaveBeenCalled();
  });

  it("lets sign-in, health and metrics through for an outside caller", async () => {
    canActivateBase.mockResolvedValue(false);

    for (const path of ["/auth/login", "/health", "/metrics"]) {
      await expect(new DevAdminGuard().canActivate(ctx(path))).resolves.toBe(
        true
      );
    }

    expect(canActivateBase).not.toHaveBeenCalled();
  });

  it("rejects an outside caller without a session", async () => {
    canActivateBase.mockResolvedValue(false);

    await expect(new DevAdminGuard().canActivate(ctx("/games"))).resolves.toBe(
      false
    );
  });

  it("rejects an outside caller who is not an admin", async () => {
    canActivateBase.mockResolvedValue(true);

    await expect(
      new DevAdminGuard().canActivate(
        ctx("/games", "203.0.113.1", { roles: [RolesEnum.USER] })
      )
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("allows an outside admin caller", async () => {
    canActivateBase.mockResolvedValue(true);

    await expect(
      new DevAdminGuard().canActivate(
        ctx("/games", "203.0.113.1", { roles: [RolesEnum.ADMIN] })
      )
    ).resolves.toBe(true);
  });
});
