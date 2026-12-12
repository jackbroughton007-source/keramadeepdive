# Kerama Deep Dive

A browser-based vocabulary game for Japanese elementary and middle-school English learners. In seven rounds, players name words that fit a category. Standard Dive gives players 30 seconds per question, and Free Dive has no time limit. Rarer teacher-reviewed answers earn more points and move the dive deeper.

## Play locally on macOS

There is no build step or dependency installation. In Terminal, run:

```sh
cd "/Users/jackbroughton/Documents/ChatGPT/keramadeepdive"
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173 in a browser. Leave Terminal open while playing; press Control+C there to stop the preview. If Node.js and npm are installed, `npm start` also works.

## Edit questions and answer banks

All prompts, Japanese translations, accepted answer names, aliases, and rarity tiers are in `data/questions.json`. The bundled pool has eighteen questions. Each dive draws seven without repeats unless a teacher selects exactly seven in the title screen picker. The editor can display and export the full pool.

For local previews, open `editor.html`. Its edits stay in that browser and can be exported as JSON.

### Live teacher access

The live editor is at `/admin/editor`. Open **Play as admin** for an untimed dive with a **Publish and accept answer** form when a word is missing. After an accepted answer, use **Official rarity → Publish rarity** to set its tier for everyone starting a new dive. Dives already in progress keep their existing answer list and score.

Set up a Cloudflare Access self-hosted application for the production hostname under `/admin/*`. Enable One-time PIN and allow only the teacher's email. Configure the Worker with `ADMIN_EMAIL`, `ACCESS_TEAM` (the team name before `.cloudflareaccess.com`), and `ACCESS_AUD` (the application's audience). The Worker independently verifies the signed Access token on each admin request.

Create a D1 database called `kerama-answer-bank`, apply `migrations/0001_answer_bank.sql`, and bind it to the Worker as `ANSWER_BANK`. Put the database name and ID in the Worker configuration so recurring GitHub builds keep the binding. The bundled JSON is the initial official list. After the first live publish, D1 owns that list across deploys. Use the live editor or import an updated exported list there for subsequent vocabulary changes.

Each question has an id, category, promptEn, promptJa, and answers. Each answer has a canonical word, Japanese translation (`ja`), a tier, and optional aliases. The five tiers award 200, 400, 800, 1,600, and 3,200 points. They add 50, 150, 450, 800, and 1,200 metres respectively, so rarer answers move the dive farther. All aliases share the canonical answer’s translation, tier, points, and depth increase.

The game normalizes capitalization and punctuation, then offers a spelling suggestion only when it points clearly to one reviewed answer. The player can confirm with Enter or edit their answer. Plausible unrecognized submissions appear in the end-of-game teacher review note.

## Deploy

This is plain HTML, CSS, JavaScript, and JSON and can be hosted as a static site. To use GitHub Pages, publish from the main branch and repository root after pushing the project.

## Artwork

The title screen uses an original generated pixel-art scene in `public/assets/ocean-background.png`. During gameplay, the ocean is a tall illustrated world with separate animated layers that scrolls and darkens with each answer's rarity-based depth increase; light, particles, fish, seaweed, bubbles, and the submarine animate independently. The original supplied Gacha artwork remains in `public/assets/source/` as project archive material.
