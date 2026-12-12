const DRAFT_KEY = "gacha-word-quest-data";
const EDITOR_TIERS = [
  { key: "common", label: "Common", points: 200, color: "#a79ead" },
  { key: "uncommon", label: "Uncommon", points: 400, color: "#4d94e8" },
  { key: "rare", label: "Rare", points: 800, color: "#78ae4f" },
  { key: "superRare", label: "Super Rare", points: 1600, color: "#f19a37" },
  { key: "legendary", label: "Legendary", points: 3200, color: "#a95de3" }
];
const editor$ = (selector) => document.querySelector(selector);
let publishedData = [];
let draftData = [];
let selectedQuestion = 0;
const liveEditor = location.pathname === "/admin/editor";
const draftKey = liveEditor ? DRAFT_KEY + "-admin" : DRAFT_KEY;
let revision = "";
let publishing = false;

function cloneData(data) {
  return JSON.parse(JSON.stringify(data));
}

function validQuestionShape(data) {
  return Array.isArray(data) && data.length >= 7 && data.every((question) =>
    question && typeof question.id === "string" && typeof question.category === "string" &&
    typeof question.promptEn === "string" && typeof question.promptJa === "string" &&
    Array.isArray(question.answers)
  );
}

function setStatus(message, error) {
  const status = editor$("#save-status");
  status.querySelector("span:last-child").textContent = message;
  status.classList.toggle("error", Boolean(error));
}

const publishButton = editor$("#publish-live");

function setPublishButton(label, busy = false) {
  publishButton.textContent = label;
  publishButton.disabled = busy;
  publishButton.setAttribute("aria-busy", String(busy));
}

function saveDraft() {
  if (liveEditor && !publishing) setPublishButton("Publish Live");
  try {
    localStorage.setItem(draftKey, JSON.stringify(liveEditor ? { revision, questions: draftData } : draftData));
    setStatus(liveEditor ? "Unpublished changes · saved in this browser" : "Draft saved in this browser", false);
    updateCount();
  } catch (_) {
    setStatus("Could not save this browser draft", true);
  }
}

function renderQuestionChoices() {
  editor$("#question-select").innerHTML = draftData.map((question, index) =>
    '<option value="' + index + '">Q' + (index + 1) + " · " + escapeHtml(question.category) + " — " + escapeHtml(question.promptEn) + "</option>"
  ).join("");
  editor$("#question-select").value = String(selectedQuestion);
}

function renderQuestionFields() {
  const question = draftData[selectedQuestion];
  if (!question) return;
  editor$("#prompt-en").value = question.promptEn;
  editor$("#prompt-ja").value = question.promptJa;
  editor$("#category-label").value = question.category;
}

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function searchText(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/[-‐‑–—]+/g, " ").trim();
}

function filteredAnswers() {
  const question = draftData[selectedQuestion];
  if (!question) return [];
  const query = searchText(editor$("#word-search").value);
  const rank = (tier) => EDITOR_TIERS.findIndex((item) => item.key === tier);
  return question.answers
    .map((answer, index) => ({ answer, index }))
    .filter(({ answer }) => [answer.word, answer.ja, ...(answer.aliases || [])]
      .some((form) => searchText(form).includes(query)))
    .sort((a, b) => rank(a.answer.tier) - rank(b.answer.tier) ||
      a.answer.word.localeCompare(b.answer.word, "en", { sensitivity: "base" }));
}

function renderAnswerRows() {
  const rows = filteredAnswers();
  const body = editor$("#answer-rows");
  body.innerHTML = rows.map(({ answer, index }) => {
    const tierOptions = EDITOR_TIERS.map((tier) =>
      '<option value="' + tier.key + '"' + (answer.tier === tier.key ? " selected" : "") + '>' + tier.label + " · " + tier.points + " pts</option>"
    ).join("");
    return '<tr data-answer-index="' + index + '">' +
      '<td><input data-field="word" aria-label="English word" value="' + escapeHtml(answer.word) + '" placeholder="English word" /></td>' +
      '<td><input data-field="ja" aria-label="Japanese translation" lang="ja" value="' + escapeHtml(answer.ja) + '" placeholder="日本語" /></td>' +
      '<td><select data-field="tier" aria-label="Rarity" class="tier-select" style="--tier-color:' + (EDITOR_TIERS.find((tier) => tier.key === answer.tier) || EDITOR_TIERS[0]).color + '">' + tierOptions + '</select></td>' +
      '<td><input data-field="aliases" aria-label="Accepted aliases" value="' + escapeHtml((answer.aliases || []).join("; ")) + '" placeholder="Alternate spellings or names" /></td>' +
      '<td><button class="remove-answer" data-remove="' + index + '" type="button" aria-label="Remove ' + escapeHtml(answer.word || "blank answer") + '">×</button></td>' +
      '</tr>';
  }).join("");
  editor$("#empty-search").hidden = rows.length !== 0;
  updateCount();
}

