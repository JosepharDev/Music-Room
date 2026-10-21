# Music Room

Music Room is composed of a NestJS backend, PostgreSQL, and an Expo mobile app.

## Run the complete stack with Docker

1. Create the local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Build and start PostgreSQL, the backend, and the Expo bundler:

   ```powershell
   docker compose up --build
   ```

   The backend is available at `http://localhost:3000` and Expo Metro at
   `http://localhost:8081`.

3. Run the database migrations manually when needed:

   ```powershell
   docker compose exec backend pnpm exec prisma migrate deploy --config ./prisma7.config.ts
   ```

4. Stop the stack:

   ```powershell
   docker compose down
   ```

To remove the PostgreSQL data volume as well, use
`docker compose down -v`. This permanently deletes the local database.

The mobile container runs the Expo development server; Docker does not produce
an Android or iOS binary. Use an Expo development build or Expo Go to open the
Metro server. For a physical device, set `EXPO_PUBLIC_API_URL` in `.env` to the
computer's LAN address, for example `http://192.168.1.20:3000`.

## Run without Docker

### Facebook login on an Android emulator

Facebook login uses a native SDK and requires a development build, not Expo Go.

1. Set `FACEBOOK_APP_ID` and `FACEBOOK_CLIENT_TOKEN` in the root `.env`.
   Get the client token from Meta App settings > Advanced. It is different from
   `FACEBOOK_APP_SECRET`, which must remain backend-only.
2. In Meta, configure Android with package `com.musicroom.app`, activity
   `com.musicroom.app.MainActivity`, and the key hash of the certificate used
   to sign the build. In development mode, use a Facebook app tester/admin account.
3. Start PostgreSQL and the backend with `docker compose up -d postgres backend`.
4. From `mobile/`, run `npx expo prebuild --platform android --no-install` after
   setting Facebook configuration, then `npx expo run:android --device` with an
   emulator running. Android SDK and Java must be available in the shell.
5. If the API URL is `http://localhost:3000`, run `adb reverse tcp:3000 tcp:3000`
   for the emulator so requests reach the backend on your computer.

For later JavaScript/UI changes, run `npx expo start --dev-client`. Rebuild after
changing native libraries or native app configuration.

Alternatively, `mobile/eas.json` includes an Android development APK profile for
`npx eas-cli@latest build --platform android --profile development`. Configure
the Facebook App ID and Client Token in the EAS build environment as well;
the local ignored `.env` is not a substitute for cloud build configuration.

See [backend/](./backend/) and [mobile/](./mobile/) for the service-specific
development commands and environment templates.
