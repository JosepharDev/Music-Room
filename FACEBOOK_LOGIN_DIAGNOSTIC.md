# Facebook Login Diagnostic Report

Repository: Music Room
Inspection date: 2026-10-21

This is an inspection-only report. No application code, configuration, dependencies, or environment files were changed for this report. No `.env` file or environment value was read. Secrets, tokens, cookies, authorization headers, and private values are intentionally omitted.

## 1. Verified Project Configuration

### Repository instructions

The root `AGENTS.md` identifies this as an Expo/React Native mobile app and requires:

- Check the installed Expo major version before using Expo APIs.
- Use the matching versioned Expo documentation rather than relying on memory.
- Use Expo Router for navigation; screens live under `mobile/src/app/`.
- Run Expo lint and TypeScript checks before declaring mobile work complete.
- Do not manually create or edit native `android/` or `ios/` directories when they are absent; configure native behavior through app config and config plugins.
- Expo Go contains only its bundled native modules; native additions require a development build.
- Use the repository package-manager conventions. This repository has `mobile/package-lock.json` and no root `package.json`; the backend uses `pnpm-lock.yaml`.

### Mobile dependencies and scripts

Verified in `mobile/package.json`:

- `expo`: `~57.0.27`
- `expo-router`: `~57.0.25`
- `expo-auth-session`: `~57.0.16`
- `expo-web-browser`: `~57.0.3`
- `expo-linking`: `~57.0.12`
- `expo-crypto`: `~57.0.4`
- `expo-secure-store`: `~57.0.4`
- React Native: `0.86.3`
- React: `19.2.3`
- `zustand`: `^5.0.15`

Mobile scripts:

```json
{
  "start": "expo start",
  "android": "expo start --android",
  "ios": "expo start --ios",
  "web": "expo start --web",
  "lint": "expo lint"
}
```

`mobile/tsconfig.json` extends `expo/tsconfig.base`, enables strict TypeScript, and defines the `@/*` alias to `mobile/src/*`. `mobile/eslint.config.js` uses `eslint-config-expo/flat`.

Installed/absent OAuth-related packages verified from `mobile/package.json`:

- `expo-auth-session`: installed, although the current Facebook handler does not import it.
- `expo-web-browser`: installed and used.
- `expo-linking`: installed and used.
- `expo-crypto`: installed and used for random state/PKCE helper logic.
- `expo-dev-client`: not installed.
- `react-native-fbsdk-next`: not installed.

No `mobile/eas.json` was found.

### Sanitized app configuration

Verified in `mobile/app.json`:

```json
{
  "expo": {
    "name": "Music-Room",
    "slug": "Music-Room",
    "version": "1.0.0",
    "orientation": "portrait",
    "scheme": "musicroom",
    "plugins": [
      "expo-router",
      [
        "expo-splash-screen",
        {
          "backgroundColor": "#208AEF",
          "image": "./assets/images/splash-icon.png",
          "imageWidth": 76
        }
      ],
      "expo-secure-store",
      "expo-status-bar"
    ],
    "experiments": {
      "typedRoutes": true,
      "reactCompiler": true
    }
  }
}
```

No `android.package` or `ios.bundleIdentifier` is configured in `app.json`. The configured universal scheme is `musicroom`.

The app is currently compatible with Expo Go through the installed Expo modules. A stable native `musicroom://` redirect requires a rebuilt development/standalone binary; the app config alone cannot change an already installed Expo Go binary.

### Backend dependencies and scripts

Verified in `backend/package.json`:

- NestJS `^12.0.1` packages
- Prisma `7.10.0`
- `passport` `^0.7.0`
- `passport-google-oauth20` `^2.0.0`
- `pg` `^8.23.1`
- `google-auth-library` `^11.3.0`
- `jsonwebtoken` `^9.0.3`
- `vitest` `^4.1.2`
- TypeScript `^6.0.2`
- `oxlint` `^1.58.0`

Backend scripts:

```json
{
  "build": "nest build",
  "start": "nest start",
  "start:dev": "nest start --watch",
  "start:prod": "node dist/main",
  "lint": "oxlint --type-aware src/ test/",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:cov": "vitest run --coverage",
  "test:e2e": "vitest run --config ./vitest.config.e2e.ts"
}
```

Relevant backend environment variable NAMES observed in source/config (values intentionally omitted):

