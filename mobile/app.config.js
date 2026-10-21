const baseConfig = require("./app.json");
const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");

// Docker reads the root .env; local Expo commands run from mobile/.
// Read only the native Facebook settings here, without exposing backend secrets.
const rootEnvPath = path.resolve(__dirname, "../.env");
const rootEnv = fs.existsSync(rootEnvPath)
  ? parseEnv(fs.readFileSync(rootEnvPath, "utf8"))
  : {};

const facebookAppId =
  process.env.EXPO_PUBLIC_FACEBOOK_APP_ID || process.env.FACEBOOK_APP_ID ||
  rootEnv.EXPO_PUBLIC_FACEBOOK_APP_ID || rootEnv.FACEBOOK_APP_ID;
const facebookClientToken =
  process.env.EXPO_PUBLIC_FACEBOOK_CLIENT_TOKEN ||
  process.env.FACEBOOK_CLIENT_TOKEN || rootEnv.EXPO_PUBLIC_FACEBOOK_CLIENT_TOKEN ||
  rootEnv.FACEBOOK_CLIENT_TOKEN;

const basePlugins = (baseConfig.expo.plugins || []).filter(
  (plugin) => (Array.isArray(plugin) ? plugin[0] : plugin) !== "react-native-fbsdk-next",
);

const plugins = [...basePlugins];

if (facebookAppId || facebookClientToken) {
  if (!facebookAppId || !facebookClientToken) {
    throw new Error(
      "FACEBOOK_APP_ID and FACEBOOK_CLIENT_TOKEN are both required for a native Facebook build.",
    );
  }

  plugins.push([
    "react-native-fbsdk-next",
    {
      appID: facebookAppId,
      clientToken: facebookClientToken,
      displayName: baseConfig.expo.name,
      scheme: `fb${facebookAppId}`,
      advertiserIDCollectionEnabled: false,
      autoLogAppEventsEnabled: false,
      isAutoInitEnabled: true,
    },
  ]);
}

module.exports = {
  ...baseConfig,
  expo: {
    ...baseConfig.expo,
    plugins,
  },
};
