# SpeakUp — Advanced Features Architecture

## Delivered modules

### 1. Advanced Speech Analysis

Frontend:
- `src/lib/advanced-analysis.ts` — deterministic, local estimates for clarity, structure, vocabulary diversity and content completeness.
- `src/components/TrainSection.tsx` — builds the report and displays the expanded rubric.
- `src/lib/types.ts` — shared report and session fields.

AI layer:
- `POST /api/speech/coach` in `backend/server.js` — optional AI feedback for grammar and argumentation, plus audience reactions.
- The request is made only when the signed-in user explicitly checks the AI-consent box.
- The browser transcript is sent; raw microphone audio is not sent by this feature.
- Without consent or an available AI provider, the UI uses clearly labelled local estimates. Grammar and argumentation remain unavailable rather than being fabricated.

### 2. AI Virtual Audience

- `src/components/VirtualAudience.tsx` — renders three audience members and their reactions.
- `src/lib/advanced-analysis.ts` — local demo reactions when AI is unavailable or not authorized.
- `POST /api/speech/coach` — produces three contextual reactions when AI is enabled.
- The UI labels AI-generated feedback separately from the local simulation. It does not claim that simulated reactions are real people.

### 3. Advanced Analytics

- `src/components/AdvancedAnalytics.tsx` — average score, average words per minute, recorded practice time, score change, recent score chart and average quality dimensions.
- `src/components/ProgressSection.tsx` — embeds the analytics panel in the existing progress area.
- `backend/server.js` — stores optional metadata on each new session while retaining compatibility with old session records.

## API contract

`POST /api/speech/coach`

Headers:
- `Authorization: Bearer <existing SpeakUp token>`
- `Content-Type: application/json`

Request:

```json
{
  "text": "The user's speech transcript",
  "lang": "uz"
}
```

Response:

```json
{
  "feedback": {
    "clarity": 0,
    "structure": 0,
    "vocabulary": 0,
    "completeness": 0,
    "grammar": 0,
    "argumentation": 0,
    "strengths": [],
    "improvements": [],
    "summary": "",
    "source": "ai"
  },
  "audience": [
    { "name": "Maya", "role": "audience.peer", "reaction": "...", "mood": "engaged" },
    { "name": "Aziz", "role": "audience.analyst", "reaction": "...", "mood": "thinking" },
    { "name": "Sam", "role": "audience.listener", "reaction": "...", "mood": "engaged" }
  ]
}
```

The values above describe the response shape, not fixed scores. The endpoint validates the AI response, limits transcript length, requires authentication and applies an IP-based request limit plus the existing daily AI counter.

## Environment

Set `MONGODB_URI` and `MONGODB_DB` as before. To enable AI, set at least one of:
- `GEMINI_API_KEY` and optionally `GEMINI_MODEL`

Never commit real `.env` files or API keys. Use `.env.example` as a template. For local standalone backend configuration, copy `backend/.env.example` to `backend/.env`.

## Verification

- `node --check backend/server.js`
- `npm run test:features`
- TypeScript/TSX transpilation check was run for all source files.

A full `next build` / full type check requires the project's complete npm dependencies. The dependency installation in the editing environment could not finish, so a production build could not be honestly marked as verified here.


### 4. Audio recordings and community feedback

- Every practice records microphone audio in the browser with `MediaRecorder` when supported.
- The learner can cancel an active take with **Reset**; cancelled audio and transcript are discarded and no analysis is started.
- A completed recording can be saved as `private` (owner-only) or `public` (available to signed-in community members).
- Public recordings can be played by other signed-in learners and receive text comments.
- Audio uploads are limited to 2 MB per recording; the shared database retains up to 8 MB of recordings in total to protect the single-document MongoDB design.
- Audio is uploaded only after the learner presses Save. The speech-coach endpoint receives the transcript and a small microphone loudness/pause summary, not the audio file.
- The AI's intonation/voice-delivery scores are therefore estimates from loudness dynamics and pauses. They do not detect exact pitch contour, phoneme pronunciation, or acoustic voice defects. Full acoustic intonation analysis requires a dedicated audio-capable model/service.


### 5. Private-by-default audio, deletion, AI partner fallback

- After the transcript is captured, the recording is saved automatically as **private** (owner-only). `GET /api/audios/mine` lists the owner's private and public recordings with transcripts.
- The owner can switch a recording between private/public (`POST /api/audios/:id/visibility`) and delete it (`DELETE /api/audios/:id`). An admin may delete only public recordings (moderation); deleting a user removes their recordings.
- With MongoDB, recordings live in a separate `audios` collection (limit 30 per user, 2 MB each); old recordings from the single state document are migrated on start.
- The AI partner uses Gemini if a key is set. If none works it falls back to a simple built-in question mode (labelled in the UI). Voice: Aisha if `AISHA_API_KEY` is set, otherwise the browser's speech synthesis.
