# TH–ZH–MY Cartoon Language Video Maker

Windows-first Node.js automation for short Thai, Chinese and Myanmar dialogue-learning videos.

## The goal: one command

After the one-time setup, run:

```powershell
npm run start
```

Or double-click `START.bat`.

The pipeline generates dialogue with Gemini, creates A/B voices for all three languages, then renders vertical MP4 videos with timed subtitles.

## One-time setup

1. Install Node.js 20+ and FFmpeg (make sure `ffmpeg` and `ffprobe` work in Command Prompt).
2. Download this repository and open its folder.
3. Run `npm install`.
4. Copy `.env.example` to `.env` if it has not already been created.
5. Add your Gemini API key to `GEMINI_API_KEY` in `.env`.
6. Run `npm run start`.

The default TTS provider is Edge TTS, so no TTS key, Google Cloud project, billing account or credit card is required. Gemini script generation still requires a Gemini API key and is subject to the current free-tier limits for the account/model.

## TTS provider choices

In `.env`:

- `TTS_PROVIDER=edge`: default zero-cost choice, no API key. Uses Microsoft Edge online Read Aloud through the community `node-edge-tts` package. This is not an official Microsoft developer API; service availability and limits can change.
- `TTS_PROVIDER=elevenlabs`: optional ElevenLabs API. Set `ELEVENLABS_API_KEY` and the six voice IDs for A/B in Burmese, Thai and Chinese. Free quota is limited; check ElevenLabs' current plan, attribution and commercial-use terms before publishing.

The selected provider can be changed at any time without changing the dialogue JSON.

## Output

- `output/scripts/`: generated multilingual dialogue JSON.
- `output/audio/<episode>/<language>/`: individual MP3 lines, split by character.
- `output/videos/`: vertical 1080×1920 MP4 videos.
- `output/work/`: combined audio and subtitle working files.

The pipeline keeps successful scripts and audio. Re-running it skips completed audio lines and continues missing work.

## Current limitations

The renderer creates a clean static graphic background with timed subtitles and dialogue audio. Character illustration packs, richer scene animation, automatic topic scheduling and YouTube upload are not included yet. Review pronunciation, subtitle rendering and all videos before publishing.
