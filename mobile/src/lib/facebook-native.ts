import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";

import {
    FACEBOOK_NATIVE_BUILD_REQUIRED,
    getFacebookAccessToken,
    type FacebookLoginSdk,
} from "./facebook-login";

export async function loginWithNativeFacebook(): Promise<string> {
  if (Platform.OS !== "android") {
    throw new Error(FACEBOOK_NATIVE_BUILD_REQUIRED);
  }

  if (isRunningInExpoGo()) {
    throw new Error(FACEBOOK_NATIVE_BUILD_REQUIRED);
  }

  let sdk: FacebookLoginSdk;
  try {
    sdk = (await import("react-native-fbsdk-next")) as FacebookLoginSdk;
  } catch (error) {
    const detail = error instanceof Error ? `: ${error.message}` : ".";
    throw new Error(`Facebook SDK could not be loaded${detail}`);
  }

  return getFacebookAccessToken(sdk, Platform.OS);
}
