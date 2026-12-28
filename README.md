# Desi-Shop — Meera Vastra Bhandar

A voice shopping demo. Talk to Meera, a 3D shopkeeper who asks about the occasion, your budget and your taste, then shows clothes that fit and tells you about them.

[![Meera showing an Anarkali suit](public/demo-poster.jpg)](https://cdn.jsdelivr.net/gh/heysagnik/desi-shop@main/video.mp4)

**[Play the demo video](https://cdn.jsdelivr.net/gh/heysagnik/desi-shop@main/video.mp4)** (2 minutes)

## Project note

**Who it's for, and why this use case.** 
Its for the D2C Indian brands who want to improve their customer experience with avatar interacting live with the customer bringing the same tradional experience of a shopkeeper to the online world. without the shop keeper site feels less lively.So I picked this use case to show how a voice assistant can be used to improve the customer experience.


**What broke, and what I did about it.**
- One sentence sometimes reached the model twice. The recognizer confirmed words after they had been sent, with new timestamps, so I now match the last sent word too.
- Tapping the mic while it loaded started a second listener. Extra taps are now ignored.
- Replies were long and full of filler Hindi. I limited them to one or two plain sentences.
- Meera offered sizes and cash payment that didn't exist. I told the prompt what the shop has and added a receipt page.
- NeuTTS ran in the browser, but was too slow on fewer CPU threads, so it stayed on the server.

**What the other person said or did when they tried it.** the other person said the avatar was very lively , the voice quality could be improved. (I too agree)

**With one more week.** Within a week, i would devlope avatar agent as a plug and play solution for D2C brands to integrate directly into their website and improve the customer experience.

**Tools and AI systems.** Built with Claude Code in OpenCode (Claude Sonnet and Opus). The app runs on `gpt-oss` through Groq, tinyasr for speech to text and NeuTTS Mini 1 for the voice, with Next.js, three.js and the Microsoft Rocketbox avatar.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Mic([Microphone]) --> ASR[tinyasr<br>speech to text]
    Typing([Typing]) --> Chat
    ASR --> Chat[Conversation]
    Chat --> Shelf[Product shelf]
    Player[Audio player] --> Avatar[3D Meera<br>lipsync]
  end
  subgraph Vercel
    LLM["/api/chat"]
    TTS["/api/speak<br>NeuTTS Mini 1"]
  end
  Chat -- messages --> LLM
  LLM -- streamed reply --> Chat
  Chat -- sentence --> TTS
  TTS -- streamed audio --> Player
  LLM --> Groq[Groq, then<br>local rules]
```

## How a turn works

1. **Listen.** tinyasr runs in the browser as WebAssembly, so microphone audio stays on your device. A turn ends when its model detects you've finished, or after 1.2 seconds without new words.
2. **Think.** The text and recent history go to `/api/chat`, which adds Meera's instructions and the stock list and streams back a reply. It tries `gpt-oss-120b`, then `gpt-oss-20b` on Groq, then a rule-based fallback.
3. **Act.** The reply carries hidden tags such as `[[show:id]]` and `[[focus:id]]` that update the shelf. The rest is split into sentences.
4. **Speak.** Each sentence goes to `/api/speak`. Audio plays as it arrives and drives Meera's lips.

| Part | Code |
|---|---|
| Avatar, lipsync, gestures (three.js) | `components/avatar` |
| Shop page and garment drawings | `components/{site,stage,catalog,garment}` |
| Conversation flow | `hooks/useConversation.ts` |
| Speech in and out | `lib/voice`, `public/asr`, `api/speak.py` |
| Prompt, fallback rules, reply parsing | `lib/brain`, `app/api/chat` |
| Stock (24 items) | `data/catalog.ts` |

## What it can do

- Talk by voice or typing, and interrupt Meera while she's speaking
- Recommend from the stock by occasion, budget, colour, style and who it's for
- Show up to four picks and explain any one you tap
- Browse by category and occasion
- Say you're ready to check out and get a receipt
- Animate Meera: lipsync, blinking, namaste and gestures
- Fit phone and desktop screens

## Limitations

- **Demo shop:** the products are made up and drawn in code. Checkout shows a receipt, but there is no payment.
- **English only,** with no Indian-accented stock voice. Indian words can be mispronounced.
- **Recognition mistakes:** noise or accents can cause wrong words, and speaker echo can be mistaken for you. Headphones help.
- **No memory:** the chat is lost on reload, and only the last 16 messages are sent to the model.
- **Rate limits:** Groq's free tier allows 8,000 tokens a minute per model, about five turns. After that, replies can be slower or simpler.
- **Slow first use:** the browser downloads about 35 MB for speech recognition, and the voice model takes time to load.
- **No abuse protection:** `/api/chat` and `/api/speak` have no rate limit, so anyone can spend your quota.

## Run locally

Needs Node and Python. Create `.env.local` with `GROQ_API_KEY` and `HF_TOKEN` (accept the NeuTTS Mini 1 terms on Hugging Face first).

```powershell
npm run setup   # first time only
npm run dev     # site and voice together
```

Optional settings: `TTS_VOICE` (default `carmen`), `LLM_MODEL`.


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
