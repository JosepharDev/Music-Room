import { describe, expect, it, vi } from "vitest";

import {
    FACEBOOK_NATIVE_BUILD_REQUIRED,
    getFacebookAccessToken,
    type FacebookLoginSdk,
} from "./facebook-login";

function sdk(overrides: Partial<FacebookLoginSdk> = {}): FacebookLoginSdk {
  return {
    LoginManager: {
      logInWithPermissions: vi.fn().mockResolvedValue({
        isCancelled: false,
      }),
      ...overrides.LoginManager,
    },
    AccessToken: {
      getCurrentAccessToken: vi.fn().mockResolvedValue({
        accessToken: "facebook-token",
      }),
      ...overrides.AccessToken,
    },
  };
}

describe("getFacebookAccessToken", () => {
  it("returns the native access token and requests the required permissions", async () => {
    const nativeSdk = sdk();

    await expect(getFacebookAccessToken(nativeSdk, "android")).resolves.toBe(
      "facebook-token",
    );
    expect(nativeSdk.LoginManager.logInWithPermissions).toHaveBeenCalledWith([
      "public_profile",
      "email",
    ]);
  });

  it("reports cancellation without requesting a token", async () => {
    const nativeSdk = sdk({
      LoginManager: {
        logInWithPermissions: vi.fn().mockResolvedValue({ isCancelled: true }),
      },
    });

    await expect(getFacebookAccessToken(nativeSdk, "android")).rejects.toThrow(
      "Facebook login was cancelled.",
    );
    expect(nativeSdk.AccessToken.getCurrentAccessToken).not.toHaveBeenCalled();
  });

  it("rejects a successful SDK result that has no access token", async () => {
    const nativeSdk = sdk({
      AccessToken: {
        getCurrentAccessToken: vi.fn().mockResolvedValue(null),
      },
    });

    await expect(getFacebookAccessToken(nativeSdk, "android")).rejects.toThrow(
      "without an access token",
    );
  });

  it("normalizes SDK failures into a user-facing error", async () => {
    const nativeSdk = sdk({
      LoginManager: {
        logInWithPermissions: vi.fn().mockRejectedValue("native failure"),
      },
    });

    await expect(getFacebookAccessToken(nativeSdk, "android")).rejects.toThrow(
      "Facebook login failed.",
    );
  });

  it("rejects unsupported platforms with a development-build message", async () => {
    await expect(getFacebookAccessToken(sdk(), "web")).rejects.toThrow(
      FACEBOOK_NATIVE_BUILD_REQUIRED,
    );
  });
});