- `DATABASE_URL`
- `NODE_ENV`
- `PORT`
- `OAUTH_SESSION_SECRET`
- `JWT_SECRET`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_CALLBACK_URL`
- `FACEBOOK_APP_ID`
- `FACEBOOK_APP_SECRET`
- `MOBILE_OAUTH_REDIRECT_URI`

Relevant mobile environment variable NAMES observed in source/config:

- `EXPO_PUBLIC_API_URL`
- `EXPO_PUBLIC_API_HOST`
- `EXPO_PUBLIC_API_PORT`
- `EXPO_PUBLIC_API_PROTOCOL`
- `EXPO_PUBLIC_FACEBOOK_APP_ID`

## 2. Mobile Authentication Implementation

### Facebook button UI wiring

File: `mobile/src/components/SocialButton/index.tsx`

```tsx
import { Pressable, Text, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type Props = {
  provider: "google" | "facebook";
  onPress: () => void;
  loading?: boolean;
};

export function SocialButton({ provider, onPress, loading }: Props) {
  const isGoogle = provider === "google";

  return (
    <Pressable onPress={onPress} disabled={loading}>
      <View>
        <Ionicons name={isGoogle ? "logo-google" : "logo-facebook"} size={20} />
      </View>
      <Text>Continue with {isGoogle ? "Google" : "Facebook"}</Text>
    </Pressable>
  );
}
```

The real file contains styling that is omitted above because it does not affect OAuth behavior. The button is not provider-specific beyond passing `provider` and calling the supplied callback.

### Facebook handler

The Facebook button is wired in both:

- `mobile/src/app/(auth)/sign-in.tsx`
- `mobile/src/app/(auth)/sign-up.tsx`

Both screens contain the same relevant implementation. Imports used by the handler include:

```tsx
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { API_URL } from "@/api/config";
import { loginWithFacebook, exchangeGoogleOAuthCode } from "@/api/auth";
import {
  generatePKCE,
  parseOAuthRedirectUrl,
  FACEBOOK_APP_ID,
} from "@/lib/oauth";
```

The relevant handler is:

```tsx
async function handleSocialLogin(provider: "google" | "facebook") {
  setLoading(true);
  setSubmitError("");

  try {
    let redirectUrl = Linking.createURL("/");
    redirectUrl = redirectUrl.replace(/\b172\.\d+\.\d+\.\d+\b/, "localhost");

    if (provider === "facebook") {
      const { state } = await generatePKCE();
      const authUrl =
        `https://www.facebook.com/v19.0/dialog/oauth` +
        `?client_id=${FACEBOOK_APP_ID}` +
        `&redirect_uri=${encodeURIComponent(redirectUrl)}` +
        `&response_type=token` +
        `&scope=email,public_profile` +
        `&state=${state}`;

      const result = await WebBrowser.openAuthSessionAsync(
        authUrl,
        redirectUrl,
        {
          showInRecents: false,
          useProxyActivity: false,
        },
      );

      if (result.type === "success" && result.url) {
        const {
          accessToken,
          state: returnedState,
          error,
          errorDescription,
        } = parseOAuthRedirectUrl(result.url);

        if (error) {
          if (error === "access_denied") {
            throw new Error("Facebook login was cancelled.");
          }
          throw new Error(
            errorDescription || `Facebook login failed: ${error}`,
          );
        }

        if (!accessToken) {
          throw new Error(
            "Authentication finished but no access token was received from Facebook.",
          );
        }

        if (returnedState && returnedState !== state) {
          throw new Error("OAuth state mismatch. Please try again.");
        }

        const authData = await loginWithFacebook(accessToken);
        await signIn(authData);
      }
      return;
    }

    // Google flow follows here and is described below.
  } catch (e) {
    setSubmitError(e instanceof Error ? e.message : "Social login failed");
  } finally {
    setLoading(false);
  }
}
```

The Facebook authorization URL includes a client ID, a dynamically generated `redirect_uri`, `response_type=token`, `scope=email,public_profile`, and a generated `state`. The report does not reproduce the resolved client ID or any runtime URL.

The code does not use `expo-auth-session` for Facebook, does not use a native Facebook SDK, and does not use a backend Facebook callback. It opens the Facebook dialog directly from the mobile client.

### Redirect generation

The current redirect is produced by:

```tsx
let redirectUrl = Linking.createURL("/");
redirectUrl = redirectUrl.replace(/\b172\.\d+\.\d+\.\d+\b/, "localhost");
```

This is an important behavior:

- In a development build/standalone app, the configured `musicroom` scheme can be used by Expo Linking.
- In Expo Go, Expo documentation states that `Linking.createURL()` produces an Expo Go development URL shaped like `exp://<host>:8081/--/path`.
- The source only rewrites an address in the `172.*` range to `localhost`; it does not normalize every possible host or make the URI HTTPS.
- No runtime redirect value was observed during this inspection.

The user-reported Meta error says that the redirect URI is not a valid URL. This is consistent with Meta rejecting an Expo Go `exp://` redirect in its configured web OAuth redirect allowlist, but the exact runtime request still requires confirmation.

### State and PKCE helper

File: `mobile/src/lib/oauth.ts`

```ts
import * as Crypto from "expo-crypto";

const BASE64URL_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function bytesToBase64Url(bytes: Uint8Array): string {
  let result = "";
  const len = bytes.length;
  let i = 0;
  while (i < len) {
    const b1 = bytes[i++];
    const b2 = i < len ? bytes[i++] : NaN;
    const b3 = i < len ? bytes[i++] : NaN;
    result += BASE64URL_CHARS[b1 >> 2];
    result += BASE64URL_CHARS[((b1 & 3) << 4) | (isNaN(b2) ? 0 : b2 >> 4)];
    if (!isNaN(b2)) {
      result += BASE64URL_CHARS[((b2 & 15) << 2) | (isNaN(b3) ? 0 : b3 >> 6)];
    }
    if (!isNaN(b3)) {
      result += BASE64URL_CHARS[b3 & 63];
    }
  }
  return result;
}

export async function generatePKCE() {
  const verifierBytes = await Crypto.getRandomBytesAsync(32);
  const verifier = bytesToBase64Url(verifierBytes);

  const base64Digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    verifier,
    { encoding: Crypto.CryptoEncoding.BASE64 },
  );

  const challenge = base64Digest
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const stateBytes = await Crypto.getRandomBytesAsync(32);
  const state = bytesToBase64Url(stateBytes);

  return { verifier, challenge, state };
}
```

The helper is named `generatePKCE`, but the Facebook branch uses only the returned `state`; it does not send `challenge` or `verifier` to Facebook and does not perform a Facebook authorization-code exchange. Facebook uses `response_type=token` in the current branch.

The Google branch uses the `verifier`, `challenge`, and `state` values for the backend’s PKCE login-code flow.

### Redirect result parsing

File: `mobile/src/lib/oauth.ts`

```ts
export function parseOAuthRedirectUrl(url: string) {
  const hashIndex = url.indexOf("#");
  const hashPart = hashIndex !== -1 ? url.slice(hashIndex + 1) : "";
  const queryIndex = url.indexOf("?");
  const queryPart =
    queryIndex !== -1
      ? url.slice(queryIndex + 1, hashIndex !== -1 ? hashIndex : undefined)
      : "";

  const params = new Map<string, string>();
  if (queryPart) {
    for (const [k, v] of new URLSearchParams(queryPart)) {
      params.set(k, v);
    }
  }
  if (hashPart) {
    for (const [k, v] of new URLSearchParams(hashPart)) {
      params.set(k, v);
    }
  }

  return {
    accessToken: params.get("access_token") || undefined,
    code: params.get("code") || undefined,
    state: params.get("state") || undefined,
    error: params.get("error") || undefined,
    errorDescription:
      params.get("error_description") ||
      params.get("error_message") ||
      undefined,
  };
}
```

The parser supports both query parameters and URL fragments. That matches Facebook’s documented implicit-token response shape, where the access token can be returned in the fragment.

### Facebook API call

File: `mobile/src/api/auth.ts`

```ts
import type { User } from "@/store/auth";
import { request } from "./client";

type BackendLoginResponse = {
  data: {
    accessToken: string;
    refreshToken: string;
    user: User;
  };
};

export type AuthResponse = { token: string; user: User };

export async function loginWithFacebook(
  accessToken: string,
): Promise<AuthResponse> {
  const res = await request<BackendLoginResponse>("/api/v1/auth/facebook", {
    method: "POST",
    body: { accessToken },
    auth: false,
  });

  return {
    token: res.data.accessToken,
    user: res.data.user,
  };
}
```

The Facebook token is sent to the backend over the configured API URL. The Facebook app secret is not referenced by mobile source.

### API base URL and error behavior

File: `mobile/src/api/config.ts`

```ts
const protocol = process.env.EXPO_PUBLIC_API_PROTOCOL || "http";
const host = process.env.EXPO_PUBLIC_API_HOST;
const port = process.env.EXPO_PUBLIC_API_PORT;

function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, "");
  }
  if (host) {
    const portPart = port ? `:${port}` : "";
    return `${protocol}://${host}${portPart}`.replace(/\/$/, "");
  }
  return "http://localhost:3000";
}

