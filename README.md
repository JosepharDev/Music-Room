# Music Room

Music Room is an Expo app for mobile and web, backed by a NestJS API and PostgreSQL. Members can manage friends, create rooms, vote on songs, and collaborate on playlists. The Expo Router screens are in `mobile/src/app`; `.web.tsx` files adapt screens for the browser.

## Local setup

1. Copy `.env.example` to `.env` at the repository root and fill in the required values. Generate separate random secrets for `JWT_SECRET`, `OTP_HASH_SECRET` and `OAUTH_SESSION_SECRET`. Google OAuth configuration is required for the API to start. Configure SMTP to send verification and reset emails.
2. Choose a PostgreSQL user and password and set `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`. Use the same credentials and database name in `DATABASE_URL`; the hostname inside Compose is `postgres`.
3. From the root, start the API and database:

   ```sh
   docker compose up --build postgres backend
   ```

   On an existing PostgreSQL volume, the `POSTGRES_*` values must match the credentials and database already created in that volume. Changing these values does not change an existing database password.

4. Copy `mobile/.env.example` to `mobile/.env`, set `EXPO_PUBLIC_API_URL`, then in `mobile` run:

   ```sh
   npm install
   npx expo start
   ```

   Press `w` for the browser, or open the QR code with Expo Go or a compatible development build. The browser on the same computer can use `http://localhost:3000`. A physical phone needs a reachable computer address, for example `http://192.168.0.100:3000`; use your actual local IP. WSL networking, firewalls, or Wi-Fi isolation can require additional configuration. The Expo tunnel only connects the app to Metro; it does not expose the API.

`docker compose up --build` can also start the Expo container, but its default `REACT_NATIVE_PACKAGER_HOSTNAME=localhost` is intended for the local browser and needs to be changed for access from a phone.

The database is not exposed on a host port. Access it with:

```sh
docker compose exec postgres psql -U postgres -d music_room_db
```

Replace the username or database name if you configured different values. In `psql`, `\dt` lists tables, `SELECT * FROM "User";` displays users, and `\q` exits.

## Social login

For Facebook on web, set `EXPO_PUBLIC_FACEBOOK_APP_ID` in `mobile/.env`. Native Facebook sign-in also requires `FACEBOOK_CLIENT_TOKEN` and a native development build built with those values in the build environment. Expo Go does not include the Facebook native SDK. Server-side provider secrets belong only in the root `.env`, never in an `EXPO_PUBLIC_` variable. If credentials were committed previously, remove them from Git history through a coordinated repository cleanup and rotate them with the provider.

## Checks

Run `npm run lint` and `npx tsc --noEmit` in `mobile`. The backend uses pnpm: run `pnpm test`, `pnpm run lint` and `pnpm run build` in `backend`. Integration tests require a dedicated test database; do not point them at a database containing data you need.

The backend ramp-up command requires `BENCHMARK_ACCESS_TOKEN` for a test account. It measures authenticated room-list requests and reports latency and errors; it is not a full multi-user capacity or real-time workload test.
