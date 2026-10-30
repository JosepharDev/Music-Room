module.exports = ({ config }) => {
  const appId = process.env.FACEBOOK_APP_ID || process.env.EXPO_PUBLIC_FACEBOOK_APP_ID;
  const clientToken = process.env.FACEBOOK_CLIENT_TOKEN;
  if (!appId || !clientToken) return config;
  return {
    ...config,
    plugins: [
      ...(config.plugins || []),
      ['react-native-fbsdk-next', {
        appID: appId,
        clientToken,
        displayName: 'Music-Room',
        scheme: `fb${appId}`,
      }],
    ],
  };
};