export const API_URL = resolveApiUrl();
export const WS_URL = API_URL.replace(/^http/, "ws");
export const REQUEST_TIMEOUT_MS = 15000;
```

File: `mobile/src/api/client.ts`:

- Sends JSON requests to `${API_URL}${path}`.
- Adds `Authorization: Bearer <token>` only when the request requires auth and a stored token exists.
- Facebook login uses `auth: false`, so no existing Music Room bearer token is sent.
- Converts non-OK responses into `ApiError` using backend error fields or status defaults.
- A `401` clears the Music Room session only when the failed request used `auth: true`.

### Session storage and routing

File: `mobile/src/store/auth.ts`:

- Android/iOS sessions are stored using `expo-secure-store` under the key `music-room-session`.
- Web uses `localStorage`.
- `signIn` stores the returned Music Room access token and public user object.
- `signOut` removes the stored session.

File: `mobile/src/app/_layout.tsx`:

- Calls `hydrate()` on startup.
- Redirects unauthenticated users to `/(auth)/welcome`.
- Redirects authenticated users away from the auth group to `/(tabs)`.
- Calls `WebBrowser.maybeCompleteAuthSession()`.

No separate Expo Router callback route was found. The browser result is handled directly from the sign-in/sign-up screen through `openAuthSessionAsync`.

### Shared Google implementation that must be preserved

The same social handler contains a separate Google branch:

```tsx
const { verifier, challenge, state } = await generatePKCE();

