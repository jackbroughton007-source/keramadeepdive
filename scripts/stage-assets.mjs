import { copyFile, mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const pages = ["index.html", "editor.html", "styles.css", "dive.css", "editor.css"];
const files = new Set([...pages, "game.js", "editor.js", "data/questions.json"]);

// Follow the artwork references in the public pages and stylesheets.
for (const page of pages) {
  const source = await readFile(page, "utf8");
  for (const asset of source.matchAll(/public\/assets\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.[a-z0-9]+/gi)) {
    files.add(asset[0]);
  }
}

for (const file of files) {
  const destination = join("dist", file);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(file, destination);
}
console.log(`Staged ${files.size} public files.`);
