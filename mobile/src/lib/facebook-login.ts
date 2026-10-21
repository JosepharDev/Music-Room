export type FacebookLoginSdk = {
  LoginManager: {
    logInWithPermissions: (
      permissions: string[],
    ) => Promise<{ isCancelled?: boolean }>;
  };
  AccessToken: {
    getCurrentAccessToken: () => Promise<{ accessToken?: string } | null>;
  };
};

export const FACEBOOK_NATIVE_BUILD_REQUIRED =
  "Facebook login requires an Android development build. Expo Go is not supported.";

export async function getFacebookAccessToken(
  sdk: FacebookLoginSdk,
  platform: string,
): Promise<string> {
  if (platform !== "android") {
    throw new Error(FACEBOOK_NATIVE_BUILD_REQUIRED);
  }

  try {
    const result = await sdk.LoginManager.logInWithPermissions([
      "public_profile",
      "email",
    ]);

    if (result.isCancelled) {
      throw new Error("Facebook login was cancelled.");
    }

    const token = await sdk.AccessToken.getCurrentAccessToken();
    if (!token?.accessToken) {
      throw new Error("Facebook login finished without an access token.");
    }

    return token.accessToken;
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }

    throw new Error("Facebook login failed.");
  }
}
