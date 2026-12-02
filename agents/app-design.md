# App design (decided 2026-12-02)

Look: Apple-style. White background, near-black text, frosted white glass, soft shadows.
Colour only where it means something. Reference (approved 2026-12-02): `~/talkin-app/design/apple.html` (Light) and `design/apple-dark.html` (Dark).

## Tokens (`src/theme/`)

| Token | Light | Dark |
|---|---|---|
| bg | #F5F5F7 | #000000 |
| surface (screen) | #FBFBFD | #0C0C0E |
| glass | rgba(255,255,255,0.62), blur 20 | rgba(255,255,255,0.08), blur 20 |
| glassBorder | rgba(0,0,0,0.06) | rgba(255,255,255,0.16) |
| text | #1D1D1F | #F5F5F7 |
| textMuted | #6E6E73 | #A1A1A6 |
| accent (primary button, my bubble) | #1D1D1F | #F5F5F7 |
| onAccent | #FFFFFF | #1D1D1F |
| avatar | grey gradient #A1A1A6 to #7C7C80 | same |
| speak chip | bg #E8F8EC, text #1E7A3A | green tint |
| online dot | #34C759 | #30D158 |
| their bubble | #E9E9EB | rgba(118,118,128,0.24) |
| learning chip | outline 1px text colour, no fill | same |
| fill (fields, grouped lists) | #F2F2F7 | rgba(118,118,128,0.24) |
| danger | #FF3B30 | #FF453A |

Accent is a theme setting, so "Apple blue" (#0071E3) or other colour sets plug in later with no screen change.
Spacing: 4, 8, 12, 16, 24. Radius: chip full pill, input 14, button 16, card 20, bubble 18 (tail corner 5). Font: system (SF on iOS, Roboto on Android). Large title 30/700 (iOS style), title 17/600, body 14/400, small 11.
Shadow: y1 blur2 4% plus y8 blur24 6%.

## Framework: thin screens, parts with one job

```
app/src/
  theme/       tokens, ThemeProvider, useTheme
  ui/          GlassCard, Button, Avatar, Chip, TextField, MessageBubble, TabBar (no API calls)
  api/         client.ts (token + refresh), one file per backend area
  auth/        AuthProvider interface: google, meta, email
  features/    auth, profile, home, chats, chat, search, me (screens + hooks per feature)
  navigation/  one file: auth stack, main tabs
  config.ts
```

Rules: screens use only `ui/` parts and `useTheme()`, never raw colours. Screens call the backend only through `api/`. A new feature is a new folder in `features/`.

## Screens (MVP)

0 Sign in · 1 Profile basics · 2 Languages and interests · 3 Home (stories row + people cards) · 4 Chats · 5 Chat (translation line under each message) · 6 Other profile · 7 Me · 8 Search · 9 Settings · 10 Report and block.
Tabs: Home, Search, Chats, Me. Stories row = people you follow in MVP; real stories in V2.

Tab bar: floating frosted glass pill, 14 px from screen edges. Lists: iOS inset grouped style.

## Icons (decided 2026-12-02)

No emoji in the UI. Use line icons, 1.8 stroke, rounded ends, in the text colour.
App: `Ionicons` (outline set) from `@expo/vector-icons`, which ships with Expo, wrapped in one `ui/Icon.tsx` so the set can be swapped later.
Emoji only appear inside what users type (messages, intro). Country flags stay as flag emoji until a flag-icon set is chosen.
