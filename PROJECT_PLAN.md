# Kerama Deep Dive — Project Plan

**Status:** Local prototype being redesigned from Gacha Word Quest into a student-friendly underwater vocabulary game. Krillion is a gameplay and visual reference; all game art, characters, wording, and interface implementation should be original.

## Purpose

Kerama Deep Dive is a vocabulary-recall game for Japanese elementary and middle-school English learners. Players read a category prompt, enter one English word, and continue exploring an underwater world. Uncommon but appropriate answers earn more points and move the dive farther down.

## Classroom play

- Each session draws seven different reviewed questions at random from the full pool. Teachers may choose exactly seven before starting.
- Standard Dive gives players 30 seconds per question. Free Dive has no time limit. Admin play is always untimed.
- Show the bilingual prompt for 1.2 seconds before accepting answers. Allow repeated attempts until an answer is accepted or the Standard Dive timer runs out.
- Prompts and accepted answers include Japanese support.
- A recognized answer is checked against the teacher-reviewed word bank and aliases. Offer a spelling suggestion only when there is one clear match. Award it after the player confirms or submits an exact answer.
- Keep unrecognized submissions for teacher review at the end of the session.

## Scoring and depth

The existing five teacher-assigned tiers and point values remain:

| Tier | Points |
| --- | ---: |
| Common | 200 |
| Uncommon | 400 |
| Rare | 800 |
| Super Rare | 1,600 |
| Legendary | 3,200 |

Rarity estimates what Okinawan elementary and junior high English learners are likely to produce on each prompt. Keep obvious first guesses in the lower tiers and make every higher tier reachable for beginners with English they may already know from class or everyday life in Okinawa. Treat the rarity as prompt-specific recall and adjust after observing real class answers. Judge the first idea a beginner might think of and type in 30 seconds, including accepted alternatives. When two adjacent tiers are equally plausible, award the higher tier. There is no quota for Super Rare or Legendary answers. Each tier adds a fixed depth increment alongside its points: Common 50m, Uncommon 150m, Rare 450m, Super Rare 800m, and Legendary 1,200m. Seven Legendary answers reach 8,400m. Keep score visible and explain that depth is a game progression scale.

## Visual and interaction direction

- Use a bright ocean surface as the start screen, then layer progressively darker ocean zones during play.
- Use a 16-bit-inspired palette with colorful coral and turquoise near the surface, then dark blue and violet at depth. Keep scenery sparse, with small swimming silhouettes, more rising bubbles, and eerie bioluminescent creatures deeper down. Preserve the shallow light through roughly 700m, then dim the terrain steadily into a dark trench with faintly visible walls and small bioluminescent plankton. Keep the submarine and gameplay HUD readable. Keep the submarine friendly, the HUD compact, and the prompt bilingual. Place the timer, answer field, and Dive button at the bottom of the play area.
- Keep the experience playful, calm, and readable for students. Preserve Japanese translations and friendly instructional feedback.
- Each accepted answer should trigger a brief depth movement before its score and word are revealed. The depth and score should update clearly; avoid long waits between answers.
- Honor reduced-motion preferences. Sound is on by default, and the browser remembers the player’s choice.
- Players can end a dive early from the gameplay HUD and review completed rounds. Results link back to Home and allow another dive.
- Results show the final score, approximate dive depth, zone reached, per-question words and points, and teacher review notes.

Krillion informs the broad idea of a timed rare-answer dive, a vertical ocean world that moves as the diver descends, depth and score in a fixed HUD, and rarity-based descent feedback. In the observed round flow, accepted words receive a rarity label and points, the depth increases according to that result, and the next prompt begins after the dive transition. Recreate those broad mechanics with original artwork, classroom language, and this project's reviewed answer banks. Do not reproduce Krillion's logo, exact UI art, mascot, text, or source code.

- Preserve the aspect ratio of ocean artwork at every screen size. Use separate reef, kelp canyon, and trench paintings with a coordinated lighting progression. Join them through overlapping open-water margins, using a matching water palette behind the transition. Keep sunlight anchored to the moving surface. Coral, kelp, and rocks belong on the canyon walls. Keep the lower middle of each intermediate scene as open water, so shelves and rocks never suggest a seabed before the dive reaches the bottom.
- Build the surface from an animated waterline, a separate rocking boat sprite, and underwater artwork without a painted horizon. Use a constant camera distance per scored metre at any depth. Extend the route with overlapping bands of existing scenery while preserving each painting’s original scale and framing. Give smaller answers extra feedback through the submarine dip, bubbles and sound.
- Start each session at the boat with an optional two-second camera descent, then show the first prompt and begin its reading beat. The launch awards zero points and depth. Returning to the surface brings the light back before the recap.
- Fill the browser viewport with the ocean during active gameplay. Overlay the depth HUD, prompt, and answer bar on the scene.
- During play, the ocean must visibly move as the player descends; do not use a stationary full-scene picture as the gameplay world. Move the layered water, scenery, light, particles, and wildlife upward at different rates, while keeping the HUD readable and the submarine in view.
- Make each accepted answer's rarity visibly determine its score and depth increase. Keep the five teacher-reviewed tiers and seven-round class format. Use an 8,400m maximum depth for the session and explain the current depth in metres.
- Keep the submitted word beside the submarine in its tier color during a rarity-paced descent and count depth as the ocean moves over 2.2 to 4.4 seconds. Drive the camera, numeric depth and scrolling ruler from the same live depth, with metre labels every 100m and ticks every 25m. Show the bilingual result and metres gained beside the submarine, then count points into the HUD with an optional tier cue. Give Common and Uncommon a quick bubble pop. Rare reveals a squid, Super Rare a jellyfish, and Legendary a gulper eel. Sunlit water reveals the creature near the surface, and the headlight fades in as the live depth increases from 300m to 1,200m. The submarine holds the same screen position across the result and next prompt. Rare adds a bright bubble trail, Super Rare adds a landing ring, and Legendary adds gathering sparks, a stronger golden beam, and a pause before the fanfare and score. The creature fades back into the dark while the result stays centered above the submarine. For high tiers, a short landing line meets the YOU marker with a soft ping. Let the teacher or player continue when ready.

## Content and implementation

- data/questions.json seeds the live D1 answer bank and supplies the local preview with the question pool, translations, canonical words, aliases, and teacher-assigned rarity tiers.
- index.html, styles.css, and game.js implement the game.
- editor.html, editor.css, and editor.js remain the teacher word-list editor. Local drafts can be exported as JSON. The signed-in live editor can publish to D1. Admin dives are untimed and can publish valid missed answers directly. An accepted answer’s reveal can publish its official rarity for new dives.
- The student interface remains static HTML/CSS/JavaScript. The local preview has no external dependencies. The live editor uses a Cloudflare Worker, Access, and D1.
- Use original pixel artwork for the scrolling terrain, fish, and submarine. Move the artwork, light, and bubbles on separate layers. The generated ocean image may remain on the title screen, but gameplay uses a moving ocean world rather than that still image. Keep the original supplied Gacha assets intact in public/assets/source/.
- Preview on macOS with `python3 -m http.server 4173 --bind 127.0.0.1`; `npm start` also works when Node.js/npm are installed.

## Priorities

1. Make the gameplay ocean scroll and change light/colour with cumulative answer rarity; keep the player and HUD legible.
2. Tune submarine movement, bubbles, fish drift, prompt reveal, and depth transitions in the running browser.
3. Visually check desktop and narrow mobile layouts, including the answer panel, Japanese text, and results.
4. Review the seven answer banks and tier assignments with the intended students.
5. Keep original source art intact; do not publish or upload without a current explicit request.
