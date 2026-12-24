# مُسعف (Musef)

A student prototype that explains general first-aid steps from a photo, a chat or a voice conversation, in Arabic and English.

> **Student prototype. Not for real emergencies.** In an emergency, call an ambulance. In Saudi Arabia: **997**.

Built in 3 days at AIxIDEA, later reworked.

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

## Real phone calls (local demo only)

The public version only simulates a call. For a local demo, fill in the Twilio values in `.env.local` and set `ENABLE_REAL_CALLS=true`. The app then calls the one number in `DEMO_CALL_TO`, which should be your own phone. This code is in `local/` and is never deployed.
