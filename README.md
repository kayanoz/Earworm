<div align="center">

<img src="assets/brand/icon-512.png" width="112" alt="Earworm app icon" />

# Earworm

**Transcribe the piano part of any song, then learn the theory behind every chord, progression and lick.**

Earworm works like a piano transcriber and a theory teacher in your pocket.
Upload a track and watch the notes fall onto a keyboard. Slow it down without changing the pitch, loop the hard bar, and read in plain English why each chord works.

[Download the Android APK](../../releases/latest) · [Web app for iPhone](#web-app-iphone-and-desktop) · [How it works](#how-it-works) · [Development](#development)

</div>

<p align="center">
  <img src="docs/screenshots/library.png" width="23%" alt="Library" />
  <img src="docs/screenshots/player.png" width="23%" alt="Falling-notes player" />
  <img src="docs/screenshots/theory.png" width="23%" alt="Theory breakdown" />
  <img src="docs/screenshots/lesson.png" width="23%" alt="Lesson" />
</p>

---

## Features

### 🎹 Transcription that stays on your phone

- **Bring a song in three ways.**
  - **Choose files** (one or several at once; they queue up): MP3, M4A/AAC, WAV, FLAC or OGG, or a **video** (MP4, MOV, 3GP, WebM, MKV). Earworm uses the video's soundtrack.
  - **Paste a link** to an audio or video file. Dropbox and Google Drive share links are converted to direct downloads automatically.
  - **Share → Earworm** from any app: Files, WhatsApp, Telegram or a browser (Android).

  Earworm copies the audio into its own storage, so the original can be moved or deleted. Streaming services (YouTube, Spotify, Apple Music) don't allow downloads, so their links are politely refused.
- **Two engines, both on the device.**
  - **Piano** (default) is ByteDance's [High-resolution Piano Transcription](https://github.com/bytedance/piano_transcription) network, trained on concert-grand recordings. It is the most accurate choice for piano: onsets to within a few milliseconds, note lengths, and how hard each key was struck. It takes a few minutes per song.
  - **Fast** is Spotify's [Basic Pitch](https://github.com/spotify/basic-pitch). It finishes in about a minute and works on any instrument, but is less precise on piano.

  On eight real Disklavier recordings from the [Saarland Music Data](https://zenodo.org/records/13753319) set (Bach and Chopin, not used to train either model), the Piano engine scores a mean note F1 of **0.994** (onsets within 50 ms, exact pitch), against 0.54 for Fast. It holds up on rough audio too: on copies of the same recordings detuned by 30 cents, with room echo and background noise added, it scores **0.88** (the original model managed 0.60). That's because it uses weights retrained with that kind of augmentation (Edwards et al., 2024). On a Galaxy A17, Piano takes about 2× the song's length; Fast is under a minute.

  Pick the default in Settings, or re-transcribe one song with the other engine from its ••• menu. Both run through TensorFlow Lite. Nothing is uploaded, and you don't need an account or a connection.
- **Splits the hands.** A moving split point separates left and right hand, so you can see and practise each part.
- **Adjustable sensitivity.** Choose Clean, Balanced or Detailed. Earworm keeps the raw model output, so re-tuning takes about a second and doesn't re-run the model.
- **Works in the background.** On Android, transcription runs as a foreground service with a live progress notification, so it keeps going when you switch apps. Another notification tells you when the song is ready.
- **MIDI export.** Get a type-1 `.mid` file with separate right-hand and left-hand tracks, ready for your DAW or notation app.

### 👀 A falling-notes player built for practice

- A **falling-notes roll** sits over a **keyboard that lights up**. Each hand has its own colour, and note names can show as letters, solfège or not at all.
- **Speed from 25% to 125% without changing pitch.** It uses high-quality time-stretching on the original recording.
- **Loop a passage.** Loop one bar, 2, 4 or 8 bars, the current chord, or any highlight from the theory breakdown.
- **Choose what you hear.** Play the original recording, the clean piano transcription, or both mixed together.
- **Practise one hand at a time.** Mute one hand; its notes turn grey and you play them yourself.
- **Drag to scrub.** Drag the roll to move through the song. A **song map** under the roll shows each chord coloured by its job (tonic, predominant, dominant or colour) and marks the highlights.
- **Live chord readout.** The current chord, its Roman numeral and the next chord stay on screen. Tap **Why?** for an explanation.

### 🧠 Theory explained like a teacher would

Earworm's analysis engine reads the transcription the way a session player would:

| Area | What it finds |
| --- | --- |
| **Key & tempo** | Key detection (Krumhansl–Kessler profiles, refined using the chords found), changes of key centre, and BPM with downbeat |
| **Chords** | Over 30 chord qualities, from triads to 13ths, altered dominants, sus, add9, 6/9 and diminished chords, plus slash chords and inversions. Each gets a Roman numeral and its harmonic function |
| **Progressions** | ii–V–I, tritone substitution, secondary dominants, backdoor, deceptive and plagal cadences, minor plagal (iv–I), passing diminished, chromatic mediants, sus resolutions, turnarounds |
| **Borrowed & colour chords** | Modal interchange (♭VI, ♭VII, iv, ♭II…), with the borrowed note and the mode it comes from |
| **Sequences** | Circle-of-fifths chains, chromatic bass lines, pedal points, the pop "axis" progression |
| **Voicings** | Shell, rootless (A/B form), quartal, clusters, upper structures, octave bass, inversions |
| **Licks & runs** | Pentatonic, blues and chromatic runs, arpeggios, scale runs, grace notes and trills |

Each finding becomes a **moment** you can play, loop or open as a lesson. It shows the chords and numerals, explains what is happening with guide-tone voice-leading, and gives a practice tip.

### 📚 Learn

- A built-in library of **37 lessons** (progressions, chords, voicings, licks, technique, foundations). Each has a keyboard example you can hear, steps you can tap through, and practice exercises.
- **Heard in your songs** links lessons to the songs where Earworm found that concept, so you learn from music you already like.

### ✨ Polish

- **Light and dark modes**, or follow the system. The "studio teal" palette is tuned for contrast in both. Left hand is teal, right hand is orange. Chords are coloured by function: teal tonic, blue predominant, orange dominant, amber for chromatic colour.
- **A first-run walkthrough**, plus spotlight tours of the Library and the Player that you can replay from Settings.
- **Notifications**: transcription finished or failed, and an optional daily practice reminder at a time you choose. Remote push tokens are supported too.
- **Haptics, accessibility labels** and screen-reader roles on interactive controls. Respects the system font scale.
- **A demo song.** *Sunday Glow*, an original neo-soul piece in E♭ major, is bundled so you can try everything before importing your own music.

---

## Web app (iPhone and desktop)

There's no iOS build yet. Instead, [`web/`](web) holds the whole app as an installable web app (PWA), built with Next.js, with the same screens and features. It runs the same two transcription models in the browser through LiteRT.js (WebAssembly), inside a Web Worker. The library is stored on the device, and audio is never uploaded.

- **iPhone:** open the site in Safari, tap **Share**, then **Add to Home Screen**. It then opens full-screen and works offline.
- **Android and desktop:** use the install button in the app or the browser.
- **Deploy:** import the repo in Vercel and set the **Root Directory** to `web`. See [web/README.md](web/README.md).

In-browser transcription is single-threaded. It is slower than the Android app, about 5× the song's length on a laptop, and slower on phones. Keep the tab open while it works. On a real Chopin recording (SMD), the web pipeline scored an F1 of 0.97.

## How it works

```text
 audio file ──► decode + resample ──┬──► Piano: log-mel (JS) ──► ByteDance CRNN (TFLite, int8 weights)
                                    │        frame / onset / offset / velocity regressions, 100 fps
                                    │                         ▼
                                    │        onset-offset regression decoder (port of the reference)
                                    │
                                    └──► Fast: Basic Pitch (TFLite) ──► peak picking + melodia tracking
                                                              │
                     note events ◄────────────────────────────┘
                          │
            hand split ◄──┤──► tempo & beat grid ──► bar-aligned chord segmentation
                          │                                 │
                          ▼                                 ▼
                    falling-notes player              key · numerals · function
                    (UI-thread playhead,              progressions · voicings · licks
                     synth + original audio)                │
                                                            ▼
                                                   moments & lessons
```

1. **Decode.** `react-native-audio-api` decodes the file and resamples it to the engine's rate (16 kHz for Piano, 22.05 kHz for Fast).
2. **Listen.**
   - *Piano:* the audio is cut into 10-second segments that overlap by 2 seconds. Each segment's log-mel spectrogram (2048-point FFT, 229 Slaney mel bands, computed in TypeScript to match the training features exactly) goes through the network with `react-native-fast-tflite`.
   - *Fast:* overlapping 2-second windows go through Basic Pitch.

   Progress shows in the library and in a notification.
3. **Decode notes.**
   - *Piano:* a TypeScript port of the paper's regression decoder finds onset and offset peaks with sub-frame precision. Quiet blips shorter than 0.1 s (hammer noise, resonance) are dropped.
   - *Fast:* a port of Basic Pitch's own decoder is used, plus clean-up for overtone ghosts and fragmented held notes.

   Sensitivity sets the thresholds of either decoder.
4. **Understand.** Pure TypeScript modules in `src/lib/music` find the tempo, segment the chords bar by bar, name them, and look for the patterns listed above. Unit tests check them against ground truth.
5. **Play.** `expo-audio` plays the original with pitch-preserving rate control. A sampled concert grand (Salamander, pitch-shifted from the nearest of 30 samples) on the Web Audio API renders the transcription. A Reanimated shared value drives the roll on the UI thread, so it scrolls smoothly at any speed.

### Project layout

```text
src/
  app/                 Expo Router screens (tabs: Library · Learn · Settings; song/[id]; concept/[id]; onboarding)
  components/          UI kit, piano (roll, keyboard, mini keyboard), player parts, tour, brand
  hooks/               usePlayback (transport engine), theme hooks
  lib/
    music/             notes, chords, keys, tempo, analysis engine, concept library, MIDI writer
    transcription/     piano engine (front-end, segmenting, regression decoder), Basic Pitch windowing + decoder, hand assignment
  services/            transcriber (TFLite), job queue, synth, notifications, file storage, import (files, links, shares)
  store/               small persisted stores (expo-sqlite kv-store)
tests/                 node:test suites for the theory engine and transcription decoder
scripts/               icon generator, demo-song generator
modules/earworm-work/  local Expo module: Android foreground service for background transcription
```

---

## Development

**Requirements:** Node 20+, plus Android Studio (SDK and JDK 17–21) or Xcode. Earworm uses native modules (TFLite and the audio engine), so it runs in a **development build**, not Expo Go.

```bash
npm install

npm run android          # build & run on a device/emulator (expo run:android)
npm run ios              # build & run on iOS (macOS only)
npm start                # start Metro for an installed dev build

npm test                 # theory + transcription unit tests
npm run typecheck        # tsc --noEmit
npm run lint             # expo lint
```

To regenerate the brand assets after editing `scripts/brand.mjs`, run `npm run icons`. To rebuild the demo song and its ground truth, run `python scripts/generate-demo.py` (needs numpy).

### Building with EAS

```bash
npx eas-cli@latest build -p android --profile preview      # installable APK
npx eas-cli@latest build -p android --profile production   # Play Store bundle (AAB)
npx eas-cli@latest build -p ios --profile production       # needs an Apple developer account
```

Remote push on Android needs Firebase credentials (`google-services.json`, uploaded with `eas credentials`). Local notifications, which cover transcription status and practice reminders, work without them.

---

## Limitations

- **Earworm doesn't separate the piano from a band.** The Piano engine is trained on solo piano and largely ignores other sounds, but on a dense mix it can still pick up bass or organ lines. The Fast engine transcribes every pitched instrument it hears. Solo piano and piano-led recordings transcribe best. The **Clean** sensitivity setting helps, and **Mix** playback makes stray notes easy to spot.
- Chord and pattern analysis is **probabilistic**. It is usually right on clear harmony, but rubato, very dense voicings or heavy reverb can confuse it. Treat it like a knowledgeable friend, not an answer key.
- Very long files (over about 15 minutes) work but take a while on older phones.

---

## Credits & licences

- Piano transcription model: [High-resolution Piano Transcription with Pedals by Regressing Onset and Offset Times](https://github.com/bytedance/piano_transcription) by Qiuqiang Kong, Bochen Li, Xuchen Song, Yuan Wan and Yuxuan Wang (ByteDance). Code: Apache License 2.0. Earworm bundles the augmentation-trained weights from Drew Edwards, Simon Dixon, Emmanouil Benetos, Akira Maezawa and Yuta Kusaka, [*A Data-Driven Analysis of Robust Automatic Piano Transcription*](https://arxiv.org/abs/2402.01424) (IEEE Signal Processing Letters, 2024; [Zenodo 10610212](https://zenodo.org/records/10610212)), licensed CC BY 4.0. They are the same architecture, retrained to cope with detuning, reverb and noise. The original weights are [Zenodo 4034264](https://zenodo.org/record/4034264), also CC BY 4.0. The bundled `assets/models/piano.tflite` is a modified version: the note sub-network was converted to TensorFlow Lite with int8 dynamic-range weights, and the spectrogram front-end moved out of the network into `src/lib/transcription/piano-frontend.ts`.
- Fast transcription model: [Basic Pitch](https://github.com/spotify/basic-pitch) by Spotify's Audio Intelligence Lab, Apache License 2.0. The bundled `assets/models/basic-pitch.tflite` is the unmodified ICASSP 2022 model.
- Piano sound: [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The files in `assets/piano/` are a modified subset (one velocity layer, every minor third, mixed to mono, shortened with a fade-out), taken from the [Tone.js](https://github.com/Tonejs/audio) mirror.
- Built with [Expo](https://expo.dev), [react-native-fast-tflite](https://github.com/mrousavy/react-native-fast-tflite), [react-native-audio-api](https://github.com/software-mansion/react-native-audio-api), Reanimated and Gesture Handler.
- Fonts: Sora and Inter (SIL Open Font License).
- The demo song *Sunday Glow* is an original composition made for Earworm.

Earworm is released under the [MIT License](LICENSE).