if (typeof window !== "undefined" && window.sessionStorage) {
  window.sessionStorage.setItem("oauth_verifier", verifier);
  window.sessionStorage.setItem("oauth_state", state);
}

const authUrl =
  `${API_URL}/api/v1/auth/google` +
  `?code_challenge=${challenge}` +
  `&mobile_state=${state}` +
  `&redirect_uri=${encodeURIComponent(redirectUrl)}`;

const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl, {
  showInRecents: false,
  useProxyActivity: false,
});
```

After the backend redirects back, the Google branch parses `code`, validates the returned state when present, calls `exchangeGoogleOAuthCode(code, verifier)`, and signs in. A Facebook fix must not alter this flow accidentally.

## 3. Backend Authentication Implementation

### Routes and DTO

File: `backend/src/auth/oauth.controller.ts`

The controller prefix is `api/v1/auth`, so the relevant routes are:

```ts
@Controller("api/v1/auth")
export class OAuthController {
  @Post("facebook")
  @HttpCode(HttpStatus.OK)
  loginWithFacebook(@Body() dto: FacebookAuthDto) {
    return this.oauthService.loginWithFacebook(dto.accessToken);
  }

  @Post("social/facebook/link")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  linkFacebookAccount(
    @CurrentUser() user: { id: string },
    @Body() dto: FacebookAuthDto,
  ) {
    return this.oauthService.linkFacebookAccount(user.id, dto.accessToken);
  }
}
```

The same controller also has Google routes:

- `GET /api/v1/auth/google`
- `GET /api/v1/auth/google/callback`
- `POST /api/v1/auth/google/exchange`
- `POST /api/v1/auth/social/google`
- `POST /api/v1/auth/social/google/link`

File: `backend/src/auth/dto/facebook-auth.dto.ts`

```ts
import { IsString, IsNotEmpty, MaxLength } from "class-validator";

export class FacebookAuthDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  accessToken: string;
}
```

### Facebook token verification

File: `backend/src/auth/services/facebook-token.service.ts`

Environment variable NAMES read by this service:

```ts
FACEBOOK_APP_ID;
FACEBOOK_APP_SECRET;
```

Relevant implementation, with values omitted:

```ts
export interface FacebookUserProfile {
  providerAccountId: string;
  email: string | null;
  name: string | null;
}

