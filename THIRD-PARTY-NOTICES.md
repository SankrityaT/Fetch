# Third-party notices

Fetch itself is GPL-3.0-or-later (see `LICENSE`). It also ships and depends on the
work below. This file exists so that everything Fetch distributes is accounted for.

## FFmpeg 9.0  (bundled binary, `vendor/ffmpeg`)

Fetch ships a compiled FFmpeg executable and runs it as a **separate process**. It
does not link any `libav*` library into the application.

This build is configured with `--enable-gpl` and includes **libx264**, **libx265**
and **libvidstab**, all of which are GPLv2-or-later. **The bundled binary is therefore
covered by the GNU General Public License, version 2 or later.**

Copyright (c) 2000-2026 the FFmpeg developers.
FFmpeg is free software; you can redistribute it and/or modify it under the terms of
the GNU General Public License as published by the Free Software Foundation; either
version 2 of the License, or (at your option) any later version. The full text is in
`LICENSE` (GPL-3.0 is a later version of the same license).

### Written offer of source code

The complete corresponding source for the FFmpeg build shipped with Fetch, and for
the GPL libraries linked into it, is available for at least three years from the date
you received this software. Request it by opening an issue at
<https://github.com/SankrityaT/Fetch/issues> or by email, and you will be sent the
sources on a physical medium or by download, at no charge beyond the cost of
distribution.

Upstream sources:

- FFmpeg 9.0: <https://ffmpeg.org/releases/> and <https://git.ffmpeg.org/ffmpeg.git>
- x264: <https://code.videolan.org/videolan/x264>
- x265: <https://bitbucket.org/multicoreware/x265_git>
- vid.stab: <https://github.com/georgmartius/vid.stab>

### Build recipe

The exact configuration this binary was built with, which forms part of the
"scripts used to control compilation" the GPL requires:

```
     --prefix=/Volumes/tempdisk/sw --extra-cflags=-fno-stack-check --arch=arm64 
    --cc=/usr/bin/clang --enable-gpl --enable-libvmaf --enable-libopenjpeg 
    --enable-libopus --enable-libmp3lame --enable-libx264 --enable-libx265 
    --enable-libvvenc --enable-libvpx --enable-libwebp --enable-libass 
    --enable-libfreetype --enable-fontconfig --enable-libtheora 
    --enable-libvorbis --enable-libsnappy --enable-libaom --enable-libvidstab 
    --enable-libzimg --enable-libsvtav1 --enable-libharfbuzz --enable-libkvazaar 
    --pkg-config-flags=--static --enable-ffplay --enable-neon 
    --enable-runtime-cpudetect --disable-indev=qtkit --disable-indev=x11grab_xcb  
    Exiting with exit code 0 
```

### Libraries compiled into that binary

| Library | License |
|---|---|
| libx264, libx265, libvidstab | GPLv2-or-later (these are what make the binary GPL) |
| libmp3lame, libkvazaar | LGPLv2.1-or-later |
| libopus, libvorbis, libtheora, libvpx, libwebp, libsnappy | BSD |
| libaom, libsvtav1 | BSD + AOM patent grant |
| libvmaf, libopenjpeg | BSD-2 |
| libass | ISC |
| libfreetype | FTL or GPLv2 (dual) |
| fontconfig, libharfbuzz | MIT-style |
| libvvenc | BSD-3 (modified) |
| libzimg | WTFPL |

Note on patents: H.264 and HEVC are subject to patent licensing (Via LA / MPEG-LA)
in some jurisdictions. That is separate from copyright licensing and is not resolved
by the GPL.

## Speech recognition

On-device transcription uses **FluidAudio** with the **Parakeet** model, invoked as a
separate process (`Transcribe.app`). See <https://github.com/FluidInference/FluidAudio>
for its license and model terms. The model is not redistributed in this repository.

## Fonts (`assets/fonts/`)

| Font | License |
|---|---|
| Anton | SIL Open Font License 1.1 |
| Bricolage Grotesque | SIL Open Font License 1.1 |
| Fraunces | SIL Open Font License 1.1 |
| Geist, Geist Mono | SIL Open Font License 1.1 |
| Hedvig Letters Serif | SIL Open Font License 1.1 |
| Instrument Serif | SIL Open Font License 1.1 |
| Inter Tight | SIL Open Font License 1.1 |

## Icons

Phosphor Icons, MIT. <https://phosphoricons.com>

## Electron

Electron and Chromium are distributed under the MIT license and the licenses listed
in the Chromium source tree. See <https://github.com/electron/electron>.

## Backdrops (`assets/backdrops/`)

