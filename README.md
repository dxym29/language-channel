# Language Channel — TH–ZH–MY Automation

A Windows-first Node.js project for generating Thai, Chinese and Myanmar language-learning cartoon dialogue videos.

## Project design

- Gemini generates short, practical dialogue scripts in strict JSON.
- Each dialogue line is stored separately so one failed API request does not destroy the whole batch.
- TTS creates individual audio files per dialogue line and language.
- Character A and B use separate configurable voices.
- FFmpeg will compose the finished vertical 1080×1920 video from the audio, character artwork, backgrounds and subtitles.
- Generated media is kept locally; publishing is a manual review step.

## Windows requirements

- Node.js 20 or newer
- FFmpeg and FFprobe (needed for the upcoming video-render stage)
- Gemini API key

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

Put your Gemini API key in `.env`. Never upload this file to GitHub.

## Current implementation status

Implemented:
- Gemini dialogue JSON generation
- Resume-safe script generation
- Per-line TTS request pipeline with separate A/B voice settings
- WAV output folder structure

Not yet implemented:
- Verified provider/voice coverage and listening-quality tests for all three languages
- TTS provider fallback (important if a provider lacks natural Burmese speech)
- Character art and scene assets
- Timed subtitles and FFmpeg video rendering
- Automated upload (intentionally deferred; videos should be reviewed first)

## Important voice-quality note

The TTS stage is an integration scaffold, not yet a confirmed production voice solution. Burmese, Thai and Chinese output must be tested on real sample sentences before choosing a paid or long-term provider. Keep generated audio only after checking pronunciation and tone.
