# Fetch 3: a film you can run again

## The idea

A product video has always been a finished object. You plan it in one tool, record it in
another, cut it in a third, and it is out of date the next time you ship.

Fetch makes it a **script that runs**. Each scene holds the line to say, what must be seen,
and the steps that get there. The script is written before anything is recorded, and it never
stops being the thing you edit. Footage is what comes out of running it.

- Change a line, and only that scene is made again.
- One bad shot is one retake.
- Ship a new version of your product, and shoot the film again.

## One surface

**The script is the timeline.** A film never sends you to a Record tab or an Edit tab, though
both are there for a take of your own. A film is a list of
scenes, and each scene moves along on its own: written, shot, cut. One button always names the
next step for the whole film.

1. **Direct.** Say what you want to show. Your own agent opens the product, looks, and writes
   scenes. You read it like a page and change what you like. Nothing runs until you say so.
2. **Record.** Anything on the web, localhost included, Fetch films by itself in a window
   nobody sees, with no screen permission. Anything else, you film, one scene at a time, with
   the line and the steps in front of you.
3. **Edit.** The cut is made from intent. Fetch knows where each click landed and what the
   scene is there to prove, so it frames that instead of guessing.
4. **Finish.** Wide, square and vertical from one script.

## The rule: no two products get the same film

If everybody's video looks the same, none of them is worth posting. So the look of a film comes
from the product and the brief, and never from Fetch.

- **It is worked out, not picked.** Before any scene, a launch film gets a direction: what this
  product is like to use, who is watching, what world it already lives in, and what follows from
  that. The direction covers the structure, pace, camera, transitions, type, colour, places and
  sound, and one move no other film has. Each has to come from something seen in the product or
  said in the brief. A new accent colour and font on the same film does not count. Nor does a
  random choice from a few presets.
- **It is on the page.** The direction sits above the script in plain words, with what it comes
  from, so a person can argue with it.
- **Your own films can match.** Start a new film in the look of one you have, and only the story
  is new. Or ask for another direction, and the same product is read a different way.
- **It is measured.** Finished scenes are compared on eleven counts with your other films and
  with the film Fetch would make by habit. Too close to either is an error, the same as a line
  nobody can read. `ui/film/motion/direction.js`
- **It never costs quality.** Whatever the direction, lines stay readable, the frame is composed,
  and every piece of interface is the product's own.

What this asks of the stage: backgrounds, transitions, frame rate, shutter and band are all the
film's to choose, and a film can write its own background and its own transition when none fits.
A fixed list of looks, however long, ends with everybody's video looking the same.

## A demo is as much a film as a launch

A launch film says why a product matters. A demo teaches somebody to use it, so clarity comes
before spectacle, and it is held to the same standard of making.

- **The person says what is in it.** Fetch works out the product's real features by using them,
  and shows the list. The person keeps, orders and drops them before anything is directed.
- **Every feature is done properly.** What it is for, the real steps on the real product, and the
  result, with the eye on the right control, at a size a phone can show, for long enough to
  follow. A chapter opens on what the feature does for you and then gives the steps, and calls a
  control by the words written on it.
- **Words keep off the product.** Captions have a strip of their own, and the picture is laid out
  in what is left.
- **It is made of chapters.** One for each feature, so one can be filmed again, taken out, or
  saved as a clip of its own.
- **It is filmed, not redrawn.** The footage is the product at work: by Fetch on its own set, or by
  the person with Fetch directing.
- **It can be heard or read.** The person's own voice, a voice on this Mac, or captions alone. A
  paid voice is only ever the one they have already connected.
- **The other rules hold.** No two products' demos look alike, and every line is checked against
  what was filmed.

## Where the others stop

From a survey of the category in December 2026:

- An agent and an MCP server are now common. They are not a reason to choose Fetch.
- Some tools plan before recording, then hand over the plan as notes. None we found shoots
  against the plan, checks the take against it, and cuts from it.
- The shared complaints: one bad shot costs the whole video, steps done in the wrong order undo
  each other, and credits are spent on failures. A film made of separate scenes, on your own
  Mac and your own plan, answers all three.

- Where a tool says what its brand settings change, it is the logo, colours, fonts and tone. The
  template keeps the story, pacing and motion, so two customers get one film in two paints.

Skipped on purpose: avatars, hosted links, click-through demos, dubbing, enterprise controls.

## What newer work taught this one

- **One accent, one meaning.** Gold is for the one thing that moves the film forward and for
  "this needs you". Red is only for recording.
- **It still looks like Fetch.** Biscuit, the name, big round headlines with one word in a
  slanted serif, warm ink and gold pills. A new way of working is no reason to lose the face.
- **Navigate by the thing, not by the mode.** A sidebar of films, not a row of tabs.
- **Say what happened, not which tool ran.** One live line while working, then a folded summary.
- **Every state is designed**, including failed: what happened, what is safe, the next step.
- **Motion says where something came from.** Otherwise it does not ship.

## Architecture

The recorder, compositor, transcriber, document model and MCP server stay. They are good and
tested, and each scene's take is an ordinary Fetch take that opens in the full editor.

| Piece | File | Job |
|---|---|---|
| Film | `ui/film/doc.js`, `store.js` | The script: pure document, then disk |
| Set | `ui/film/set.js` | A hidden browser that performs a scene's steps and films itself |
| Voice | `ui/film/voice.js` | Your voice, a Mac voice, or your own ElevenLabs account |
| Cut | `ui/film/cut.js` | Scene to picture through the compositor, cached per scene, then joined |
| Direction | `ui/film/motion/direction.js` | How alike two films are, and the error when it is too much |
| Stage | `ui/film/motion/stage.js` | Draws launch films and demos from the product's own pieces, and says what can't be read or is cut off |
| Score | `ui/film/motion/` | Music and sounds written for the film, on this Mac |
| Crew | `ui/film/crew.js` | The agent turns, on the person's own Claude Code or Codex |
| Studio | `ui/film/studio.js` | The surface |

Films live in `<save folder>/Films/<name>/`. Existing takes, edits and folders are untouched,
and an older Fetch simply does not see films.

## Build order

1. Thin chain: script, set, cut, export, driven from a test.
2. The studio surface on top of it.
3. The agent writing the script, fixing its own failed steps and checking the result.
4. Filming by hand, with the prompter.
5. Voice, captions, cards, music.
6. Wide, square, vertical. Shoot again.
7. The shell and the older screens brought to the same design.
8. The site.

Next after this: editing by deleting words, automatic redaction, simulator scenes shot by Fetch.