async verifyAccessToken(
  userAccessToken: string,
): Promise<FacebookUserProfile> {
  if (!this.appId || !this.appSecret) {
    throw new InternalServerErrorException(
      'Facebook authentication is not configured.',
    );
  }

  try {
    const debugUrl = new URL(
      'https://graph.facebook.com/debug_token',
    );
    debugUrl.searchParams.set('input_token', userAccessToken);
    debugUrl.searchParams.set(
      'access_token',
      `${this.appId}|${this.appSecret}`,
    );

    const debugResponse = await fetch(debugUrl);
    if (!debugResponse.ok) {
      throw new UnauthorizedException(
        'Invalid Facebook access token.',
      );
    }

    const debugData = await debugResponse.json();
    const token = debugData.data;

    if (
      !token?.is_valid ||
      token.app_id !== this.appId ||
      !token.user_id
    ) {
      throw new UnauthorizedException(
        'Invalid Facebook access token.',
      );
    }

    if (
      token.expires_at &&
      token.expires_at <= Math.floor(Date.now() / 1000)
    ) {
      throw new UnauthorizedException(
        'Facebook access token has expired.',
      );
    }

    const meUrl = new URL(
      'https://graph.facebook.com/me',
    );
    meUrl.searchParams.set('fields', 'id,name,email');
    meUrl.searchParams.set('access_token', userAccessToken);

    const meResponse = await fetch(meUrl);
    if (!meResponse.ok) {
      throw new UnauthorizedException(
        'Could not retrieve Facebook profile.',
      );
    }

    const profile = await meResponse.json();
    if (!profile.id || profile.id !== token.user_id) {
      throw new UnauthorizedException(
        'Facebook identity verification failed.',
      );
    }

    return {
      providerAccountId: profile.id,
      email: profile.email ?? null,
      name: profile.name ?? null,
    };
  } catch (error) {
    if (error instanceof UnauthorizedException) {
      throw error;
    }
    throw new UnauthorizedException(
      'Facebook authentication failed.',
    );
  }
}
```

The backend verifies:

- The token is valid according to Meta’s `debug_token` endpoint.
- The token belongs to the configured Facebook app ID.
- The token has a user ID.
- The token is not expired when an expiry is provided.
- The `/me` identity matches the debug-token user ID.

The app secret is used only in backend source/runtime, not mobile source.

### Facebook user creation and session creation

File: `backend/src/auth/services/oauth.service.ts`

```ts
async loginWithFacebook(accessToken: string) {
  const facebookProfile =
    await this.facebookTokenService.verifyAccessToken(accessToken);
  const user = await this.findOrCreateFacebookUser(facebookProfile);
  return this.sessionService.createSession(user);
}
```

`findOrCreateFacebookUser` looks up an existing `OAuthAccount` by provider and provider account ID. It can update a linked user’s email when safe, rejects an existing Music Room email with an account-link-required conflict, and creates a new user/profile/OAuth account when no matching account exists. The resulting session is a Music Room session, not a Facebook token session.

### Existing Google callback and redirect allowlist

File: `backend/src/auth/oauth.controller.ts`

Google has a browser callback:

```ts
@Get('google/callback')
@UseGuards(AuthGuard('google'))
async googleAuthCallback(/* request, response */) {
  const codeChallenge = req.session.oauthCodeChallenge;
  const mobileState = req.session.oauthMobileState;
  const redirectUri = req.session.oauthRedirectUri;
  // session fields are deleted and the session is saved
  // Google profile is converted into a short-lived login code
  // code and state are added to the mobile redirect URL
  // response is redirected to the mobile URL when configured
}
```

File: `backend/src/auth/services/oauth.service.ts`

`resolveMobileRedirectUrl` accepts a requested redirect or the `MOBILE_OAUTH_REDIRECT_URI` environment variable. It parses it as a URL and allows:

- `exp:` custom protocol
- `https:` URLs
- `http:` only for `localhost` or `127.0.0.1` outside production

It rejects other protocols/hosts. This allowlist is used by Google’s backend callback, not by the direct Facebook handler.

There is no Facebook backend callback route. Facebook login currently posts the browser-returned access token directly to `POST /api/v1/auth/facebook`.

### CORS and route prefix

File: `backend/src/main.ts`

```ts
const app = await NestFactory.create(AppModule);
app.enableCors({ origin: "*" });
```

No global HTTP prefix was observed in `main.ts`; OAuthController’s explicit prefix produces `/api/v1/auth/...` routes. The app listens on `process.env.PORT` or port `3000` and binds to `0.0.0.0`.

The backend also installs an Express session backed by PostgreSQL. The session secret environment variable name is `OAUTH_SESSION_SECRET`.

### Google shared services

Google’s separate backend paths use:

- `GoogleStrategy` with `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL`.
- `GoogleOAuthStartGuard` to validate and store PKCE challenge/state in the server session.
- `POST /api/v1/auth/google/exchange` to atomically consume a short-lived login code.
- `GoogleTokenService` for Google ID-token validation through `google-auth-library`.

A Facebook change should not alter these services or the Google callback/session fields.

## 4. Local Networking

This section is based on Compose/Dockerfile text only. `docker compose config` was not run, and no environment file was loaded.

### Root Compose services

File: `docker-compose.yml`

- `postgres`: PostgreSQL 15; publishes host port `5432` to container port `5432`; uses volume `postgres_data`.
- `backend`: built from `backend/Dockerfile`; publishes host port `3000` to container port `3000`; mounts `./backend:/app` plus named node_modules/generated Prisma volumes; runs Prisma generation/migrations and Nest watch mode from the Dockerfile command.
- `mobile`: built from `mobile/Dockerfile`; publishes host port `8081` to container port `8081`; mounts `./mobile:/app`, anonymous `/app/node_modules`, and `/app/.expo`; runs `npx expo start --clear --lan`.
- Compose adds `host.docker.internal:host-gateway` to the mobile container.
- The Compose file passes environment variable NAMES to services but this report intentionally omits all values.

### Dockerfiles

`mobile/Dockerfile` uses Node 22 Alpine, runs `npm ci`, exposes `8081`, and starts Expo.

`backend/Dockerfile` uses Node 22 Debian slim, installs dependencies with pnpm, generates Prisma client code, exposes `3000`, runs migrations, and starts Nest watch mode.

### Android emulator reachability

The checked-in Linux helper documentation says the intended emulator bridge is:

```text
adb reverse tcp:8081 tcp:8081
adb reverse tcp:3000 tcp:3000
```

The helper then documents Expo Go at a localhost-based Metro URL. The scripts themselves are Linux/42-workstation scripts and are not Windows-native automation.

On an Android Studio emulator, `adb reverse` makes the host-published ports available through emulator `localhost`. Without that bridge, Android emulator networking commonly uses the host alias `10.0.2.2` for host services, or a LAN address when reachable.

The actual mobile API URL depends on `EXPO_PUBLIC_API_URL`/host/port environment configuration at bundle startup. No runtime value was inspected.

### Safe documented startup commands

Root `README.md` documents:

```powershell
docker compose up --build
docker compose exec backend pnpm exec prisma migrate deploy --config ./prisma7.config.ts
docker compose down
docker compose down -v
```

The mobile package documents `npm run start`, `npm run android`, `npm run ios`, `npm run web`, and `npm run lint`. The backend package documents the scripts listed above.

## 5. Existing Tests and Checks

### Test framework and TypeScript

Backend:

- Vitest with `vitest.config.ts` for `**/*.spec.ts`.
- `vitest.config.e2e.ts` includes `**/*.e2e-spec.ts`.
- `test/setup.ts` loads `.env.test` and requires the names `JWT_SECRET`, `OTP_HASH_SECRET`, `OAUTH_SESSION_SECRET`, and `DATABASE_URL`. This report did not read or execute it.
- TypeScript uses NodeNext modules, ES2023 target, strict mode, and Vitest/Node types.

Mobile:

- TypeScript extends Expo’s base config and is strict.
- ESLint uses `eslint-config-expo/flat`.
- No mobile test script or mobile OAuth test files were found.

### Relevant existing OAuth tests

Verified backend tests include:

- `backend/src/auth/oauth.controller.spec.ts`: delegates Facebook login, Facebook account linking, Google ID-token login, Google exchange, and account-linking methods.
- `backend/src/auth/services/oauth.service.spec.ts`: tests Facebook account linking, Facebook account-creation race handling, Google account linking/creation, Google PKCE exchange, and atomic code consumption.
- `backend/src/auth/guards/google-oauth-start.guard.spec.ts`: validates Google PKCE query fields, stores session values, saves the session, and maps session-save errors.
- `backend/src/auth/dto/dto.validation.spec.ts`: validates Google exchange DTO fields.

No dedicated Facebook token-service spec was found in the inspected source tree.

### Exact existing commands

Mobile:

```powershell
npm run lint
npx tsc --noEmit
```

Backend:

```powershell
pnpm test
pnpm test:e2e
pnpm run lint
pnpm run build
```

The repository’s test setup requires `.env.test`; running backend tests without it would load that file, so tests were intentionally not executed for this inspection.

### Missing coverage

There is no mobile test coverage for:

- Redirect generation under Expo Go versus a development build.
- The `172.*` to `localhost` rewrite.
- Facebook state generation and returned-state mismatch.
- Facebook cancellation and browser dismissal.
- Query versus fragment parsing edge cases.
- Missing Facebook access token handling.
- Full Facebook redirect-to-backend handoff.

Backend coverage also lacks a dedicated Facebook token-service test for:

- Invalid debug-token response.
- App ID mismatch.
- Expired token.
- `/me` failure.
- `/me` identity mismatch.

## 6. Findings and Unknowns

### Facts directly verified in source

1. The app is Expo SDK 57 with Expo Router.
2. `mobile/app.json` configures slug `Music-Room` and scheme `musicroom`.
3. `expo-dev-client` and `react-native-fbsdk-next` are not installed.
4. Facebook login uses a manually constructed Facebook dialog URL, `response_type=token`, `state`, and a redirect from `Linking.createURL('/')`.
5. Facebook returns are parsed from both URL query and fragment parameters.
6. The client sends the returned access token to `POST /api/v1/auth/facebook`.
7. The backend verifies the token using Meta’s debug-token endpoint and an app access token constructed from server-side environment variables.
8. The backend checks token validity, configured app ID, expiry, and `/me` identity.
9. Facebook has no backend callback route in the inspected source.
10. Google has a separate backend callback and PKCE/login-code exchange flow.
11. Metro runs in Docker on published port `8081`; Nest runs in Docker on published port `3000`.
12. The checked-in emulator helper uses `adb reverse` for ports `8081` and `3000`.
13. No runtime redirect URI was observed.

### Facts reported by the user

1. The app is being tested with an Android Studio emulator and Expo Go.
2. The Facebook browser showed an error about no redirect URL/invalid OAuth redirect URL.
3. The user has a Meta app with Facebook Login configured.
4. The user has been working with a local Docker Compose environment.

These runtime reports were not independently reproduced in this inspection.

### Inferences

1. The Meta validation error is likely caused by the Facebook dialog receiving an Expo Go `exp://...` redirect URI that Meta does not accept as a valid configured OAuth redirect URI for this manual web flow.
2. The `musicroom` scheme in app config is not enough while the app is running inside Expo Go; Expo Go uses its own development URL format according to Expo’s SDK 57 Linking documentation.
3. Adding an inferred `exp://localhost:8081/--/` value to Meta is not sufficient unless it exactly equals the runtime redirect generated by `Linking.createURL('/')`, and Meta accepts that scheme for the selected product configuration.
4. The current direct implicit-token flow is intentionally compatible with the backend’s existing `POST /api/v1/auth/facebook` contract, but it needs a redirect that both Meta accepts and Expo can return to.
5. The Facebook branch calls the helper `generatePKCE`, but PKCE is not used in the Facebook request. Only state is used. This is naming ambiguity, not proof of a vulnerability by itself.