function updateCount() {
  const question = draftData[selectedQuestion];
  const visible = question ? filteredAnswers().length : 0;
  const total = question ? question.answers.length : 0;
  editor$("#word-count").textContent = visible === total ? total + " WORDS" : visible + " / " + total + " WORDS";
}

function renderEditor() {
  renderQuestionChoices();
  renderQuestionFields();
  renderAnswerRows();
}

function aliasesFromText(value) {
  return value.split(";").map((alias) => alias.trim()).filter(Boolean);
}

function updateField(target) {
  const question = draftData[selectedQuestion];
  if (!question) return;
  const row = target.closest("tr[data-answer-index]");
  if (!row) {
    if (target.id === "prompt-en") question.promptEn = target.value;
    if (target.id === "prompt-ja") question.promptJa = target.value;
    if (target.id === "category-label") {
      question.category = target.value;
      renderQuestionChoices();
      editor$("#question-select").value = String(selectedQuestion);
    }
    saveDraft();
    return;
  }
  const answer = question.answers[Number(row.dataset.answerIndex)];
  const field = target.dataset.field;
  if (!answer || !field) return;
  if (field === "aliases") answer.aliases = aliasesFromText(target.value);
  else answer[field] = target.value;
  if (field === "tier") target.style.setProperty("--tier-color", (EDITOR_TIERS.find((tier) => tier.key === target.value) || EDITOR_TIERS[0]).color);
  saveDraft();
}

function validateForExport() {
  if (!validQuestionShape(draftData)) return "The file must contain at least seven questions.";
  for (const question of draftData) {
    if (!question.category.trim() || !question.promptEn.trim() || !question.promptJa.trim()) return "Fill in each question's category and prompts before exporting.";
    for (const answer of question.answers) {
      if (!answer.word || !answer.word.trim() || !answer.ja || !answer.ja.trim()) return "Every answer needs an English word and Japanese translation. Remove any blank rows.";
      if (!EDITOR_TIERS.some((tier) => tier.key === answer.tier)) return "Choose a valid rarity for every word.";
    }
  }
  return "";
}

function downloadJson() {
  const problem = validateForExport();
  if (problem) {
    setStatus(problem, true);
    return;
  }
  const file = new Blob([JSON.stringify(draftData, null, 2) + "\n"], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "questions.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  setStatus("Downloaded a copy of this question list", false);
}

async function importJson(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!validQuestionShape(data)) throw new Error("The file must contain at least seven questions in this game's format.");
    const incomingById = new Map(data.map((question) => [question.id, question]));
    draftData = data.length < publishedData.length
      ? cloneData(publishedData.map((question) => incomingById.get(question.id) || question))
      : cloneData(data);
    selectedQuestion = 0;
    renderEditor();
    saveDraft();
    setStatus("Imported and saved as this browser's draft", false);
  } catch (error) {
    setStatus(error.message || "That JSON file could not be read.", true);
  }
}

async function loadEditor() {
  try {
    const response = await fetch(liveEditor ? "/admin/api/questions" : "./data/questions.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load the published question file.");
    const data = await response.json();
    publishedData = liveEditor ? data.questions : data;
    revision = liveEditor ? data.revision : "";
    if (!validQuestionShape(publishedData)) throw new Error("The published question file needs at least seven questions.");
    const saved = localStorage.getItem(draftKey);
    if (saved) {
      try {
        const stored = JSON.parse(saved);
        if (liveEditor && stored.revision !== revision) throw new Error("Stale draft");
        const parsed = liveEditor ? stored.questions : stored;
        const draftsById = new Map(validQuestionShape(parsed) ? parsed.map((question) => [question.id, question]) : []);
        draftData = cloneData(publishedData.map((question) => draftsById.get(question.id) || question));
      } catch (_) {
        draftData = cloneData(publishedData);
      }
    } else {
      draftData = cloneData(publishedData);
    }
    const review = new URLSearchParams(location.hash.slice(1));
    const index = draftData.findIndex((q) => q.id === review.get("question"));
    if (index >= 0) {
      selectedQuestion = index;
      editor$("#word-search").value = (review.get("word") || "").slice(0, 45);
    }
    renderEditor();
    const missedWord = (review.get("word") || "").slice(0, 45);
    if (index >= 0 && missedWord) {
      editor$("#add-answer").dataset.reviewWord = missedWord;
      editor$("#add-answer").textContent = "Add “" + missedWord + "”";
    }
    const dirty = JSON.stringify(draftData) !== JSON.stringify(publishedData);
    setStatus(dirty ? "Unpublished draft loaded" : "Published word list loaded", false);
    if (liveEditor) {
      editor$("#publish-controls").hidden = false;
      editor$("#admin-play").hidden = false;
      editor$("#editor-note-text").textContent = "Publish Live makes your changes official for new dives. Unpublished edits stay in this browser.";
    }
  } catch (error) {
    setStatus(error.message || "Could not load the word list.", true);
  }
}

