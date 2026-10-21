import { describe, expect, it, vi } from "vitest";

import { loginWithFacebook } from "./auth";
import { request } from "./client";

vi.mock("./client", () => ({
  request: vi.fn(),
}));

describe("loginWithFacebook", () => {
  it("keeps the backend access-token request contract", async () => {
    vi.mocked(request).mockResolvedValue({
      data: {
        accessToken: "music-room-access-token",
        refreshToken: "music-room-refresh-token",
        user: { id: "user-1", email: "user@example.com", username: "user" },
      },
    });

    await expect(loginWithFacebook("facebook-token")).resolves.toEqual({
      token: "music-room-access-token",
      user: { id: "user-1", email: "user@example.com", username: "user" },
    });
    expect(request).toHaveBeenCalledWith("/api/v1/auth/facebook", {
      method: "POST",
      body: { accessToken: "facebook-token" },
      auth: false,
    });
  });
});