### Information requiring runtime confirmation

- The exact value returned by `Linking.createURL('/')` in this Expo Go/container/emulator setup.
- The exact URL encoded as the `redirect_uri` query parameter in the Facebook request.
- Whether the browser is returning a query response, a fragment response, or an error response.
- Whether the Android emulator can reach the selected API host/port.
- Whether Meta’s current Facebook Login product accepts the chosen redirect scheme for this client configuration.
- Whether the Facebook user is an app tester/developer while the Meta app is unpublished.
- Whether the token returned by Meta belongs to the same app ID configured on the backend.

Runtime confirmation should be performed only in a controlled environment and without logging complete authorization URLs, tokens, cookies, or headers. Starting Expo/backend may load environment files, so that was intentionally left as a follow-up.

### Security observations

- The Facebook app secret is correctly referenced only by backend source; it must remain server-side.
- The backend performs server-side token inspection and app-ID matching before creating a Music Room session.
- The client checks returned Facebook state only when a state is present. A robust fix should require a returned state and compare it exactly rather than accepting a missing state.
- The client uses an implicit token response. Meta’s manual-flow documentation says code responses are useful when the server handles the token and client secrets must remain server-side. Any redesign should avoid placing an app secret in the mobile bundle.
- The current code has no explicit mobile test for browser cancellation/dismissal or malformed return URLs.
- The backend accepts a bearer-like access token in a JSON body and validates it server-side; it does not expose the app secret to the client.

