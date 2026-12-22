# Fetch 2.0: landing page brief

For whoever builds the site. Read this before designing anything. Everything claimed
below is shipped and verified unless it sits under **Do not claim**. If a claim is not
in this file, do not put it on the page.

`PRODUCT.md` is the product source of truth, `BRAND.md` the voice and mascot, `DESIGN.md`
the visual system, `fetch-tokens.css` the real CSS variables. This file is the subset a
landing page needs, plus the story.

---

## What changed: 1.x to 2.0

**Fetch 1.x** was a free, local Mac screen recorder and editor. Good, and in a category
that is already lost: a free, open source, cross platform native recorder exists,
22k stars and shipping daily. Leading with "another Mac screen recorder" loses on day
one. **Do not pitch Fetch as a screen recorder.**

**Fetch 2.0** is an **agent-native workspace for recording and shipping real software.**
An agent you already pay for (Claude Code, Codex) can record your actual screen, find
the moment you care about by what you said, zoom into it, and export the finished
video, from a CLI with the app closed or from a chat inside the app. You can see
everything it did, and undo it.

## The one line

> Your agent can record your real screen, and edit it by what you said.

Alternatives in the same spirit, pick one and never use all three:

- "Record real software. Let your agent cut it."
- "The screen recorder your agent can drive."
- "Say it once. Fetch finds it, zooms in, and ships the clip."

## Why nobody else can make this claim

This is the argument the page exists to make. Every competitor routed around the hard
part, and the hard part is exactly what Fetch does.

| | records | edits by | where |
|---|---|---|---|
| **A cloud-browser tool** | a cloud browser, web apps only, needs your staging login | clicks | their cloud |
| **A simulator-first tool** | the iOS Simulator | taps | your Mac |
| **An HTML renderer** | HTML it renders itself, never a real app | code | their cloud |
| **Fetch** | **any real window: native apps, terminals, editors, browsers** | **what you said** | **your Mac** |

Two structural wins, both real:

1. **The real machine.** A cloud browser can only ever record a web app, and a
   simulator only a phone. Fetch records Xcode, Figma, a terminal, your own Electron
   build, anything on screen.
2. **The transcript is the spine.** The simulator-first tools show an empty caption track in every one of their
   screenshots, because a simulator recording has no audio. Fetch transcribes on device,
   so the timeline is named from your words: `B2 And pick only the family label`, not
   `Tap`. An agent can be told "zoom into the bit where I pick the family label" and find
   it. That cannot be copied without an audio pipeline.

## New since 2.0: films (December 2026)

This is now the first page of the app ("What are we making today?") and should lead the site.
**Not released yet: publish these claims with the version that has them, not before.**

> Say what people should see. Biscuit directs it, films it and cuts it.

- **From an idea to an MP4, in one place.** The person says what to show and where the product
  is. Their own Claude Code or Codex opens it, looks, and writes the film scene by scene. They
  read it like a page, change any of it by hand or by asking, and export.
- **Launch films and product demos.** A launch is moving type, camera and music around pieces
  lifted off the real product. A demo teaches the product one feature at a time, in chapters
  that can each be filmed again, taken out or saved as a clip.
- **The real product, never a drawing of it.** Buttons, cards, pictures and typefaces come off
  the running product, and lines are checked against what was filmed.
- **No two films alike.** The look is worked out from the product and the brief, shown in plain
  words, and measured against the person's other films. Too alike is an error.
- **Change a word and only that scene is made again.** Wide, square and tall from one film.
- **Music is written on the Mac,** and the voice can be yours, the Mac's own, or none.
- **It says what looks wrong before you export**: words cut off, words too small for a phone,
  a line that may not be true. One press has it put right.

Anything on the web, localhost included, Fetch films by itself in a browser of its own that
nobody sees. For any other app, the person records and Fetch puts the line and the steps in
front of them. Say it that way: see "Do not claim".

What the agent looks at goes to whichever of Claude or Codex they use. Say so where films are
described; the privacy section's "nothing leaves your Mac" is about recording and editing.

## Shipped in 2.0