Ten of the backdrops that ship are photographs from [Unsplash](https://unsplash.com),
used under the [Unsplash License](https://unsplash.com/license): free to use, copy and
modify, including commercially, with no permission needed. Attribution is not required
by the licence, and Fetch gives it anyway: each photographer is named here, in
`assets/backdrops/credits.json`, and beside the backdrop in the picker. The files are
resized to 2560x1440 and recompressed; nothing else is changed.

| File | Photograph | Photographer | Photo page |
|---|---|---|---|
| `amber-dusk.jpg` | A clear sky from pale blue to warm orange | [César Couto](https://unsplash.com/@xcrap) | <https://unsplash.com/photos/blue-and-orange-gradient-27HiryxnHJk> |
| `blue-dunes.jpg` | Pismo Beach dunes in the blue hour | [Jeremy Bishop](https://unsplash.com/@jeremybishop) | <https://unsplash.com/photos/landscape-photography-of-empty-deset--FKhxUvwImw> |
| `crescent-moon.jpg` | Crescent moon over Venice Beach at sunset | [Jeremy Bishop](https://unsplash.com/@jeremybishop) | <https://unsplash.com/photos/crescent-moon-on-blue-sky-B3hNQbPSg0I> |
| `forest-fog.jpg` | Fog over a forest in Jiuzhai Valley | [Inggrid Koe](https://unsplash.com/@inggridkoe) | <https://unsplash.com/photos/gray-forest-with-fog-kbKEuU-YEIw> |
| `mountain-haze.jpg` | Mountain ranges in haze | [Fabrizio Conti](https://unsplash.com/@conti_photos) | <https://unsplash.com/photos/silhouette-of-mountain-ranges-during-daytime-9CfajiGQL0o> |
| `night-sky.jpg` | Stars behind thin night cloud | [Blair Fraser](https://unsplash.com/@mrblairfraser) | <https://unsplash.com/photos/stars-behind-wispy-night-clouds-aI1tDC8PaLM> |
| `pastel-dusk.jpg` | A clear sky at dusk, blue to rose | [César Couto](https://unsplash.com/@xcrap) | <https://unsplash.com/photos/clear-sky-during-daytime-hNZ6WOOnQpk> |
| `red-dune.jpg` | Red dunes near Dubai | [Mikk Tõnissoo](https://unsplash.com/@themikk) | <https://unsplash.com/photos/black-textile-PWf-Dr2qpOo> |
| `still-sea.jpg` | Grey sky fading into dark water | [Kristaps Ungurs](https://unsplash.com/@kristapsungurs) | <https://unsplash.com/photos/gray-sky-fading-into-dark-water-b0-IRGX-D3Y> |
| `white-plaster.jpg` | White plaster wall | [thomas heintz](https://unsplash.com/@thomas2006) | <https://unsplash.com/photos/white-textured-plaster-wall-surface-0tgMnMIYQ9Y> |

The other two, `linen-bone` and `blueprint-grid`, are generated by
`tools/make-backdrops.js`, which is in this repository, and are covered by Fetch's own
licence along with the rest of it.

A photograph someone fetches through the backdrop picker's Unsplash search is
downloaded into their own backdrops folder, never into the app, and is credited in the
`credits.json` beside it. A backdrop someone drops into the folder themselves is theirs
and is never distributed.

## Device frames (`ui/compositor/gl.js`)

Nothing third-party, and nothing traced. The browser, window, laptop and phone frames
the compositor draws are built at render time from rectangles, corner radii and two
tones in `deviceCanvas`; no image, outline, font or shape is taken from any product,
and none carries a wordmark or a vendor's colours. A window's three dots are the
shell's own tone rather than one desktop's red, amber and green, a laptop is a slab and
a shallow foot with no keyboard or hinge, and a phone has a speaker slit and no notch,
island or home bar. The browser one is also the only frame Fetch ever draws in place of
a real one: `frame.chrome: clean` draws it only where the page's own place in the window
is known and the recorded chrome has been cropped away, so a drawn bar never sits round
a real product's. They are covered by Fetch's own licence along with the rest of the
repository.

## Interface components (`ui/bussin/`, built from `tools/bussin/`)

The message box, its model picker, the menus, the search and the toasts come from Bussin
UI, which belongs to the same person as Fetch and is published here, in the part Fetch
uses, under Fetch's own licence. Its icons were drawn for it. The built files also contain:

- **React**, **React DOM** and **Scheduler**, MIT, Copyright (c) Meta Platforms, Inc. and affiliates.
- **Tailwind CSS** (the generated stylesheet), MIT, Copyright (c) Tailwind Labs, Inc.
- Marks of model makers and of apps, drawn from **svgl** (MIT, Copyright (c) 2022 Pablo
  Hdez) and **models.dev** (MIT, Copyright (c) 2025 models.dev). The marks themselves
  belong to their owners and are used only to name the model or the app being picked.

No typeface is in them: they use the ones Fetch already ships.

The MIT licence: permission is hereby granted, free of charge, to any person obtaining a
copy of this software and associated documentation files, to deal in the software without
restriction, including without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of it, subject to the above copyright notice
and this permission notice being included in all copies or substantial portions of it. The
software is provided "as is", without warranty of any kind.

## Mascot artwork

The Biscuit artwork in `assets/mascot/` was generated with AI image tools and is
released under the same GPL-3.0-or-later terms as the rest of this repository.
