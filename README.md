# Language Channel — TH–ZH–MY Automation

A Windows-friendly Node.js project for generating Thai–Chinese–Myanmar learning dialogues and rendering vertical cartoon-style videos.

## Planned pipeline

1. Add real-life topics to `data/topics.json`.
2. `npm run gen` — generate validated dialogue JSON with Gemini.
3. TTS layer — create separate voice tracks for speakers A and B in Thai, Chinese and Myanmar (provider adapter will be added after voice/provider selection).
4. Render layer — compose character PNGs, scene backgrounds, subtitles and audio with FFmpeg.
5. Keep finished videos in `output/review_pending/` for a short quality check before posting.

The project is designed for batch generation, resume-safe outputs, 1080×1920 video, and later cross-posting to YouTube Shorts, TikTok and Facebook Reels. It does not auto-publish videos.

## Requirements

- Node.js 20+
- FFmpeg + FFprobe installed and available in PATH
- Gemini API key

## Windows PowerShell setup

```powershell
git clone https://github.com/dxym29/language-channel.git
cd language-channel
Copy-Item .env.example .env
notepad .env
npm install
npm run check
npm run gen
```

Add your Gemini API key to `.env`. Never commit `.env`.

## Current status

The first setup commit includes the Gemini JSON generator and project configuration. TTS provider integration, licensed/created character assets, subtitle timing and final FFmpeg renderer are the next implementation steps. The renderer should not be considered production-ready until the required assets and audio files exist.