Group these into three or four sections. Do not render them as a grid of identical
feature cards (see Anti-patterns).

**Agents drive it, on your plan**
- MCP server with 34 tools. `record_start`, `record_stop`, `record_status`,
  `list_windows`, `list_displays`, `list_recordings`, `probe`, `transcribe`,
  `list_beats`, `get_edit`, `apply_edit`, `export`, `rename_recording`,
  `remove_dead_air`, `enhance_audio`, `get_settings`, `set_settings`,
  `delete_recording`, `get_frame`.
- The agent can look at any frame, so "blur the API key" or "zoom into the save
  button" lands on the right pixels. Verified with Claude Code.
- Everything the editor can do, an agent can do: trim, cut, crop, aspect, text in any
  installed font, caption style, zoom into a named moment, backdrops, camera, denoise,
  loudness, fades, music, and blur, spotlight or number a region of the screen.
- An agent cannot change what it is allowed to record. Recording access, the
  never-record list and telemetry are refused in code, not by asking nicely.
- Deleting goes to the Trash. Nothing an agent does is permanent.
- The whole pipeline runs headless from a CLI with the app closed: transcribe, find the
  beat, zoom into it, export. Verified end to end driven as Codex.
- Works with Claude Code, Codex, Cursor, Windsurf and Zed. A Connect screen detects
  which you have and wires them up, with the real vendor marks.
- No API key, no bill. It runs on the Claude or ChatGPT plan you already have.

**A chat inside the app**
- Docked beside your work (Cmd J). The front screen is Biscuit asking "What are we
  recording today?" with a composer, not a button.
- Every tool call shows as its own row as it happens, with how long it took. An agent
  recording your screen is never a spinner.
- It remembers the conversation, so "now caption it" knows what "it" is.
- `@` to point at a recording by name instead of describing it.
- A microphone that dictates your message, transcribed on your Mac.

**Edits you can name**
- Beats: the timeline is labelled with what you said, and splits at your real pauses.
- Every object has a short id: clips `C1`, zooms `Z1`, text `T1`, beats `B1`. The same id
  appears on screen, in the agent's tool call, and in the history.
- Zooms an agent places by name render in the export, eased in and out.
- Captions that break at your pauses, not mid-sentence.

**You can see all of it, and it stays yours**
- **Activity**: a log of everything done on this Mac and who did it. A row with the
  Claude or Codex mark was an agent. **A row with no mark was you.**
- **Recording access**: apps an agent may never record, pre-filled with password
  managers, Messages, Mail, Keychain and System Settings. Enforced in code before a take
  starts, and on a full-screen take those windows are left out of the frame so the
  pixels are never captured.
- You always see a take in progress: red border, floating controls, Biscuit.
  Shift Cmd R stops one an agent started, same as your own.
- Recordings are files on your Desktop. Nothing uploads.

**Optional, and labelled as the exception**
- Voiceover through your own ElevenLabs account: re-narrate a take from its transcript
  without re-recording. The only feature that uses the internet, and the app says so
  where you use it. The key lives in the macOS Keychain.

**The picture: one renderer, and looks that stand beside the best paid editors**
- **One WebGL2 compositor draws the editor's stage and the export from the same plan.**
  What you see is the file, proven frame by frame to within 1 to 2 colour steps out of
  255. No competitor's page claims this, because most of them cannot.
- Seven looks: Fetch, Clean, Studio, Paper, Mono print, Noir, Film. Scored **7 to 9 out
  of 10** by an adversarial judge working to the bar set by the best paid editors, on real
  1080p frames of a real recording.
- The whole treatment section: levels, tint, haze, blur, vignette, bloom, halation,
  chromatic aberration, bokeh, film grain, dither, mesh gradients and photo backdrops.
- Device frames **drawn, not photographed**: a synthetic browser frame that can show the
  page's address, a window, a laptop, a phone, tilt in real perspective, and a loupe.
  No Apple imagery and no trade dress anywhere.
- Lift raises the element's own pixels over a key and a contact shadow while the page
  behind steps back, blurred and dimmed more with distance.

