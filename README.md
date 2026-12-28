# Desi-Shop — Meera Vastra Bhandar

Talk to Meera, a lifelike 3D shopkeeper who asks about the occasion, the budget and your taste, then lays out clothes that fit.

## Pieces

| Part | Where it runs | Code |
|---|---|---|
| Avatar and lipsync | Browser (three.js) | `components/avatar` |
| Shop page and garment drawings | Browser (React, SVG) | `components/{site,stage,catalog,garment}` |
| Speech recognition (tinyasr) | Browser (WebAssembly) | `public/asr`, `lib/voice` |
| Brain (Groq, then Inferkit, then local rules) | Vercel function | `app/api/chat`, `lib/brain` |
| Voice (NeuTTS Mini 1) | Vercel Python function | `api/speak.py` |

## Run locally (Windows)

```powershell
npm run setup   # first time only
npm run dev     # site and voice together
```

`.env.local` needs `GROQ_API_KEY` and `HF_TOKEN` (accept the NeuTTS Mini 1 terms on Hugging Face first).
Optional: `TTS_VOICE` (default `carmen`), `LLM_MODEL`, `INFERKIT_API_KEY` with `INFERKIT_MODEL`.

## The avatar

`public/avatar/meera.glb` (2.6 MB, meshopt-compressed), two fine tiles for skin and cloth (`skin.webp` and `weave.webp`, 107 kB together) and the blurred shop behind her, `shop.webp`, are committed. To rebuild both:

```powershell
npm run build:avatar
```

This needs Node 22.18 or newer, because the script shares `components/avatar/limbs.ts` with the page. The first run downloads the source files into `node_modules/.cache/avatar`. Set `AVATAR_CACHE` to keep them elsewhere.

### Licences and credits

| File | Made from | Licence |
|---|---|---|
| `meera.glb` | [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox): head and hair of Business_Female_04, body of Female_Adult_08, five motion captures | [MIT](https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md), Copyright (c) 2020 Microsoft |
| `meera.glb` | glTF conversions of those two avatars from [avatar-studio](https://github.com/memoriesrohit/avatar-studio) | [MIT](https://github.com/memoriesrohit/avatar-studio/blob/main/LICENSE), Copyright (c) 2026 Rohit Biradar |
| `shop.webp`, kurta print, garment drawings | Drawn by this project's own code | Part of this project |

Both licences were read at their source on 28 December 2026. Their full text ships in `public/avatar/LICENSE.txt`.
Rocketbox asks to be cited: Gonzalez-Franco et al., "The Rocketbox Library and the Utility of Freely Available Rigged Avatars", Frontiers in Virtual Reality, 2020, [doi:10.3389/frvir.2020.561558](https://doi.org/10.3389/frvir.2020.561558).

If NeuTTS or tinyasr cannot load, the page says so and typing keeps working. NeuTTS is tried again with every sentence.

## Deploy to Vercel

Import the project and set `GROQ_API_KEY` and `HF_TOKEN`. The build downloads the recognition models.

Before going public:

- `/api/chat` and `/api/speak` have no rate limit, so anyone can spend your quota.
- tinyasr is GPL-3.0, and NeuTTS has its own licence. Check both for your use.
- Groq's free tier allows 8,000 tokens a minute per model, about five turns.
