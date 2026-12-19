# TH–ZH–MY Cartoon Language Video Maker

Windows-first Node.js automation for Thai, Chinese and Myanmar language-learning cartoon dialogue Shorts.

## Run the whole workflow

Once your API key and FFmpeg are configured, the command you use is:

\`\`\`powershell
npm run start
\`\`\`

The first run automatically installs the Node.js dependencies. Each run selects the next unfinished episode, generates/reuses its script, creates only that episode's Thai and Chinese voices, and renders exactly ONE vertical video. Run START.bat again when you want the next episode.

You can also double-click \`START.bat\`.

## One-time requirements

1. Install Node.js 20 or newer.
2. Install FFmpeg and ensure both \`ffmpeg\` and \`ffprobe\` work from Command Prompt.
3. Download this repository.
4. Open \`.env\` (the first run creates it from \`.env.example\`) and add your Gemini API key to \`GEMINI_API_KEY\`.
5. Run \`npm run start\`.

Gemini is used for script generation and needs a Gemini API key. The default model is `gemini-3.5-flash-lite`; if it fails, the app tries `gemini-3.8-flash`, then `gemini-4-hydrogen`. Change the ordered list in `.env` with `GEMINI_FALLBACK_MODELS` if your Google AI Studio project does not have access to one of them. Model access and quota depend on your Google project. Its free-tier availability and rate limits depend on Google's current model/account terms. The default TTS provider is Edge TTS and does not need a separate key, Google Cloud project, billing account or credit card.

## Voice provider options

In \`.env\`:

- \`TTS_PROVIDER=edge\`: recommended zero-cost default. Uses Microsoft Edge Read Aloud via the community \`node-edge-tts\` package. It is not an official Microsoft developer API; service availability and limits can change.
- \`TTS_PROVIDER=elevenlabs\`: optional ElevenLabs API. Set \`ELEVENLABS_API_KEY\` and the six A/B voice IDs (\`ELEVEN_MY_A/B\`, \`ELEVEN_TH_A/B\`, \`ELEVEN_ZH_A/B\`). The Free API quota is limited. Review current plan, attribution and commercial-use terms before publishing.

Default Edge voices are configured for Burmese, Thai and Simplified Chinese in \`.env.example\`. Each character has a separate voice.

## Output folders

- \`output/scripts/\`: multilingual dialogue JSON.
- \`output/audio/<episode>/<language>/\`: individual MP3 dialogue lines.
- \`output/work/<episode>/<language>/\`: combined audio, subtitles and generated background.
- \`output/videos/\`: vertical 1080×1920 MP4 videos.

Completed audio lines are retained and skipped on reruns so a partial episode can resume. A run never processes more than one episode.

## Important

Each episode now renders as ONE combined vertical video, not separate language videos. For every dialogue turn, the Thai voice plays first with Thai text and Burmese meaning; then the Chinese voice plays with Simplified Chinese, pinyin, and Burmese meaning. The audio alternates Thai and Chinese line by line. Burmese is subtitle-only and is not generated as a third voice track. Scene-specific illustrated backdrops, two separate transparent cartoon-character overlays with continuous body bobbing and side-to-side swaying, title/closing cards, and high-contrast timed captions are included. Character movement is motion-graphics animation; it is not frame-by-frame acting or mouth-synced lip-sync. Review the finished video and pronunciation before publishing. Automatic YouTube upload is intentionally not enabled.
