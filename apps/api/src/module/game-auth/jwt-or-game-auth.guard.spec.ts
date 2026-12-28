import { BadRequestException, type ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { JwtOrGameAuthGuard } from "./jwt-or-game-auth.guard";
import { UserIdGuard } from "../auth/user.guard";
import type { GameAuthService } from "./game-auth.service";

const makeContext = (request: Record<string, unknown>): ExecutionContext =>
  ({
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  }) as unknown as ExecutionContext;

describe("JwtOrGameAuthGuard", () => {
  it("accepts a valid Bearer game token and populates gameAccount and user", async () => {
    const gameAuth = {
      introspect: jest.fn().mockResolvedValue({
        active: true,
        sessionId: "sess-1",
        account: { id: "user-123", userName: "alice" },
      }),
    } as unknown as GameAuthService;

    const guard = new JwtOrGameAuthGuard(gameAuth);
    const req: Record<string, unknown> = {
      headers: { authorization: "Bearer valid-token" },
    };

    await expect(guard.canActivate(makeContext(req))).resolves.toBe(true);
    expect(req.gameAccount).toEqual({ id: "user-123", userName: "alice" });
    expect(req.gameSessionId).toBe("sess-1");
    expect(req.user).toEqual({
      _id: "user-123",
      id: "user-123",
      userName: "alice",
    });
  });

  it("rejects an inactive or revoked Bearer game token", async () => {
    const gameAuth = {
      introspect: jest.fn().mockResolvedValue({ active: false }),
    } as unknown as GameAuthService;

    const guard = new JwtOrGameAuthGuard(gameAuth);
    const req: Record<string, unknown> = {
      headers: { authorization: "Bearer revoked-token" },
    };

    await expect(guard.canActivate(makeContext(req))).rejects.toBeInstanceOf(
      UnauthorizedException
    );
  });
});

describe("UserIdGuard with gameAccount", () => {
  const guard = new UserIdGuard();

  it("allows matching x-user-id and payload userId for gameAccount", () => {
    const req = {
      gameAccount: { id: "user-123", userName: "alice" },
      headers: { "x-user-id": "user-123" },
      params: { userId: "user-123" },
      body: { userId: "user-123" },
      query: {},
    };

    expect(guard.canActivate(makeContext(req))).toBe(true);
  });

  it("rejects mismatched userId in header or body for gameAccount", () => {
    const reqHeaderMismatch = {
      gameAccount: { id: "user-123", userName: "alice" },
      headers: { "x-user-id": "other-user" },
      params: {},
      body: {},
      query: {},
    };
    expect(() => guard.canActivate(makeContext(reqHeaderMismatch))).toThrow(
      BadRequestException
    );

    const reqBodyMismatch = {
      gameAccount: { id: "user-123", userName: "alice" },
      headers: { "x-user-id": "user-123" },
      params: {},
      body: { userId: "other-user" },
      query: {},
    };
    expect(() => guard.canActivate(makeContext(reqBodyMismatch))).toThrow(
      BadRequestException
    );
  });
});
