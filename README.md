<div align="center">

# 🎵 Music Room

**Listen together. Decide together.**

Start a room, let everyone vote for the next track, and build playlists with friends in real time.<br>
One codebase for Android, iOS and the web.

![Expo](https://img.shields.io/badge/Expo-57-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-0.86-20232A?logo=react&logoColor=61DAFB)
![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)

[Features](#features) · [Screenshots](#screenshots) · [Quick start](#quick-start) · [Architecture](#architecture) · [API](#api) · [Testing](#testing)

<img src="docs/screenshots/web/welcome.png" alt="Music Room web landing page" width="100%">

</div>

## Features

| | |
| --- | --- |
| 🗳️ **Live voting rooms** | Suggest songs and vote. The queue is ranked by votes, and the host advances playback. |
| 🎚️ **Collaborative playlists** | Add, reorder and remove tracks together, with version checks to catch conflicting edits. |
| 📍 **Flexible voting rules** | Open to everyone, invited guests only, or limited to a place and time window. |
| 🎧 **Audius streaming** | Browse trending tracks, search the Audius catalogue and play music in the app. |
| 📥 **Offline music** | Download tracks and play them without a connection. |
| 👥 **Friends** | Find people, send requests, and invite friends to rooms and playlists. |
| 🔒 **Per-field privacy** | Make each profile field public, friends-only or private. |
| 🔑 **Sign in your way** | Email and password, Google, Facebook or 42 Intra. |

## Screenshots

### Mobile

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile/welcome.png" alt="Welcome screen" width="240"><br><b>Welcome</b></td>
    <td align="center"><img src="docs/screenshots/mobile/home.png" alt="Home screen with active rooms and trending tracks" width="240"><br><b>Home</b></td>
    <td align="center"><img src="docs/screenshots/mobile/suggest-song.png" alt="Song picker with trending Audius tracks" width="240"><br><b>Suggest a song</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile/create-room.png" alt="Room visibility and voting options" width="240"><br><b>Create a room</b></td>
    <td align="center"><img src="docs/screenshots/mobile/create-playlist.png" alt="Playlist visibility and editing options" width="240"><br><b>Create a playlist</b></td>
    <td align="center"><img src="docs/screenshots/mobile/offline.png" alt="Downloaded tracks" width="240"><br><b>Offline music</b></td>
  </tr>
</table>

### Web

**A live room: now playing, and what's next by votes**

<img src="docs/screenshots/web/room.png" alt="Room page with the current track and a queue ranked by votes" width="100%">

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/web/home.png" alt="Web home page"><br><b>Home</b></td>
    <td align="center" width="50%"><img src="docs/screenshots/web/playlist.png" alt="Web playlist editor"><br><b>Playlist editor</b></td>
  </tr>
</table>

<sub>Signed-in web screenshots use demo data.</sub>

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Compose. To run the app outside Docker, you also need Node.js 22 and npm.

**1. Clone and create your environment files**

```sh
git clone https://github.com/JosepharDev/Music-Room.git
cd Music-Room
cp .env.example .env
cp mobile/.env.example mobile/.env
```

**2. Fill in the root `.env`**

- The Compose file creates the database with user `postgres` and password `postgres`, so set:

  ```env
  DATABASE_URL=postgresql://postgres:postgres@postgres:5432/music_room_db?schema=public
  ```

- Generate a separate value for each of `JWT_SECRET`, `OTP_HASH_SECRET` and `OAUTH_SESSION_SECRET`:

  ```sh
  openssl rand -hex 32
  ```

- Set the `GOOGLE_*` values. The API needs them to start.
- Set the `SMTP_*` values so that verification and password-reset emails can be sent.

**3. Start everything**

```sh
docker compose up --build
```

| Service | URL |
| --- | --- |
| Web app | http://localhost:8081 |
| API | http://localhost:3000 |
| API docs | http://localhost:3000/api/docs |

Database migrations run automatically when the API starts.

### Run on a phone

Run Expo on your computer rather than in Docker, so that your phone can reach it:

```sh
docker compose up --build postgres backend
```

In `mobile/.env`, set `EXPO_PUBLIC_API_URL` to your computer's local IP address, for example `http://192.168.0.100:3000`. Then, in a second terminal:

```sh
cd mobile
npm install
npx expo run:android   # or: npx expo run:ios (macOS only)
```

This creates a development build, which native Facebook sign-in requires; Expo Go does not include the Facebook SDK.

<details>
<summary><b>Environment variables</b></summary>

<br>

Root `.env`:

| Variable | Required | Purpose |
| --- | :---: | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection. The host is `postgres` inside Compose. |
| `JWT_SECRET` | Yes | Signs access tokens |
| `OTP_HASH_SECRET` | Yes | Hashes one-time codes |
| `OAUTH_SESSION_SECRET` | Yes | Signs the OAuth session |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Yes | Google sign-in |
| `SMTP_*` | For email | Verification and password-reset emails |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `FACEBOOK_CLIENT_TOKEN` | No | Facebook sign-in |
| `FORTYTWO_CLIENT_ID`, `FORTYTWO_CLIENT_SECRET`, `FORTYTWO_CALLBACK_URL` | No | 42 Intra sign-in |
| `MOBILE_OAUTH_REDIRECT_URI` | No | Overrides the mobile OAuth redirect |
| `AUDIUS_API_KEY` | No | Audius key, passed to the app by Compose |
| `EXPO_PUBLIC_API_URL` | No | API address used by the app. Defaults to `http://localhost:3000`. |

`mobile/.env`, when running Expo outside Docker:

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | API address |
| `EXPO_PUBLIC_FACEBOOK_APP_ID` | Facebook sign-in |
| `FACEBOOK_CLIENT_TOKEN` | Facebook sign-in in native builds |
| `EXPO_PUBLIC_AUDIUS_API_KEY` | Optional Audius key |

> [!WARNING]
> `EXPO_PUBLIC_` values are bundled into the app and visible to anyone. Never put a server secret in one.

</details>

<details>
<summary><b>Troubleshooting</b></summary>

<br>

- **The API cannot log in to the database.** `DATABASE_URL` must match the credentials the database volume was first created with. Changing the Compose values later does not change an existing password.
- **The phone cannot reach the API.** `localhost` on a phone means the phone itself, so use your computer's local IP. Firewalls, WSL networking and Wi-Fi isolation can also block access. An Expo tunnel exposes Metro only, not the API.
- **Inspect the database:**

  ```sh
  docker compose exec postgres psql -U postgres -d music_room_db
  ```

</details>

## Architecture

```mermaid
flowchart LR
    App["Expo app<br/>Android · iOS · Web"]
    API["NestJS API"]
    WS["Socket.IO gateway"]
    DB[("PostgreSQL")]
    Audius["Audius"]
    OAuth["Google · Facebook · 42"]
    Mail["SMTP"]

    App -->|REST| API
    App <-->|live updates| WS
    App -->|search and stream| Audius
    API --> WS
    API -->|Prisma| DB
    API --> OAuth
    API --> Mail
```

| Layer | Technology |
| --- | --- |
| App | Expo, React Native, Expo Router, Zustand, Expo Audio |
| API | NestJS, Passport, class-validator, Throttler |
| Real time | Socket.IO |
| Data | PostgreSQL, Prisma |
| Tooling | Docker Compose, Vitest, Oxlint, ESLint |

**How it holds together**

- **Shared state stays consistent.** Room changes lock the room's row in the database. Playback and playlist edits also check a version number, so a stale request is rejected instead of overwriting newer changes.
- **One vote per person.** A database constraint allows each user a single vote per track.
- **Voting rules run on the server.** Invitations, distance from the venue and the time window are checked by the API, not only in the app.
- **Sessions are short-lived.** Access tokens last 15 minutes. Refresh tokens rotate on use and are stored only as hashes.

### Project structure

```text
Music-Room/
├── backend/
│   ├── prisma/            # Schema and migrations
│   ├── src/
│   │   ├── auth/          # Email, OAuth, sessions, one-time codes
│   │   ├── friends/       # Search, requests, friendships
│   │   ├── music-events/  # Rooms, suggestions, votes, playback
│   │   ├── playlists/     # Collaborative playlists
│   │   ├── profiles/      # Profiles and field visibility
│   │   └── realtime/      # Socket.IO gateway
│   └── test/              # End-to-end tests
├── mobile/
│   └── src/
│       ├── app/           # Screens; *.web.tsx are the browser versions
│       ├── api/           # API client
│       ├── components/    # Shared UI
│       ├── lib/           # Audio, Audius, offline, location, real time
│       └── store/         # Auth state
└── docker-compose.yml
```

## API

With the API running, browse the interactive docs at [`/api/docs`](http://localhost:3000/api/docs) or get the OpenAPI document from [`/api/docs/openapi.json`](http://localhost:3000/api/docs/openapi.json).

| Base path | Covers |
| --- | --- |
| `/api/v1/auth` | Registration, sign-in, tokens, email verification, password reset, OAuth |
| `/api/v1/profiles` | Your profile and other users' visible fields |
| `/api/v1/friends` | Friends, requests and user search |
| `/api/v1/music-events` | Rooms, invitations, suggestions, votes and playback |
| `/api/v1/playlists` | Playlists, invitations, tracks and ordering |

Live updates use the `/realtime` Socket.IO namespace. Clients send `event:join` or `playlist:join`, then receive events such as `event:updated` and `playlist:updated`.

## Testing

```sh
# Backend
cd backend
pnpm install
pnpm test
pnpm run lint
pnpm run build

# App, from the repository root
cd mobile
npm run lint
npx tsc --noEmit
```

`pnpm test:e2e` runs the end-to-end tests. Point it at a dedicated test database, never one with data you want to keep.

`pnpm benchmark:ramp-up` measures latency and errors for authenticated room-list requests. It needs a test account's token in `BENCHMARK_ACCESS_TOKEN`, and is not a full capacity test.

## License

See [LICENSE](LICENSE).
