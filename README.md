# Second Brain 3D (Obsidian plugin)

Shows your vault as a glowing 3D graph that morphs into a network, brain, orbs, heart, galaxy, body or grid.

## Install on a phone (BRAT)
1. In Obsidian: Settings → Community plugins → turn off Restricted mode.
2. Browse → search **BRAT** → Install → Enable.
3. BRAT's settings → **Add beta plugin** → paste this repository's link → Add plugin.
4. Settings → Community plugins → turn on **Second Brain 3D**.
5. Open it from the brain icon, or the command "Second Brain 3D: Open Second Brain".

If this repository is private, BRAT also needs a GitHub personal access token with read access to it (BRAT's settings → GitHub personal access token).

## Install on a computer (manual)
Download `main.js`, `manifest.json` and `styles.css` from the latest release into `<your vault>/.obsidian/plugins/second-brain-3d/`, then refresh and enable it under Community plugins.

## Claude's brain
Tap **Load Claude's brain** on the empty screen, or run the command "Install or update Claude's brain" (also in Settings → Second Brain 3D). It adds about 110 linked notes in a `Claude's Brain` folder, in six coloured areas: Your Projects, Science, Technology, Money & Business, Mind & Body, and History & Culture. After that, new notes load by themselves whenever the plugin updates (a weekly task adds what Claude has learned). Files in that folder are overwritten on update, so keep your own notes elsewhere. The notes are written in `data/claude-brain.txt`.

## Use
- Click a star to see its links; double-click, or press **Open note**, to open it in a new tab.
- Areas are your top-level folders (or first tag; change it in the plugin's settings). Up to 6 get their own colour, the rest are grouped as Other.
- Creation dates come from a `created` or `date` property if a note has one, otherwise from the file's creation time.
- On a phone, the **Brain** and **View** buttons in the top-right open the side panels.

## Releasing a new version
Bump `version` in `manifest.json` (and add it to `versions.json`), commit, then either publish a GitHub release whose tag is exactly that version (e.g. `1.0.1`), or run the Release workflow from the Actions tab with that version as the tag. The Release workflow builds the plugin and attaches `main.js`, `manifest.json` and `styles.css` to it.

## Build from source
`npm install && node build.mjs`
