# Kerama Deep Dive

A browser-based vocabulary game for Japanese elementary and middle-school English learners. In seven timed rounds, players name words that fit a category. Rarer teacher-reviewed answers earn more points and move the dive deeper.

## Play locally on macOS

There is no build step or dependency installation. In Terminal, run:

```sh
cd "/Users/jackbroughton/Documents/ChatGPT/Gatcha"
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173 in a browser. Leave Terminal open while playing; press Control+C there to stop the preview. If Node.js and npm are installed, `npm start` also works.

## Edit questions and answer banks

All prompts, Japanese translations, accepted answer names, aliases, and rarity tiers are in `data/questions.json`. The official pool currently has fifteen questions. Each dive draws seven without repeats unless a teacher selects exactly seven in the title screen picker. The editor can display and export the full pool.

Open `editor.html` to use the Teacher Word List Editor. Drafts are saved in that browser. Export JSON to update `data/questions.json` in the project.

Each question has an id, category, promptEn, promptJa, and answers. Each answer has a canonical word, Japanese translation (`ja`), a tier, and optional aliases. The five tiers award 200, 400, 800, 1,600, and 3,200 points. They add 50, 100, 200, 400, and 800 metres respectively, so rarer answers move the dive farther. All aliases share the canonical answer’s translation, tier, points, and depth increase.

The game normalizes capitalization and punctuation, then allows a conservative spelling match only when it points clearly to one reviewed answer. Plausible unrecognized submissions appear in the end-of-game teacher review note.

## Deploy

This is plain HTML, CSS, JavaScript, and JSON and can be hosted as a static site. To use GitHub Pages, publish from the main branch and repository root after pushing the project.

## Artwork

The title screen uses an original generated pixel-art scene in `public/assets/ocean-background.png`. During gameplay, the ocean is a tall illustrated world with separate animated layers that scrolls and darkens with each answer's rarity-based depth increase; light, particles, fish, seaweed, bubbles, and the submarine animate independently. The original supplied Gacha artwork remains in `public/assets/source/` as project archive material.
