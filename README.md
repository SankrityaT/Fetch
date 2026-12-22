# Fetch

> Record it. Fetch it. Ship it.

A macOS screen recorder and video editor. Screen, system audio, mic and a floating
camera bubble, then trim, cut, caption, zoom and export, all on-device.

Built because the subscription recorders cost $20 a month.

## Films: from an idea to a finished video

Say what you want to show and where the product is, on the first page you see. Then:

1. **Biscuit directs it.** Your own Claude Code or Codex opens the product in a browser
   Fetch keeps to itself, looks at it, and writes the film scene by scene. You read it like
   a page and change any of it, by hand or by asking.
2. **Fetch records it.** Anything on the web, localhost included, it films by itself. For
   anything else it puts the line and the steps in front of you, one scene at a time.
3. **Fetch edits it,** from what each scene is there to show, and hands you an MP4. Change
   a word and only that scene is made again. Square and tall come from the same film.

There are three kinds. A **launch film** is moving type, camera and music, built from pieces
lifted off the real product: its buttons, cards, pictures and typefaces, never a drawing of
them. A **demo** teaches the product a feature at a time: you pick the features and their
order, and each is a chapter you can film again, take out or save as a clip. A
**walkthrough** shows the product being used from start to finish, with a voice.

No two products should get the same film. The look is worked out from the product
and the brief, shown to you in plain words before anything is drawn, and measured against
your other films. Too alike is an error. The reasoning is in [docs/VISION.md](docs/VISION.md).

Directing needs Claude Code or Codex installed and signed in, and what the agent looks at
goes to whichever of those you use. Recording and editing by hand need neither.

## The recorder and editor

- **Record** a display or a single window, with system audio, mic, and a draggable
  circular camera bubble
- **Move the bubble after the fact.** The camera records to its own file rather than
  being burned into the screen capture, so it can be repositioned and resized in the editor
- **Transcribe on-device** (FluidAudio / Parakeet): a 2-minute recording transcribes in about 1.4s on an M5 Pro, edit the cues,
  and burn captions in
- **Auto-zoom** on the places your pointer settles, from a cursor track sampled during the take
- **Backdrops**, output shapes, crop, trim, a cut tool, and a second audio track
- **Export** to MP4, WebM, GIF, and audio-only formats

Unless you ask an agent for help, your recordings, transcripts and exports never leave
your machine: there is no account, no cloud processing and nothing to sign into. By itself the
app talks to the network for exactly two things, both switchable off in Settings: checking for
updates, and a once-a-day ping that counts the install (a random id, the app version, the macOS
version, and nothing else). Beyond that it goes only where you send it: the address of a
product you film, a photo backdrop you look for, and ElevenLabs if you connect your own account.

## Layout

| path | what it is |
|---|---|
| `main.js` | Electron main: windows, tray, hotkeys, capture sources, IPC |
| `processor.js` | The ffmpeg engine. Every export, transcode, probe and analysis |
| `ui/` | Renderer. `app.js` (shell, record, library), `editor.js` (the editor), plus self-installing modules |
| `ui/film/` | Films: the script, the hidden set, the director, the motion stage and the score |
| `ui/bussin/` | The message box, menus, search and toasts, built. `tools/bussin/` is their source, needed only to change them |
| `mcp/` | The tools an outside agent drives Fetch with |
| `docs/VISION.md` | What a film is, and the rules every one is held to |
| `CamBubble.swift` | The native camera bubble. Chromium cannot open the camera on some Macs, so this is AVFoundation |
| `WindowList.swift` | Window enumeration via ScreenCaptureKit, which sees windows `desktopCapturer` misses |
| `assets/` | Mascot art, motion clips, icon sprite, fonts |
| `BRAND.md` | Design system: colour, type, spacing, motion, component rules |

## Running it

```bash
npm install
npx electron .
```

`vendor/ffmpeg` is **not** in the repo: it is a ~50MB build and shipping a prebuilt
GPL binary in-tree is a licensing headache. Put an ffmpeg binary there before running:

```bash
mkdir -p vendor && cp "$(which ffmpeg)" vendor/ffmpeg
```

It needs libass, freetype, fontconfig and libvpx-vp9 for captions and WebM output.
`brew install ffmpeg` covers all of those.

`Transcribe.app` (the FluidAudio CLI wrapped as an app bundle) is also untracked.
Without it, everything except transcription works.

## Building a signed release

```bash
./build.sh        # compiles the Swift helpers, assembles and signs dist/Fetch.app + Fetch.dmg
./notarize.sh     # submits both to Apple, staples, verifies
```

`build.sh` signs with `Developer ID Application: Sankritya Thakur (J94T84BVCP)` and a
hardened runtime. Notarisation credentials are read from a keychain profile; store them once:

```bash
xcrun notarytool store-credentials fetch-notary \
  --apple-id <apple-id-email> --team-id J94T84BVCP --password <app-specific-password>
```

The app-specific password comes from appleid.apple.com under Sign-In and Security.

## A couple of things that will bite you

- Ad-hoc signing pins the TCC designated requirement to the cdhash, so macOS re-prompts
  for camera and mic on **every rebuild**. Developer ID signing gives a team-based
  requirement that survives rebuilds.
- The camera consent dialog shows the `.app` **folder name**, ignoring `CFBundleName`
  and `CFBundleDisplayName`. That is why the bubble bundle is named `Fetch.app`.
- VP9 with alpha needs `-auto-alt-ref 0`, and ffmpeg's own VP9 decoder ignores WebM
  alpha, so verify alpha clips in Chromium, not with ffmpeg.
- libass sizes captions against the script's PlayRes (about 288 lines), not video pixels.

## License

Fetch is **GPL-3.0-or-later**. See `LICENSE`.

It bundles an FFmpeg binary that is itself GPL (it links x264, x265 and vid.stab) and
runs it as a separate process. `THIRD-PARTY-NOTICES.md` carries the full attribution,
the written offer of source, the exact build configuration, and the licenses of
everything else that ships: the fonts, the icon set, Electron, and the speech model.

If you fork this and ship it, those obligations come with you.
