# Vision board

A phone app that turns your goals into a board of photos. It installs from the browser, works offline, and keeps all goals and photos on your own device.

- **Board:** up to three current goals as photos that get brighter as you progress. Save it as a phone background or an A4 page.
- **Goals:** one big list, small steps, dates, and repeating goals that run for a set time.
- **Small steps from your own AI:** copy a prompt, paste the answer back, edit before keeping.
- **Map:** everything you have finished, by month. Zoom, move around, and share a picture of it.

## Install

Open the site in Chrome on Android, then choose "Add to Home screen" in the menu.

## Change it

There is no build step: these are plain HTML, CSS and JavaScript files.
After changing any file, raise `VERSION` in `sw.js` and `js/version.js`, or installed phones keep the old version.
The prompt used for slicing goals is in `docs/slicing-prompt.txt` and `js/slice.js`.

Photos found online come from Wikimedia Commons and Openverse. The font is Gabarito (SIL Open Font License, see `fonts/OFL.txt`).
