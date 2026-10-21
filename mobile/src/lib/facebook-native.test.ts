import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isRunningInExpoGo: vi.fn(),
  platform: { OS: "android" },
  login: vi.fn(),
  token: vi.fn(),
}));

vi.mock("expo", () => ({ isRunningInExpoGo: mocks.isRunningInExpoGo }));
vi.mock("react-native", () => ({ Platform: mocks.platform }));
// Development manifests may contain Expo Go configuration, even outside Expo Go.
vi.mock("expo-constants", () => ({ default: { expoGoConfig: {} } }));
vi.mock("react-native-fbsdk-next", () => {
  return {
    LoginManager: { logInWithPermissions: mocks.login },
    AccessToken: { getCurrentAccessToken: mocks.token },
  };
});

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  mocks.platform.OS = "android";
  mocks.isRunningInExpoGo.mockReturnValue(false);
  mocks.login.mockResolvedValue({ isCancelled: false });
  mocks.token.mockResolvedValue({ accessToken: "test-token" });
});

describe("native Facebook runtime detection", () => {
  it("allows a development build even with Expo Go manifest metadata", async () => {
    const { loginWithNativeFacebook } = await import("./facebook-native");
    await expect(loginWithNativeFacebook()).resolves.toBe("test-token");
    expect(mocks.login).toHaveBeenCalledOnce();
  });

  it("blocks actual Expo Go before opening Facebook", async () => {
    mocks.isRunningInExpoGo.mockReturnValue(true);
    const { loginWithNativeFacebook } = await import("./facebook-native");
    await expect(loginWithNativeFacebook()).rejects.toThrow("Expo Go is not supported");
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("keeps unsupported platforms blocked", async () => {
    mocks.platform.OS = "web";
    const { loginWithNativeFacebook } = await import("./facebook-native");
    await expect(loginWithNativeFacebook()).rejects.toThrow("Android development build");
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("does not misreport SDK import failures as Expo Go", async () => {
    vi.doMock("react-native-fbsdk-next", () => {
      throw new Error("native module unavailable");
    });
    const { loginWithNativeFacebook } = await import("./facebook-native");
    await expect(loginWithNativeFacebook()).rejects.toThrow("Facebook SDK could not be loaded");
  });
});
