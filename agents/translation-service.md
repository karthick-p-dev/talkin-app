# Translation service (our own AI)

The backend calls it when `talkin.translation.provider=http` (stub is the default, azure still works).

## Settings (env only)

| Env | Meaning |
|---|---|
| `TALKIN_TRANSLATION_PROVIDER=http` | choose this provider |
| `TALKIN_TRANSLATION_URL` | base URL of the service. Required: startup fails without it |
| `TALKIN_TRANSLATION_TOKEN` | optional, sent as `Authorization: Bearer <token>` |
| `TALKIN_TRANSLATION_HTTP_TIMEOUT_MS` | default 10000 |
| `TALKIN_TRANSLATION_DAILY_CHARS` | per-person daily limit, default 10000 |

## Contract

`POST {url}/translate`, `Content-Type: application/json`

    {"text": "hello", "target": "ja", "source": null}

`source` is `null` (detect) or a code such as `"en"`. Backend sends `null`.

Answer `200`:

    {"translated": "こんにちは", "detected": "en"}

Any other status, a bad body, or no answer in 10 s is a failure.

## What the app sees

| Case | Answer |
|---|---|
| service fails or times out | `503 {code: TRANSLATE_UNAVAILABLE}`. No characters used, nothing cached |
| daily limit reached | `429 {code: TRANSLATE_LIMIT, limit, used}` |
| text over 1000 chars | `400 {code: TOO_LONG}` |
