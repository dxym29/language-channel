# Language Channel — TH–ZH–MY Automation

A Windows-first Node.js project for generating Thai, Chinese and Myanmar language-learning cartoon dialogue videos.

## Project design

- Gemini generates short, practical dialogue scripts in strict JSON.
- Each dialogue line is stored separately so a failed TTS request does not destroy the whole batch.
- Choose a TTS provider in `.env`: **Edge TTS (free)** or **ElevenLabs (limited free quota)**.
- Character A and B use separate configurable voices for each language.
- Audio is saved as individual MP3 files, grouped by script and language.
- FFmpeg will compose the finished vertical 1080×1920 video from audio, character artwork, backgrounds and subtitles.
- Generated media stays local; publishing is a manual review step.

## Windows requirements

- Node.js 20 or newer
- FFmpeg and FFprobe (needed for the upcoming video-render stage)
- Gemini API key for script generation

## PowerShell setup

```powershell
git clone https://github.com/dxym29/language-channel.git
cd language-channel
Copy-Item .env.example .env
notepad .env
npm install
npm run check
npm run gen
npm run tts
```

## Choose a TTS provider

Open `.env` and set:

- `TTS_PROVIDER=edge` — recommended default for a zero-cost workflow. No API key. Uses Microsoft Edge's online Read Aloud service through a community Node.js package; it is not an official Microsoft developer API and availability/limits can change.
- `TTS_PROVIDER=elevenlabs` — uses the ElevenLabs API. Add `ELEVENLABS_API_KEY` and six voice IDs (A/B for Burmese, Thai and Chinese). Start with the voices available in your account's default voice list; the Free API tier does not include Voice Library voices.

ElevenLabs currently lists 10,000 free API characters per month for standard models or 20,000 for Turbo-class models. This is a small testing allowance, not enough for large batches. The Free plan is for personal, non-commercial use and requires attribution to ElevenLabs. Check the current terms before using generated audio in monetized or client videos.

## Audio output

Each dialogue line is saved separately:

```text
output/audio/<script-id>/<language>/<line-number>_<A-or-B>.mp3
```

If a file already exists and is non-empty, it is skipped. This lets you resume a partially completed batch without paying or generating the same line again.

## Current implementation status

Implemented:
- Gemini dialogue JSON generation
- Resume-safe script generation
- Selectable Edge / ElevenLabs TTS providers
- Separate A/B voices per language
- Per-line MP3 audio output with resume support

Not yet implemented:
- Automated voice audition / quality scoring for all three languages
- Character art and scene assets
- Timed subtitles and FFmpeg video rendering
- Automated upload (intentionally deferred; videos should be reviewed first)

Test one short sample in each language before generating a large batch. Voice quality and pronunciation can vary by provider and voice.