## 7. Implementation Options

### Option A: Native Facebook SDK with an Expo development build

Use Meta’s supported native Facebook SDK integration through `react-native-fbsdk-next` or another currently supported provider integration, configured through Expo config plugins. This requires:

- Adding the native dependency with an Expo SDK 57-compatible install command.
- Adding the required Facebook app/native configuration to app config.
- Building an Android development build; Expo Go cannot load arbitrary native modules.
- Registering the Android package/signature settings in Meta.
- Preserving the backend `POST /api/v1/auth/facebook` contract if the SDK returns a user access token.

This is the most native solution, but it is a larger change and needs a development build rather than Expo Go.

### Option B: Backend HTTPS OAuth callback with a secure mobile handoff

Use a real HTTPS callback owned by the backend. The flow would be:

1. The mobile app starts Facebook login with a valid HTTPS `redirect_uri`.
2. Facebook redirects to the backend.
3. The backend exchanges/validates the result server-side without exposing the app secret.
4. The backend returns a short-lived, one-time handoff code to the mobile app through a controlled deep-link/development-build callback.
5. The mobile app exchanges the one-time code for a Music Room session.

This is a strong architecture for production, but it requires a reachable HTTPS callback and a new backend handoff endpoint or a carefully designed reuse of existing OAuth code infrastructure. Local HTTP localhost behavior should not be promoted to production.

