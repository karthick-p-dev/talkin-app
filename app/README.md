# app

Expo app (TypeScript, Jest).

## Commands

- `npm ci && npm test` installs and runs the tests.
- `npm run web:build` builds the web app into `dist/`. For a same-origin build that uses the proxy, run `EXPO_PUBLIC_API_URL= npm run web:build`.
- `npm run web:serve` serves `dist/` on http://127.0.0.1:8081 (`PORT` changes it). Requests to `/api` go to `EXPO_PUBLIC_API_URL` or http://127.0.0.1:8080.
