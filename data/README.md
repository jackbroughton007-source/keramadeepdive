# Question file notes

Edit `questions.json` to maintain the content. Keep the seven prompts clear and concrete. For each prompt, review common school vocabulary plus familiar everyday words students may reasonably know, add regional or alternate names as aliases, and assign the Japanese translation and learner-appropriate rarity tier.

An answer entry looks like:

```json
{
  "word": "cotton candy",
  "ja": "わたあめ",
  "tier": "uncommon",
  "aliases": ["candy floss"]
}
```

Use one canonical `word` for the result display. All aliases share its translation, character, and points. Avoid adding an alias that could refer to a different answer in the same category. The game lets the teacher see unrecognized submissions at the end so reasonable omissions can be reviewed and added later.