**Motion, which is the thing people mean when they say a recording looks expensive**
- Zooms **leave rest and settle** instead of snapping. Acceleration at both ends is
  under 4 percent of peak; the old curve hit its peak at both ends, which is the jolt.
- Motion blur is the zoom's own travel, the analytic derivative of the ease, so a fast
  pass smears and a settle does not.
- Cut transitions, and a take that opens and closes deliberately.
- **Judged 9 out of 10** stepping through all 3,333 frames of a real export.

**Point at it: the lasso**
- Arm the lasso in the transport and drag a rectangle over the picture. It snaps to the
  real element under it when there is one, and stays exactly as drawn when there is not.
- On release it becomes a chip in the chat composer: a thumbnail of the area, what is in
  it, the time, and an id like `R1`.
- Send the turn and the agent gets the moment, the box in the recording's own pixels and
  a picture of just that area. "Lift this" needs no ranking and no guessing.
- Areas outlive the turn that carried them, so "now zoom on it" still finds `R1`.
- **This is the most demoable thing in 2.0.** One gesture, an immediate payoff, and
  nothing else on the market works this way. If the page shows one motion clip, show
  this: drag a box round a button, type "lift this and zoom on it", watch it land.

**Aim the agent cannot talk its way out of**
- A zoom sent as a bare point **snaps onto the element under it**. A lift with no box is
  **refused**, and the refusal names the two ways to get one. A zoom too loose on its
  target is refitted. Every applied edit comes back with a preview frame.
- Enforced in code, not requested in a prompt. Eleven rounds of testing showed prompting
  never held; this does.

**A job the agent can finish, not a parts bin**
- `contact_sheet` so it sees the whole edit as one picture instead of a frame at a time.
  `direct` for a brief and a plan it keeps. `review` that checks its own work and is safe
  to follow. `fit_to_length` that hits a number from the transcript, and **refuses
  honestly** when the take is too short rather than faking it. `revert_my_edit`.
  `remember`, so a new chat stops erasing what it knows about your product.
- The MCP server carries **instructions**, so an outside agent gets the same doctrine the
  in-app one does.
- Speed regions: parts of a take sped up or slowed down.

**Numbers that are safe to print**
- 1,681 automated checks and 203 GPU checks, all passing.
- Preview and export agree to within 1 to 2 of 255.
- Exports run several times faster than real time at 1080p60.

**Screenshots, which changes what Fetch is**

Fetch is no longer a screen recorder. It is a capture tool: **stills and recordings, one
library, one renderer.** This is the newest and least expected thing on the page and it
deserves real space, not a bullet.

- Capture a display, a window or a region at full Retina, with the never-record list
  enforced **before a pixel lands**, not checked afterwards.
- A still is styled by the **same renderer that draws a video frame**: backgrounds, mesh
  gradients, photo backdrops, device frames, tilt, lift, the loupe, arrows, numbered
  steps, redactions, blur, grain, shadows. There is no second engine, so a look saved
  from a recording applies to a screenshot and back.
- **Type on a still**: a headline, a subhead, a caption under the image, a label pinned
  into the picture, a callout that points at one. The type never lies on the product; its
  room is taken before the picture is placed. A long headline wraps, then steps down a
  size.
- **A phone beside a Mac**, at real relative sizes, sharing one background, one light and
  one grade, so the group reads as one photograph rather than two pictures pasted
  together.
- Ships at **the density it was captured**, with exact App Store sizes, because a
  screenshot exists to be looked at closely.
- **Styled and Original one click apart**, and the original is never touched.
- A library holding both kinds, with folders per product, platform as a tag, sort and
  filter, duplicate, and **provenance**: any item says what it was styled or cut from.

Judged cold by an adversarial reviewer driving the real tool surface with sentences a
person would say: **8 out of 10**, up from 6 the day before. Safe to say a styled
screenshot from Fetch stands beside a hand-made one.

## The hero

One demo carries the page. It must show something no competitor can produce, which
means **not a web app and not a simulator.** A web-app demo is indistinguishable from
a cloud-browser tool and throws away the whole argument.