editor$("#question-select").addEventListener("change", (event) => {
  selectedQuestion = Number(event.target.value);
  resetAddAnswerButton();
  editor$("#word-search").value = "";
  renderQuestionFields();
  renderAnswerRows();
});
editor$("#word-search").addEventListener("input", renderAnswerRows);
document.querySelector(".prompt-editor").addEventListener("input", (event) => updateField(event.target));
editor$("#answer-rows").addEventListener("input", (event) => updateField(event.target));
editor$("#answer-rows").addEventListener("change", (event) => {
  const select = event.target;
  if (select.dataset.field !== "tier") return;
  const index = select.closest("tr").dataset.answerIndex;
  updateField(select);
  renderAnswerRows();
  editor$(`tr[data-answer-index="${index}"] select`)?.focus({ preventScroll: true });
});
editor$("#answer-rows").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove]");
  if (!button) return;
  draftData[selectedQuestion].answers.splice(Number(button.dataset.remove), 1);
  renderAnswerRows();
  saveDraft();
});
function resetAddAnswerButton() {
  const button = editor$("#add-answer");
  if (!button.dataset.reviewWord) return;
  delete button.dataset.reviewWord;
  button.textContent = "＋ ADD WORD";
}

editor$("#add-answer").addEventListener("click", () => {
  const word = editor$("#add-answer").dataset.reviewWord || "";
  resetAddAnswerButton();
  const index = draftData[selectedQuestion].answers.length;
  draftData[selectedQuestion].answers.push({ word, ja: "", tier: "common", aliases: [] });
  editor$("#word-search").value = "";
  renderAnswerRows();
  saveDraft();
  const blank = editor$(`tr[data-answer-index="${index}"] input[data-field="word"]`);
  if (blank) blank.focus();
});
editor$("#export-json").addEventListener("click", downloadJson);
editor$("#import-json").addEventListener("click", () => editor$("#json-file").click());
editor$("#json-file").addEventListener("change", (event) => importJson(event.target.files[0]));
editor$("#reset-draft").addEventListener("click", () => {
  if (!window.confirm("Discard this browser's draft and reload the published word list?")) return;
  localStorage.removeItem(draftKey);
  draftData = cloneData(publishedData);
  selectedQuestion = 0;
  editor$("#word-search").value = "";
  renderEditor();
  if (liveEditor) setPublishButton("Publish Live");
  setStatus("Reset to the published word list", false);
});

publishButton.addEventListener("click", async () => {
  if (publishing || !revision) return;
  const problem = validateForExport();
  if (problem) return setStatus(problem, true);
  const submitted = cloneData(draftData);
  if (JSON.stringify(submitted) === JSON.stringify(publishedData)) {
    setPublishButton("Up to date ✓");
    return setStatus("This list already matches what players see in new dives.", false);
  }
  publishing = true;
  setPublishButton("Publishing…", true);
  setStatus("Publishing…", false);
  try {
    const response = await fetch("/admin/api/questions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revision, questions: submitted })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.revision) {
      throw new Error(data?.error || "Could not confirm publishing. Check your connection and admin sign-in.");
    }
    revision = data.revision;
    publishedData = submitted;
    if (JSON.stringify(draftData) === JSON.stringify(submitted)) {
      setPublishButton("Published ✓");
      setStatus("Published live · available in new dives", false);
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // The server has already saved the live list.
      }
    } else {
      setPublishButton("Publish newer edits");
      saveDraft();
    }
  } catch (error) {
    setPublishButton("Retry publish");
    setStatus(error.message || "Could not confirm publishing. Check your connection.", true);
  } finally {
    publishing = false;
  }
});

loadEditor();
