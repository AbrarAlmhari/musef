<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-white.svg">
  <img src="public/logo-en.svg" alt="Musef" height="64">
</picture>

# مُسعف (Musef)

A student prototype that explains general first-aid steps from a photo, a chat or a voice conversation, in Arabic and English.

> **Student prototype. Not for real emergencies.** In an emergency, call an ambulance. In Saudi Arabia: **997**.

Built in 3 days at AIxIDEA, later reworked.

- **My role:** _to be filled in_
- **Teammates:** _to be filled in_

## Idea

People near an injured person may not know what to do first. Musef shows one clear step at a time, suggests household items when something is missing, and keeps the ambulance button on every screen.

## Screenshots

_To be added_

## Features

- **Photo:** take or choose a photo of an injury and get steps.
- **Chat:** describe what happened. The conversation is kept, and can be turned into a summary with steps.
- **Voice:** talk and hear the answer. If voice fails, the conversation continues in chat.
- **Steps:** one at a time, with read aloud and household alternatives.
- **Ambulance button:** opens the phone's dialer with the ambulance number for the chosen country.
- **Practice call:** a clearly labelled simulation that rings, then says the condition and location aloud on the device. Nobody is called.
- **History:** photos, results, written conversations and practice calls are saved on the device. They can be searched, continued, downloaded, deleted or turned off.
- **Profile:** optional name, photo, health notes, medications, address and personal contact.
- **Arabic and English**, with right-to-left layout and AI answers in the chosen language.
- **General safety advice** that works without AI.

## Honest by design

- The app never says that help was called or is on its way.
- Breathing and consciousness stay "Unknown" unless the user answers a question about them.
- If the AI fails, the app says so and shows the ambulance button and general advice. It never guesses a risk level.

## Privacy

- Photos, messages and voice are sent to Google Gemini. Google may keep and review them, depending on the Gemini plan.
- The Musef server passes photos and chats on without storing or logging them. Voice goes from the browser straight to Google.
- To limit use, the server counts visits under a scrambled ID that changes daily.
- The profile, settings and history stay in the browser. Only the age group, allergies, conditions and medications are sent to the AI, with the user's questions. Voice sound is not recorded.
- History can be turned off, and "Delete my data" removes everything saved in the browser.

## Tech

- React, TypeScript and Vite
- Vercel Functions for the server code in `api/` and `server/`
- Google Gemini: `gemini-3.6-flash` for photos and chat, `gemini-3.5-flash-lite` as backup, and `gemini-live-1` for voice
- Upstash Redis for usage limits
- Vitest for tests

The browser never receives the Gemini key. For voice, the server creates a token that works once, starts within a minute and is locked to Musef's model and instructions.

## Run it on your computer

You need Node.js 22 or newer and a [Gemini API key](https://aistudio.google.com/apikey).

1. Install the packages: `npm install`
2. Copy `.env.example` to `.env.local` and fill in `GEMINI_API_KEY`.
3. Turn on the secret check that runs before each commit: `git config core.hooksPath .githooks`
4. Start the app: `npm run dev`, then open http://localhost:3000

One command runs both the pages and the server code.

| Command | What it does |
|---|---|
| `npm test` | Runs the automated tests |
| `npm run build` | Checks the types and builds the site |
| `npm run scan` | Looks for secrets in the project and built files |

## Deploy on Vercel

| Variable | Who adds it |
|---|---|
| `GEMINI_API_KEY` | You |
| `ACCESS_CODE` | You. Visitors type it before using the AI, so choose a long one |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Added when you connect Upstash Redis to the project |
| `DAILY_AI_LIMIT`, `DAILY_VOICE_LIMIT` | Optional |

If the access code or Redis is missing, the AI features stay closed. Never add the Twilio values to Vercel.

## Limits

| | One visitor | Everyone |
|---|---|---|
| Photo, chat, summary, alternatives | 20 in 10 minutes, 80 a day | 400 a day |
| Voice sessions | 3 in 10 minutes, 6 a day | 18 a day |

- A voice session lasts up to 8 minutes.
- Google's own limits also apply and depend on the Gemini plan.
- The AI can be wrong. Do not use it in place of a doctor.
- The app needs an internet connection.

## Real phone calls (local demo only)

The public version only simulates a call. For a local demo, fill in the Twilio values in `.env.local` and set `ENABLE_REAL_CALLS=true`. The app then calls the one number in `DEMO_CALL_TO`, which should be your own phone. This code is in `local/` and is never deployed.