The sequence, as a real screen recording (no mockups):

1. A terminal. Someone types into Claude Code: *"Record my Xcode window, then zoom into
   the part where I explain the fix."*
2. Fetch records a real native app. The red border and Biscuit are visible.
3. The Fetch timeline fills with beats named from the narration.
4. The agent calls `list_beats`, finds the right one, calls `apply_edit`, and `Z1`
   appears on the timeline directly under that beat.
5. The exported clip plays, zooming exactly there, captions underneath.

If that is too long for a hero, cut to steps 3 to 5: beats appearing from speech, then
`Z1` landing under the named beat, then the zoom playing. That fragment alone is the
thing nobody else has.

## Do not claim

These are **not** built. Putting them on the page would be false.

- **Driving your apps or your browser.** For a film, Fetch works a web page in a hidden
  browser of its own, and only the site the film is of. It does not touch the person's
  browser or any native app. For those it composes with the tools that drive (a browser
  driver, a computer-use agent, the Simulator's own command line). Say "composes with",
  never "controls your apps".
- **Injecting taps into a simulator.** Fetch draws the tap and records the result. It
  does not send the touch. Do not imply otherwise.
- (**Screenshots, multi-device shots, arrows, the loupe, lift, redaction, spotlight,
  numbered steps, device frames and styled backdrops are all built** as of 20 September
  and are fine to claim. Two earlier versions of this brief said they were not, and the
  page was being built from that. They are.)
- Understanding your codebase or reading your source. Not built.
- Cross-platform. macOS only (13 or later for native capture).
- "AI-generated" anything. The agent is the person's own, not Fetch's.

Two things are built but not yet verified end to end. Fine to mention, not to headline:
voiceover past the connect screen, and full-screen exclusion of protected windows at
the pixel level.

## Voice

See `BRAND.md`. Plain, short, a little warm. **No em dashes, anywhere.**

- Trust is built from named exclusions, not adjectives. "Never records 1Password,
  Messages or Mail" beats "private by design".
- Say what it does, then what it will not do. The app's own settings copy does this and
  it is the best writing in the product.
- Biscuit speaks in first person only when introducing himself. Everywhere else he is
  described or not mentioned.

## Visual direction

Dark and warm: retriever gold on a warm near-black. **This is the differentiation, not a
default.** The whole agent-tool category is light and airy (Claude, Replit),
and the screen-recorder category is violet. If the page could
belong to either, it is wrong.

- Depth from tone, not borders: a raised surface is lighter, things that float cast a
  wide soft shadow. See the Elevation section of `DESIGN.md`.
- One faint warm light pool in the corners of the page, never behind the content.
- Big radii, generous air.
- Real product screenshots and recordings only. The app is the illustration.
- Show the ids. `B2`, `Z1` in mono on a chip are the most specific, most ownable visual
  in the product.

## Anti-patterns

- Identical feature-card grids (icon, heading, two lines, repeated).
- Gradient text. Glassmorphism as decoration.
- Hero metrics ("10x faster").
- Violet, pure black, or a light cream page.
- Stock "AI" imagery: sparkles, orbs, neural nets.
- Any mockup of a feature under **Do not claim**.

## Assets

| path | use |
|---|---|
| `fetch-tokens.css` | the app's real CSS variables |
| `assets/fonts/` | Bricolage Grotesque, Geist, Geist Mono, Instrument Serif, self-hosted |
| `assets/mascot/` | Biscuit, 17 stills and 4 alpha motion clips |
| `assets/sprite.svg` | 78 Phosphor icons |
| `assets/fetch-icon-1024.png` | app icon |
| `../assets/agents/` | official Claude, Codex, Cursor, Windsurf, Zed marks, unmodified |

Vendor marks keep their own background: Claude and Zed are bare glyphs on a Fetch tile,
Codex, Cursor and Windsurf are the tile. Never recolour them.

## Open questions for the builder

- Which of the three one-liners. Pick one.
- Whether the hero is the full sequence or the three-step fragment. Depends on what
  plays well at the top of a page without sound.
