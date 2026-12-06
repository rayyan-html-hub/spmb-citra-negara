import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRoleSession: vi.fn(),
}));

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: class AuthorizationError extends Error {
    constructor(readonly reason: string) {
      super(reason);
    }
  },
  getRoleSession: mocks.getRoleSession,
}));

import { NextRequest } from "next/server";
import { AuthorizationError } from "@/server/auth/authorization";
import { proxy } from "@/proxy";

describe("admin route proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows login server actions to reach their role-checked handler", async () => {
    const request = new NextRequest("http://localhost/admin/login", {
      method: "POST",
      headers: { "Next-Action": "action-id" },
    });

    const response = await proxy(request);

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(mocks.getRoleSession).not.toHaveBeenCalled();
  });

  it("routes an OTP-verified invited admin to the required password change", async () => {
    mocks.getRoleSession.mockResolvedValue({
      otpVerified: true,
      user: { forcePasswordChange: true },
    });

    const response = await proxy(
      new NextRequest("http://localhost/admin/login"),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost/admin/ganti-sandi",
    );
  });

  it("sends forced-password accounts away from other admin routes", async () => {
    mocks.getRoleSession.mockRejectedValue(
      new AuthorizationError("PASSWORD_CHANGE_REQUIRED"),
    );

    const response = await proxy(
      new NextRequest("http://localhost/admin/pengaturan"),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost/admin/ganti-sandi",
    );
  });
});