### Option C: Browser-based manual flow with a stable supported redirect

Expo’s SDK 57 AuthSession/Linking docs provide redirect-generation APIs and note that Expo Go uses an `exp://` URL while development/production builds use the configured native scheme. A supported browser flow can use a stable redirect only when the provider accepts the URI and the app binary can receive it.

The current repository does not use `expo-auth-session` for Facebook, does not configure a stable HTTPS proxy callback, and does not have an `eas.json` development profile. The deprecated Expo auth proxy should not be selected as a default without verifying its current support and the app’s account/project configuration.

Regardless of option, preserve:

- Exact state checking.
- Server-side Facebook token verification.
- No Facebook app secret in mobile code.
- The existing `POST /api/v1/auth/facebook` contract where practical.
- Google’s existing backend callback and PKCE flow.

### Official references

Expo SDK 57 Linking:

- https://docs.expo.dev/versions/v57.0.0/sdk/linking/

Expo SDK 57 WebBrowser:

- https://docs.expo.dev/versions/v57.0.0/sdk/webbrowser/

Expo SDK 57 AuthSession:

- https://docs.expo.dev/versions/v57.0.0/sdk/auth-session/

Expo Facebook authentication guidance:

- https://docs.expo.dev/guides/facebook-authentication.md

Expo development environment/build guidance:

- https://docs.expo.dev/versions/v57.0.0/get-started/set-up-your-environment/

Meta manual Facebook Login flow:

- https://developers.facebook.com/docs/facebook-login/guides/advanced/manual-flow/

Meta Facebook Login documentation index:

- https://developers.facebook.com/documentation/facebook-login/llms.txt

## Files Not Inspected

- All `.env` files and environment-file variants were deliberately not opened, including root, backend, and mobile environment files.
- No `mobile/eas.json` was found, so there were no EAS build profiles to inspect.
- No runtime browser request, Expo runtime output, Docker resolved configuration, emulator state, or access token was inspected.
- No application or test command was executed because the backend test setup explicitly loads `.env.test`, and the task prohibited commands that could load environment files.

Report path: `FACEBOOK_LOGIN_DIAGNOSTIC.md`
