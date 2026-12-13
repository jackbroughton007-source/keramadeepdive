const RARITIES = [
  { key: "common", label: "Common", points: 200, metres: 50, color: "#9fc1cc" },
  { key: "uncommon", label: "Uncommon", points: 400, metres: 150, color: "#63d0cf" },
  { key: "rare", label: "Rare", points: 800, metres: 450, color: "#95d969" },
  { key: "superRare", label: "Super Rare", points: 1600, metres: 800, color: "#ffc364" },
  { key: "legendary", label: "Legendary", points: 3200, metres: 1200, color: "#ff8fba" }
];
const ZONES = [
  { name: "SUNLIT REEF", threshold: 0, color: "#ffdc73" },
  { name: "BLUE WATER", threshold: 300, color: "#63d0cf" },
  { name: "TWILIGHT ZONE", threshold: 1200, color: "#95d969" },
  { name: "MIDNIGHT ZONE", threshold: 2800, color: "#ffc364" },
  { name: "DEEP TRENCH", threshold: 4600, color: "#ff8fba" }
];
const ROUND_SECONDS = 30;
const QUESTIONS_PER_DIVE = 7;
const PROMPT_READING_MS = 1200;
const LAUNCH_MS = 2000;
const SURFACE_MS = 1750;
const RULER_INTERVAL = 25;
const ORIGINAL_OCEAN_SCREENS = 14;
const ORIGINAL_MAX_DEPTH = 5600;
const LAUNCH_TRAVEL = .36;
const SCREENS_PER_METRE = (ORIGINAL_OCEAN_SCREENS - 1 - LAUNCH_TRAVEL) / ORIGINAL_MAX_DEPTH;
const RULER_TICKS_EACH_SIDE = 25;
const MAX_DIVE_DEPTH = QUESTIONS_PER_DIVE * RARITIES.at(-1).metres;
const OCEAN_SCREEN_HEIGHTS = 1 + LAUNCH_TRAVEL + MAX_DIVE_DEPTH * SCREENS_PER_METRE;
const adminPlay = location.pathname === "/admin/play";
const DRAFT_KEY = "gacha-word-quest-data";
const SOUND_KEY = "kerama-deep-dive-sound";

const $ = (selector) => document.querySelector(selector);
const homeScreen = $("#home-screen");
const playScreen = $("#play-screen");
const resultsScreen = $("#results-screen");
const answerInput = $("#answer-input");
const answerFeedback = $("#answer-feedback");
const answerForm = $("#answer-form");
const submitButton = answerForm.querySelector('button[type="submit"]');
const rulerScale = $("#depth-ruler-scale");
const landingLine = $("#answer-landing-line");
const oceanWorld = $("#ocean-world");
oceanWorld.style.setProperty("--ocean-screens", OCEAN_SCREEN_HEIGHTS);
oceanWorld.style.setProperty("--original-ocean-screens", ORIGINAL_OCEAN_SCREENS);
oceanWorld.style.setProperty("--launch-shift", -LAUNCH_TRAVEL * 100 + "%");

new ResizeObserver(([entry]) => {
  const height = entry.contentRect.height;
  if (!height) return;
  const pixelsPerMetre = height * SCREENS_PER_METRE;
  oceanWorld.style.setProperty("--pixels-per-metre", pixelsPerMetre + "px");
}).observe(oceanWorld);
const milestoneLines = ZONES.slice(1).map((zone) => {
  const line = document.createElement("div");
  line.className = "zone-milestone";
  line.style.setProperty("--zone-accent", zone.color);
  const label = document.createElement("span");
  label.textContent = zone.name + " · " + zone.threshold.toLocaleString("en-US") + " m";
  line.append(label);
  $("#zone-milestones").append(line);
  return { zone, line };
});
let rulerBase = null;
const revealBackdrop = $("#reveal-backdrop");
const revealCard = $("#reveal-card");

let questionSet = [];
let currentQuestions = [];
let currentIndex = 0;
let currentMode = adminPlay ? "free" : "standard";
let score = 0;
let secondsLeft = ROUND_SECONDS;
let roundEndsAt = 0;
let timerId = null;
let readingTimer = null;
let cinematicTimer = null;
let scoreFrame = 0;
let records = [];
let currentMisses = [];
let pendingAnswer = null;
let soundEnabled = true;
let audioContext = null;
let soundOutput = null;
let questionsReadyPromise = null;
let questionLoadError = "";

function setScreen(screen) {
  [homeScreen, playScreen, resultsScreen].forEach((item) => {
    const active = item === screen;
    item.hidden = !active;
    item.classList.toggle("active", active);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function tierFor(key) {
  return RARITIES.find((tier) => tier.key === key) || RARITIES[0];
}

function currentDepth() {
  return records.at(-1)?.depthAfter ?? 0;
}

function zoneForDepth(depth) {
  return [...ZONES].reverse().find((zone) => depth >= zone.threshold) || ZONES[0];
}

function renderDepth(depth, highlightedMilestone, landingDepth = null) {
  oceanWorld.style.setProperty("--depth-metres", depth);
  // Blend just past the reef and into twilight using the camera's live depth.
  const lightBlend = Math.max(0, Math.min(1, (depth - 300) / 900));
  oceanWorld.style.setProperty("--headlight-level", lightBlend * lightBlend * (3 - 2 * lightBlend));
  const progress = Math.min(depth / ORIGINAL_MAX_DEPTH, 1);
  const belowReef = Math.max(0, depth - 700);
  // Ease out of the sunlit reef before the water starts absorbing light quickly.
  const dimmingDepth = belowReef - 160 * (1 - Math.exp(-belowReef / 160));
  const shallowShade = Math.min(depth, 700) / ORIGINAL_MAX_DEPTH * .48;
  const depthShade = shallowShade + (.81 - shallowShade) * (1 - Math.pow(.5, dimmingDepth / 830));
  oceanWorld.style.setProperty("--depth-shade", depthShade);
  oceanWorld.style.setProperty("--plankton-visibility", Math.min(1, Math.max(0, (depth - 1500) / 2200)));
  oceanWorld.style.setProperty("--surface-bubbles", String(Math.max(0, 1 - progress * 3)));
  oceanWorld.style.setProperty("--far-shift", progress * 15 + "%");
  oceanWorld.style.setProperty("--mid-shift", progress * 12 + "vh");
  for (const { zone, line } of milestoneLines) {
    const distance = zone.threshold - depth;

    const visibility = Math.max(0, 1 - Math.abs(distance) / 175);
    const emphasis = zone === highlightedMilestone ? Math.max(0, 1 - Math.abs(distance) / 38) : 0;
    line.style.setProperty("--milestone-distance", distance);
    line.style.opacity = String(visibility * .46 + emphasis * .54);
  }
  $("#depth-value").textContent = Math.round(depth).toLocaleString("en-US") + "m";
  $("#depth-zone").textContent = depth === 0 ? "SURFACE" : zoneForDepth(depth).name;
  const base = Math.floor(depth / RULER_INTERVAL) * RULER_INTERVAL;
  if (base !== rulerBase) {
    rulerBase = base;
    const ticks = [];
    for (let offset = -RULER_TICKS_EACH_SIDE; offset <= RULER_TICKS_EACH_SIDE; offset++) {
      const metres = base + offset * RULER_INTERVAL;
      if (metres < 0 || metres > MAX_DIVE_DEPTH) continue;
      const major = metres % 100 === 0;
      const label = major ? '<span>' + metres.toLocaleString("en-US") + 'm</span>' : '';
      ticks.push('<div class="ruler-tick' + (major ? ' major' : '') + '" style="top:' +
        'calc(' + offset * RULER_INTERVAL + ' * var(--pixels-per-metre))">' + label + '</div>');
    }
    rulerScale.innerHTML = ticks.join("");
  }
  rulerScale.style.setProperty("--ruler-distance", base - depth);
  if (landingDepth !== null) {
    const remaining = landingDepth - depth;
    landingLine.style.setProperty("--landing-distance", remaining);
    landingLine.style.opacity = String(Math.max(0, 1 - remaining / 160));
  }
}

function updateDepthDisplay() {
  renderDepth(currentDepth());
  $("#score-total").textContent = score.toLocaleString("en-US");
}

function renderQuestion() {
  const question = currentQuestions[currentIndex];
  if (!question) return;
  currentMisses = [];
  updateDepthDisplay();
  $("#prompt-kicker").textContent = "PROMPT " + (currentIndex + 1) + " OF " + currentQuestions.length;
  $("#question-title").textContent = question.promptEn;
  $("#question-ja").textContent = question.promptJa;
  answerInput.value = "";
  answerInput.disabled = true;
  submitButton.disabled = true;
  clearAnswerSuggestion();
  cancelAnimationFrame(scoreFrame);
  playScreen.classList.remove("diving", "landed");
  landingLine.hidden = true;
  playScreen.style.removeProperty("--dive-duration");
  $("#timer-box").classList.remove("warning", "urgent");
  const timed = currentMode === "standard";
  secondsLeft = timed ? ROUND_SECONDS : Infinity;
  updateTimerDisplay();
  clearInterval(timerId);
  clearTimeout(readingTimer);
  $("#timer-unit").textContent = "READY";
  readingTimer = window.setTimeout(() => {
    $("#timer-unit").textContent = timed ? "SEC" : "UNTIMED";
    answerInput.disabled = false;
    submitButton.disabled = false;
    if (timed) {
      roundEndsAt = Date.now() + ROUND_SECONDS * 1000;
      timerId = window.setInterval(tick, 100);
    }
    answerInput.focus({ preventScroll: true });
  }, PROMPT_READING_MS);
}

function tick() {
  secondsLeft = Math.max(0, (roundEndsAt - Date.now()) / 1000);
  updateTimerDisplay();
  if (secondsLeft <= 0) finishRound(null, "timeout");
}

function updateTimerDisplay() {
  const shown = Math.ceil(secondsLeft);
  $("#timer-value").textContent = Number.isFinite(shown) ? String(shown) : "∞";
  const timerBox = $("#timer-box");
  timerBox.classList.toggle("warning", shown <= 10 && shown > 5);
  timerBox.classList.toggle("urgent", shown <= 5);
}

function normalize(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function damerauLevenshtein(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < rows; i += 1) matrix[i][0] = i;
  for (let j = 0; j < cols; j += 1) matrix[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + 1);
      }
    }
  }
  return matrix[a.length][b.length];
}

function acceptedForms(answer) {
  return [answer.word].concat(answer.aliases || []).map(normalize).filter(Boolean);
}

function matchAnswer(input, question) {
  const normalized = normalize(input);
  if (!normalized || normalized.length > 45) return null;
  const cleaned = normalized
    .replace(/^(?:i can see|i can find|i can wear|i would wear|i wear|i eat|i have|i like|i go by) /, "")
    .replace(/^(?:a pair of|a|an|the|some) /, "");
  for (const form of new Set([normalized, cleaned])) {
    for (const answer of question.answers) {
      if (acceptedForms(answer).includes(form)) return { answer, correction: null };
    }
  }
  const maxDistance = cleaned.length >= 9 ? 2 : cleaned.length >= 5 ? 1 : 0;
  if (!maxDistance) return null;
  let bestDistance = maxDistance + 1;
  const bestAnswers = new Map();
  for (const answer of question.answers) {
    for (const form of acceptedForms(answer)) {
      if (Math.abs(form.length - cleaned.length) > maxDistance) continue;
      const distance = damerauLevenshtein(cleaned, form);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestAnswers.clear();
      }
      if (distance === bestDistance && !bestAnswers.has(answer.word)) {
        bestAnswers.set(answer.word, { answer, correction: form });
      }
    }
  }
  return bestDistance <= maxDistance && bestAnswers.size === 1 ? [...bestAnswers.values()][0] : null;
}

function addMissedAnswer(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return;
  const exists = currentMisses.some((item) => normalize(item) === normalize(cleaned));
  if (!exists && currentMisses.length < 12) currentMisses.push(cleaned);
}

function clearAnswerSuggestion() {
  pendingAnswer = null;
  submitButton.firstElementChild.textContent = "DIVE";
  answerFeedback.textContent = "";
  answerFeedback.className = "answer-feedback";
}

function showAnswerSuggestion(raw, match) {
  pendingAnswer = { raw, answer: match.answer };
  const word = document.createElement("strong");
  word.textContent = match.correction;
  const hint = document.createElement("span");
  hint.lang = "ja";
  hint.textContent = "合っていたらEnter、ちがったら入力し直そう。";
  answerFeedback.className = "answer-feedback feedback-suggestion";
  answerFeedback.replaceChildren("Did you mean “", word, "”? Press Enter to accept or edit your answer. ", hint);
  submitButton.firstElementChild.textContent = "CONFIRM";
  if (adminPlay) {
    const add = document.createElement("button");
    add.type = "button";
    add.className = "suggestion-add-answer";
    add.textContent = "Add what I typed";
    add.addEventListener("click", () => {
      clearAnswerSuggestion();
      addMissedAnswer(raw);
      openMissingAnswer(raw);
    });
    answerFeedback.append(add);
  }
  if (document.activeElement !== answerInput) answerInput.focus({ preventScroll: true });
}

function submitAnswer(event) {
  event.preventDefault();
  if (answerInput.disabled || secondsLeft <= 0) return;
  const raw = answerInput.value.trim();
  if (!raw) {
    answerFeedback.innerHTML = 'Type a word first! <span lang="ja">英単語を入力してね。</span>';
    answerFeedback.className = "answer-feedback feedback-error";
    answerInput.focus();
    return;
  }
  playChime("submit");
  if (pendingAnswer?.raw === raw) {
    finishRound(pendingAnswer.answer, "answered");
    return;
  }
  clearAnswerSuggestion();
  const match = matchAnswer(raw, currentQuestions[currentIndex]);
  if (!match) {
    playChime("retry");
    addMissedAnswer(raw);
    if (adminPlay && normalize(raw)) {
      openMissingAnswer(raw);
      return;
    }
    answerFeedback.innerHTML = 'We don’t know that word yet. Try another! <span lang="ja">まだリストにないみたい。別の単語を試そう！</span>';
    answerFeedback.className = "answer-feedback feedback-error";
    answerInput.select();
    return;
  }
  if (match.correction) showAnswerSuggestion(raw, match);
  else finishRound(match.answer, "answered");
}

const missingDialog = $("#missing-answer-dialog");
const missingForm = $("#missing-answer-form");
const missingAliasTarget = $("#missing-alias-target");
const missingTier = $("#missing-tier");
let publishingAnswer = false;

function openMissingAnswer(raw) {
  const question = currentQuestions[currentIndex];
  missingForm.reset();
  $("#missing-answer-question").textContent = question.promptEn;
  $("#missing-word").value = raw;
  missingAliasTarget.replaceChildren(new Option("New answer", ""));
  for (const { word } of question.answers.slice().sort((a, b) => a.word.localeCompare(b.word))) {
    missingAliasTarget.add(new Option("Alias for " + word, word));
  }
  missingTier.replaceChildren(...RARITIES.map((tier) => new Option(tier.label, tier.key)));
  $("#missing-new-fields").hidden = false;
  $("#missing-answer-status").textContent = "";
  missingDialog.showModal();
}

missingAliasTarget.addEventListener("change", () => {
  $("#missing-new-fields").hidden = Boolean(missingAliasTarget.value);
});
$("#missing-cancel").addEventListener("click", () => missingDialog.close());
missingDialog.addEventListener("cancel", (event) => {
  if (publishingAnswer) event.preventDefault();
});
missingDialog.addEventListener("close", () => {
  if (!answerInput.disabled) answerInput.select();
});
async function loadLiveBank() {
  const response = await fetch("/admin/api/questions", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load the live list. Check your admin sign-in.");
  return response.json();
}

async function publishLiveBank(bank) {
  const response = await fetch("/admin/api/questions", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(bank)
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || "Could not publish. Check your admin sign-in.");
  }
}

missingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!adminPlay || publishingAnswer) return;
  const question = currentQuestions[currentIndex];
  const word = $("#missing-word").value.trim();
  const ja = $("#missing-ja").value.trim();
  const target = missingAliasTarget.value;
  const aliases = $("#missing-aliases").value.split(";").map((item) => item.trim()).filter(Boolean);
  const tier = missingTier.value;
  const status = $("#missing-answer-status");
  if (!normalize(word) || (!target && !ja)) {
    status.textContent = "Enter an English answer and, for a new answer, a Japanese translation.";
    return;
  }
  publishingAnswer = true;
  $("#missing-cancel").disabled = true;
  $("#missing-publish").disabled = true;
  status.textContent = "Publishing…";
  try {
    const bank = await loadLiveBank();
    const live = bank.questions.find((item) => item.id === question.id);
    if (!live) throw new Error("This question is no longer in the live list.");
    const forms = [word, ...(target ? [] : aliases)].map(normalize);
    const existing = new Set(live.answers.flatMap(acceptedForms));
    if (forms.some((form) => !form || existing.has(form)) || new Set(forms).size !== forms.length) {
      throw new Error("An answer or alternate spelling is already in the live list.");
    }
    let answer = { word, ja, tier, aliases };
    if (target) {
      answer = live.answers.find((item) => item.word === target);
      if (!answer) throw new Error("The existing answer changed. Start a new dive and try again.");
      answer.aliases = [...(answer.aliases || []), word];
    } else {
      live.answers.push(answer);
    }
    await publishLiveBank(bank);
    currentMisses = currentMisses.filter((miss) => normalize(miss) !== normalize(answerInput.value));
    missingDialog.close();
    finishRound(answer, "answered");
  } catch (error) {
    status.textContent = error.message || "Could not publish this answer.";
  } finally {
    publishingAnswer = false;
    $("#missing-cancel").disabled = false;
    $("#missing-publish").disabled = false;
  }
});

function finishRound(answer, status) {
  if (records[currentIndex]) return;
  clearAnswerSuggestion();
  clearInterval(timerId);
  answerInput.disabled = true;
  const tier = answer ? tierFor(answer.tier) : null;
  const points = tier ? tier.points : 0;
  const metres = tier?.metres ?? 0;
  const depthAfter = currentDepth() + metres;
  score += points;
  const record = { question: currentQuestions[currentIndex], answer: answer || null, tier: tier ? tier.key : null, points, metres, status, scoreAfter: score, depthAfter, misses: currentMisses.slice() };
  records[currentIndex] = record;
  if (answer) animateDive(tier, record);
  else {
    playChime("pass");
    showReveal(record);
  }
}

const DIVE_TIMINGS = [2200, 2500, 3050, 3700, 4400];
const TIER_ICONS = ["·", "◇", "✦", "✧", "✷"];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function countTo(duration, render, complete, delay = 0) {
  if (!duration) {
    render(1);
    complete();
    return;
  }
  const start = performance.now() + delay;
  function frame(now) {
    const t = Math.max(0, Math.min(1, (now - start) / duration));
    render(t);
    if (t < 1) scoreFrame = requestAnimationFrame(frame);
    else complete();
  }
  scoreFrame = requestAnimationFrame(frame);
}

// Draw on a low-resolution ocean plane. Both layers share the same contact point.
function drawKraken(progress) {
  const hull = $("#submarine img").getBoundingClientRect();
  const ocean = oceanWorld.getBoundingClientRect();
  const scale = hull.width / 84;
  const x = (hull.left - ocean.left + hull.width * .32) / scale;
  const y = (hull.top - ocean.top + hull.height * .74) / scale;
  const ease = (start, end) => {
    const t = Math.max(0, Math.min(1, (progress-start)/(end-start)));
    return t*t*(3-2*t);
  };
  const reach = ease(.13,.48);
  const release = ease(.76,.98);
  const grip = ease(.53,.64)*(1-ease(.76,.86));
  const contact = x*reach*(1-release) - 20*(1-reach+release);
  const elevation = y + (1-reach+release)*24;
  for (const [index, canvas] of [...document.querySelectorAll(".kraken-plane")].entries()) {
    const width = Math.ceil(ocean.width/scale), height = Math.ceil(ocean.height/scale);
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    const ctx=canvas.getContext("2d");
    ctx.clearRect(0,0,width,height);
    // Overlap the rear and near surfaces at the keel so the grip stays continuous.
    const steps = index ? 32 : Math.ceil(Math.max(12,contact+40));
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      if(index && grip===0)break;
      const wave=Math.sin(t*9-progress*3);
      const px=index ? contact+17*t*grip : -32+(contact+32)*t;
      const py=index ? elevation-14*grip*Math.sin(t*1.45) : elevation+(1-t)*(18+wave*23)+12*Math.sin(Math.PI*t);
      const r=index ? (4.6-2.5*t)*Math.min(1,grip*4) : 4.6+18*Math.pow(1-t,.70);
      ctx.fillStyle=index?"#38344b":"#28283e";
      ctx.beginPath();ctx.ellipse(px,py,r*1.05,r,0,0,2*Math.PI);ctx.fill();
      if(!index){
        ctx.fillStyle="#333247";ctx.beginPath();ctx.ellipse(px,py+r*.27,r*.88,r*.57,0,0,2*Math.PI);ctx.fill();
      }
    }
    if (index && grip < .35) continue;
    // Paint details after the whole silhouette so neighbouring body slices
    // cannot cover the rims. Cup spacing follows the taper of the arm.
    const surface = t => {
      const wave = Math.sin(t * 9 - progress * 3);
      return index
        ? [contact + 17*t*grip, elevation - 14*grip*Math.sin(t*1.45), (4.6-2.5*t)*grip]
        : [-32+(contact+32)*t, elevation+(1-t)*(18+23*wave)+12*Math.sin(Math.PI*t), 4.6+18*Math.pow(1-t,.7)];
    };
    const ellipse = (cx, cy, rx, ry, angle, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx,cy,rx,ry,angle,0,2*Math.PI);
      ctx.fill();
    };
    const length = index ? 22 : x+32;
    for (let t=.015, n=0; t<.985; n++) {
      const [cx,cy,r] = surface(t);
      const [nx,ny] = surface(t+.003);
      const angle = Math.atan2(ny-cy,nx-cx);
      ctx.save();
      ctx.translate(cx,cy);
      ctx.rotate(angle);
      // Broken ridges and mottled spots on the darker outer skin.
      ellipse(-r*.1,-r*.46,r*.29,r*.08,-.28,"#49435a");
      ellipse(r*.24,-r*(.22+.09*Math.sin(n*2)),r*.12,r*.065,.1,"#57495f");
      for (let row=0;row<2;row++) {
        const u = row ? r*.26 : -r*.19;
        const v = row ? r*.64 : r*.17;
        const size = r*(row ? .24 : .29);
        ellipse(u,v,size*1.14,size*.79,-.22,"#30273d");
        ellipse(u,v-.4,size,size*.67,-.22,row ? "#8e6c7a" : "#a4808a");
        ellipse(u+.15,v-.25,size*.55,size*.34,-.22,"#48364e");
        ellipse(u-size*.46,v-size*.37,size*.27,size*.11,-.24,"#c29b9d");
      }
      ctx.restore();
      t += Math.max(3,r*.88)/length;
    }
  }
}

function animateDive(tier, record) {
  const rank = RARITIES.indexOf(tier);
  const duration = reducedMotion.matches ? (rank === 4 ? 850 : 0) : DIVE_TIMINGS[rank];
  const previousDepth = record.depthAfter - record.metres;
  const deepestCrossed = ZONES.slice().reverse().find((zone) =>
    zone.threshold > previousDepth && zone.threshold <= record.depthAfter
  );
  $("#sinking-word").textContent = record.answer.word;
  const strongAnswer = rank >= 2;
  landingLine.hidden = !strongAnswer;
  if (strongAnswer) {
    landingLine.firstElementChild.textContent = "+" + record.metres.toLocaleString("en-US") + " m";
    landingLine.style.setProperty("--landing-distance", record.metres);
    landingLine.style.opacity = "0";
  }
  playScreen.dataset.tier = tier.key;
  playScreen.style.setProperty("--answer-accent", tier.color);
  playScreen.style.setProperty("--dive-duration", duration + "ms");
  playScreen.style.setProperty("--bubble-speed", (1.65 - rank * .25) + "s");
  playScreen.style.setProperty("--sub-dip", [13, 20, 30, 46, 62][rank] + "px");
  playScreen.style.setProperty("--sub-pitch", [3, 5, 7, 10, 13][rank] + "deg");
  playScreen.classList.add("diving");
  playChime(duration ? "sink" : "bubble");
  const bubbleMoments = rank >= 3 ? [.25, .5, .75] : [.34, .69];
  let nextBubble = 0;
  let radioPlayed = false;

  countTo(duration, (t) => {
    const eased = reducedMotion.matches ? 1 : t * t * (3 - 2 * t);
    const depth = previousDepth + (record.depthAfter - previousDepth) * eased;
    renderDepth(depth, deepestCrossed, strongAnswer ? record.depthAfter : null);
    if (rank === 4) drawKraken(reducedMotion.matches ? .68 : t);
    if (rank === 4 && t >= .52 && !radioPlayed) {
      playChime("radio");
      radioPlayed = true;
    }
    if (t < .96 && t >= bubbleMoments[nextBubble]) {
      playChime("drift");
      nextBubble += 1;
    }
  }, () => {
    if (strongAnswer) {
      playChime("landing-marker");
      playChime("settle");
    }
    const quickReveal = !strongAnswer;
    const scoreDelay = [100, 120, 250, 360, 740][rank];
    revealCard.style.setProperty("--score-delay", scoreDelay + "ms");
    showReveal(record);
    let cuePlayed = quickReveal;
    if (cuePlayed) playChime(tier.key);
    const startScore = record.scoreAfter - record.points;
    countTo(reducedMotion.matches ? 0 : quickReveal ? 320 : rank === 4 ? 760 : 520, (t) => {
      if (!cuePlayed && t > 0) {
        playChime(tier.key);
        cuePlayed = true;
      }
      const gain = Math.round(record.points * t);
      $("#score-total").textContent = (startScore + gain).toLocaleString("en-US");
      $("#reveal-score-value").textContent = "+" + gain.toLocaleString("en-US");
    }, () => {}, scoreDelay);
  });
}

const rarityForm = $("#admin-rarity-form");
const raritySelect = $("#admin-rarity-tier");
const rarityPublish = $("#admin-rarity-publish");
const rarityStatus = $("#admin-rarity-status");
let publishingRarity = false;

if (adminPlay) raritySelect.replaceChildren(...RARITIES.map((tier) => new Option(tier.label, tier.key)));

rarityForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const record = records[currentIndex];
  const tier = RARITIES.find((item) => item.key === raritySelect.value);
  if (!adminPlay || rarityForm.hidden || revealBackdrop.hidden || !record?.answer || !tier || publishingRarity) return;
  publishingRarity = true;
  raritySelect.disabled = true;
  rarityPublish.disabled = true;
  rarityStatus.textContent = "Publishing…";
  const stillShowingAnswer = () => records[currentIndex] === record && !revealBackdrop.hidden;
  try {
    const bank = await loadLiveBank();
    const question = bank.questions.find((item) => item.id === record.question.id);
    const answer = question?.answers.find((item) => item.word === record.answer.word);
    if (!answer) throw new Error("This answer has changed or been removed. Open the editor to review it.");
    if (answer.tier !== tier.key) {
      answer.tier = tier.key;
      await publishLiveBank(bank);
    }
    const message = tier.label + " is live for new dives.";
    if (stillShowingAnswer()) rarityStatus.textContent = message;
    else showToast(message);
  } catch (error) {
    const message = error.message || "Could not publish the rarity.";
    if (stillShowingAnswer()) rarityStatus.textContent = message;
    else showToast(message);
  } finally {
    publishingRarity = false;
    raritySelect.disabled = false;
    rarityPublish.disabled = false;
  }
});

function showReveal(record) {
  playScreen.classList.remove("diving");
  playScreen.classList.add("landed");
  const answer = record.answer;
  const passed = !answer;
  const tier = record.tier ? tierFor(record.tier) : null;
  const color = tier ? tier.color : "#9fc1cc";
  revealCard.style.setProperty("--tier-color", color);
  revealCard.dataset.tier = tier?.key || "";
  playScreen.dataset.tier = tier?.key || "";
  $("#reveal-icon").textContent = tier ? TIER_ICONS[RARITIES.indexOf(tier)] : "·";
  revealCard.classList.toggle("pass-mode", passed);
  $("#reveal-round").textContent = "PROMPT " + (currentIndex + 1) + (passed ? " · KEEP EXPLORING" : " · WORD FOUND!");
  $("#reveal-rarity").textContent = passed ? (record.status === "timeout" ? "TIME TO SURFACE" : "DIVE PAUSED") : tier.label.toUpperCase() + " FIND";
  $("#reveal-title").textContent = answer ? answer.word : "Keep exploring!";
  $("#reveal-translation").textContent = answer ? answer.ja : "つぎのおだいへ";
  $("#reveal-score-value").textContent = "+0";
  $("#reveal-depth-gain").textContent = "+" + record.metres + " m deeper";
  $("#next-button-label").textContent = currentIndex === currentQuestions.length - 1 ? "SEE YOUR DIVE MAP" : "NEXT PROMPT";
  rarityForm.hidden = !adminPlay || !answer;
  if (!rarityForm.hidden) {
    raritySelect.value = tier.key;
    rarityStatus.textContent = "";
  }
  revealBackdrop.hidden = false;
  $("#next-button").focus({ preventScroll: true });
}

function renderSuggestedWords(record) {
  const submitted = record.answer ? normalize(record.answer.word) : "";
  const available = record.question.answers.filter((answer) => normalize(answer.word) !== submitted);
  const alternatives = [
    available.find((answer) => answer.tier === "common"),
    available.find((answer) => answer.tier === "rare") || available.find((answer) => answer.tier === "uncommon"),
    available.find((answer) => answer.tier === "legendary") || available.find((answer) => answer.tier === "superRare")
  ].filter(Boolean);
  if (!alternatives.length) return "";
  return '<details class="recap-suggestions"><summary>Other answers <span lang="ja">ほかのことば</span></summary><div class="more-words-list">' +
    alternatives.map((answer) => {
      const tier = tierFor(answer.tier);
      return '<div class="more-word-row" style="--tier-color:' + tier.color + '"><span class="more-word-tier">' + escapeHtml(tier.label) + '</span><span class="more-word-name">' + escapeHtml(answer.word) + '</span><span class="more-word-ja" lang="ja">' + escapeHtml(answer.ja || "") + '</span></div>';
    }).join("") + '</div></details>';
}

function goNext() {
  cancelAnimationFrame(scoreFrame);
  revealBackdrop.hidden = true;
  currentIndex += 1;
  if (currentIndex >= currentQuestions.length) {
    endDive();
    return;
  }
  playChime("continue");
  renderQuestion();
}

function beginDescent() {
  if (playScreen.dataset.phase !== "surface") return;
  $("#surface-controls").hidden = true;
  playScreen.dataset.phase = "launch";
  $("#cinematic-status").textContent = "Beginning descent · もぐります";
  playChime("launch");
  const finish = () => {
    delete playScreen.dataset.phase;
    playScreen.setAttribute("aria-labelledby", "question-title");
    $("#cinematic-status").textContent = "";
    renderQuestion();
  };
  if (reducedMotion.matches) finish();
  else cinematicTimer = window.setTimeout(finish, LAUNCH_MS);
}

function endDive() {
  if (playScreen.dataset.phase === "ascent") return;
  cancelAnimationFrame(scoreFrame);
  clearInterval(timerId);
  clearTimeout(readingTimer);
  clearTimeout(cinematicTimer);
  revealBackdrop.hidden = true;
  landingLine.hidden = true;
  answerInput.disabled = true;
  submitButton.disabled = true;
  playScreen.classList.remove("diving", "landed");
  playScreen.dataset.phase = "ascent";
  $("#cinematic-status").textContent = "Returning to the surface · 海面へ戻ります";
  playChime("surface");
  const finish = () => {
    renderResults();
    setScreen(resultsScreen);
    delete playScreen.dataset.phase;
    $("#cinematic-status").textContent = "";
    $("#results-title").focus({ preventScroll: true });
  };
  if (reducedMotion.matches) finish();
  else cinematicTimer = window.setTimeout(finish, SURFACE_MS);
}

function goHome() {
  clearTimeout(cinematicTimer);
  setScreen(homeScreen);
  delete playScreen.dataset.phase;
  $("#surface-controls").hidden = true;
  $("#cinematic-status").textContent = "";
  $("#home-title").focus({ preventScroll: true });
}

function renderResults() {
  const depth = currentDepth();
  const zone = zoneForDepth(depth);
  $("#final-score").textContent = score.toLocaleString("en-US");
  $("#result-depth").textContent = depth.toLocaleString("en-US") + "m";
  $("#result-zone").textContent = depth === 0 ? "SURFACE" : zone.name;
  $("#results-mode").textContent = currentMode === "standard" ? "STANDARD DIVE · 各お題30秒" : "FREE DIVE · 時間制限なし";
  const completed = records.filter(Boolean);
  $("#dive-result-status").textContent = completed.length === currentQuestions.length
    ? "DIVE COMPLETE · おつかれさま！"
    : "DIVE ENDED · " + completed.length + " OF " + currentQuestions.length + " PROMPTS";
  $("#round-recap-list").innerHTML = completed.length ? completed.map((record, index) => {
    const tier = record.tier ? tierFor(record.tier) : null;
    const wordText = record.answer ? record.answer.word : (record.status === "timeout" ? "Time's up" : "Passed");
    const translation = record.answer ? '<small lang="ja">' + escapeHtml(record.answer.ja) + '</small>' : '<small lang="ja">パス</small>';
    const tierName = tier ? tier.label : "SURFACE";
    return '<article class="recap-entry"><p class="recap-prompt">' + escapeHtml(record.question.promptEn) + '</p><div class="recap-row" style="--tier-color:' + (tier ? tier.color : "#9fc1cc") + '"><span class="recap-index">' + String(index + 1).padStart(2, "0") + '</span><span class="recap-word">' + escapeHtml(wordText) + translation + '</span><span class="recap-points">' + (record.points ? "+" + record.points : tierName) + '</span></div>' + renderSuggestedWords(record) + '</article>';
  }).join("") : "<p>No prompts completed yet.</p>";
  $("#dive-map-content").innerHTML = ZONES.map((zoneItem, index) => {
    const reached = depth >= zoneItem.threshold && (index === ZONES.length - 1 || depth < ZONES[index + 1].threshold);
    return '<div class="map-zone' + (reached ? " active" : "") + '" style="--zone-color:' + zoneItem.color + '"><b>' + zoneItem.name + '</b><span>' + (depth >= zoneItem.threshold ? "EXPLORED" : "KEEP DIVING") + '</span></div>';
  }).join("");
  const allMisses = records.filter(Boolean).flatMap((record) => record.misses.map((word) => ({ category: record.question.category, id: record.question.id, word })));
  const reviewNote = $("#review-note");
  if (allMisses.length) {
    reviewNote.hidden = false;
    reviewNote.innerHTML = "<b>TEACHER REVIEW · CHECK THESE WORDS</b><ul>" + allMisses.map((item) => '<li>' + escapeHtml(item.word) + ' <span>(' + escapeHtml(item.category) + ')</span>' +
      (adminPlay ? ' <a href="/admin/editor#' + escapeHtml(new URLSearchParams({ question: item.id, word: item.word }).toString()) + '">Review answer</a>' : '') +
      '</li>').join("") + "</ul>";
  } else {
    reviewNote.hidden = true;
    reviewNote.innerHTML = "";
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function renderQuestionPicker() {
  const picker = $("#question-picks");
  picker.replaceChildren(...questionSet.map((question, index) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = String(index);
    const prompt = document.createElement("span");
    prompt.append(document.createTextNode(question.promptEn));
    const translation = document.createElement("small");
    translation.lang = "ja";
    translation.textContent = question.promptJa;
    prompt.append(translation);
    label.append(checkbox, prompt);
    return label;
  }));
  updateQuestionPicker();
}

function updateQuestionPicker() {
  const boxes = [...$("#question-picks").querySelectorAll("input")];
  const selected = boxes.filter((box) => box.checked).length;
  boxes.forEach((box) => { box.disabled = !box.checked && selected >= QUESTIONS_PER_DIVE; });
  $("#question-pick-status").textContent = selected
    ? selected + " / 7 selected"
    : "Random 7 · おまかせ";
  $("#clear-question-picks").disabled = selected === 0;
}

function selectRandomQuestions(pool) {
  const shuffled = pool.slice();
  for (let i = 0; i < QUESTIONS_PER_DIVE; i++) {
    const j = i + Math.floor(Math.random() * (shuffled.length - i));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, QUESTIONS_PER_DIVE);
}

let startingDive = false;

async function startGame(mode) {
  if (startingDive) return;
  startingDive = true;
  try {
    const pickedIds = [...$("#question-picks").querySelectorAll("input:checked")]
      .map((box) => questionSet[Number(box.value)]?.id);
    if (questionSet.length && await loadQuestions()) {
      $("#question-picks").querySelectorAll("input").forEach((box) => {
        box.checked = pickedIds.includes(questionSet[Number(box.value)]?.id);
      });
      updateQuestionPicker();
    }
    await launchSelectedDive(mode);
  } finally {
    startingDive = false;
  }
}

async function launchSelectedDive(mode) {
  if (questionSet.length < QUESTIONS_PER_DIVE) {
    showToast("Loading the word list… one moment!");
    const loaded = questionsReadyPromise ? await questionsReadyPromise : false;
    if (!loaded || questionSet.length < QUESTIONS_PER_DIVE) {
      showToast(questionLoadError || "The word list could not be loaded. Please refresh the page.");
      return;
    }
  }
  const checked = [...$("#question-picks").querySelectorAll("input:checked")];
  if (checked.length && checked.length !== QUESTIONS_PER_DIVE) {
    $("#teacher-question-picker").open = true;
    showToast("Choose exactly seven questions, or clear your picks for a random dive.");
    return;
  }
  currentMode = adminPlay ? "free" : mode;
  currentQuestions = checked.length
    ? checked.map((box) => questionSet[Number(box.value)])
    : selectRandomQuestions(questionSet);
  currentIndex = 0;
  score = 0;
  records = [];
  currentMisses = [];
  clearTimeout(cinematicTimer);
  clearTimeout(readingTimer);
  clearInterval(timerId);
  cancelAnimationFrame(scoreFrame);
  revealBackdrop.hidden = true;
  playScreen.classList.remove("diving", "landed");
  playScreen.style.removeProperty("--dive-duration");
  playScreen.dataset.phase = "surface";
  playScreen.setAttribute("aria-labelledby", "surface-heading");
  updateDepthDisplay();
  $("#surface-controls").hidden = false;
  setScreen(playScreen);
  $("#begin-descent").focus({ preventScroll: true });
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2800);
}

function playChime(kind) {
  if (!soundEnabled) return;
  try {
    audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    if (!soundOutput) {
      soundOutput = audioContext.createGain();
      soundOutput.gain.value = .8;
      soundOutput.connect(audioContext.destination);
    }
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
    const cues = {
      radio: [[185, 0, .045, .012, 310, "sawtooth"], [230, .08, .06, .01, 160, "square"]],
      submit: [[540, 0, .075, .035, 335, "sine"], [790, .016, .065, .018, 490, "sine"]],
      "landing-marker": [[950, 0, .14, .027, 1260, "sine"]],
      settle: [[100, 0, .27, .067, 55, "sine"], [148, .02, .19, .026, 82, "sine"]],
      retry: [[280, .08, .14, .035, 210, "sine"]],
      bubble: [[280, 0, .11, .04, 490, "sine"]],
      launch: [[390, 0, .42, .045, 170], [150, .32, 1.25, .053, 54, "sine"],
        [315, .52, .16, .034, 165, "sine"], [340, .79, .14, .027, 175, "sine"]],
      surface: [[120, 0, .64, .041, 255, "sine"], [270, .62, .28, .038, 460], [520, 1.03, .26, .026, 670]],
      sink: [[190, .04, .47, .065, 72, "sine"], [395, .12, .23, .025, 167]],
      drift: [[270, 0, .13, .032, 435, "sine"], [440, .055, .09, .019, 590, "sine"]],
      continue: [[330, 0, .15, .043, 420, "sine"], [520, .09, .18, .045, 360]],
      common: [[523, 0, .15, .055], [196, 0, .1, .025, 130, "sine"]],
      uncommon: [[523, 0, .16, .051], [698, .11, .21, .05]],
      rare: [[262, 0, .29, .042, 220, "sine"], [523, 0, .28, .04], [659, .028, .32, .034], [784, .055, .38, .036]],
      superRare: [[196, 0, .3, .053, 145, "sine"], [523, 0, .30, .041], [659, .07, .29, .039],
        [784, .14, .32, .041], [1047, .23, .37, .04], [1568, .26, .20, .015, 1430, "sine"]],
      legendary: [[131, 0, .39, .07, 90, "sine"], [392, .025, .22, .045], [523, .10, .22, .045],
        [659, .20, .25, .046], [784, .32, .40, .046], [1047, .32, .48, .035], [523, .32, .45, .034]],
      pass: [[392, 0, .13, .025], [330, .10, .16, .022]]
    };
    (cues[kind] || cues.common).forEach(([frequency, offset, duration, volume, endFrequency, waveform = "triangle"]) => {
      const start = audioContext.currentTime + offset;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = waveform;
      oscillator.frequency.setValueAtTime(frequency, start);
      if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
      gain.gain.setValueAtTime(.001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + .018);
      gain.gain.exponentialRampToValueAtTime(.001, start + duration);
      oscillator.connect(gain);
      gain.connect(soundOutput);
      oscillator.start(start);
      oscillator.stop(start + duration);
    });
  } catch (_) {
    // Sound is optional; the game remains playable without it.
  }
}

async function loadQuestions() {
  try {
    const response = await fetch("./data/questions.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not find data/questions.json. Upload that file with the website.");
    const publishedQuestions = await response.json();
    if (!Array.isArray(publishedQuestions)) throw new Error("data/questions.json must contain a list of questions.");
    if (publishedQuestions.length < QUESTIONS_PER_DIVE) throw new Error("The question bank needs at least seven prompts.");
    questionSet = publishedQuestions;
    try {
      const savedDraft = response.headers.has("X-Kerama-Live") ? null : localStorage.getItem(DRAFT_KEY);
      if (savedDraft) {
        const parsedDraft = JSON.parse(savedDraft);
        if (Array.isArray(parsedDraft) && parsedDraft.every((question) => question && Array.isArray(question.answers))) {
          const draftsById = new Map(parsedDraft.map((question) => [question.id, question]));
          questionSet = publishedQuestions.map((question) => draftsById.get(question.id) || question);
        }
      }
    } catch (_) {
      // Ignore unavailable or damaged local drafts and use the published question file.
    }
    renderQuestionPicker();
    return true;
  } catch (error) {
    console.error(error);
    questionLoadError = error.message || "Could not load the question list.";
    showToast(questionLoadError);
    questionSet = [];
    return false;
  }
}

if (adminPlay) $('[data-mode="standard"]').hidden = true;
document.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => startGame(button.dataset.mode)));
$("#question-picks").addEventListener("change", updateQuestionPicker);
$("#clear-question-picks").addEventListener("click", () => {
  $("#question-picks").querySelectorAll("input:checked").forEach((box) => { box.checked = false; });
  updateQuestionPicker();
});
answerForm.addEventListener("submit", submitAnswer);
answerInput.addEventListener("input", () => {
  if (pendingAnswer) clearAnswerSuggestion();
});
answerInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.repeat) event.preventDefault();
});
$("#next-button").addEventListener("click", goNext);
$("#stop-button").addEventListener("click", endDive);
$("#end-dive").addEventListener("click", endDive);
$("#begin-descent").addEventListener("click", beginDescent);
$("#launch-home").addEventListener("click", goHome);
$("#results-home").addEventListener("click", goHome);
$("#game-home-link").addEventListener("click", (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  goHome();
});
$("#play-again").addEventListener("click", () => startGame(currentMode));
function applySoundPreference(enabled) {
  soundEnabled = enabled;
  document.querySelectorAll("#sound-toggle, #game-sound-toggle").forEach((button) => {
    button.setAttribute("aria-pressed", String(soundEnabled));
    const label = button.querySelector(".sound-label");
    if (label) label.textContent = soundEnabled ? "SOUND ON" : "SOUND OFF";
  });
  if (soundOutput) soundOutput.gain.setValueAtTime(soundEnabled ? .8 : 0, audioContext.currentTime);
}

function toggleSound() {
  applySoundPreference(!soundEnabled);
  try {
    localStorage.setItem(SOUND_KEY, soundEnabled ? "on" : "off");
  } catch {
    // Sound can still be toggled when browser storage is unavailable.
  }
  if (soundEnabled) playChime("bubble");
}

try {
  applySoundPreference(localStorage.getItem(SOUND_KEY) !== "off");
} catch {
  applySoundPreference(true);
}
window.addEventListener("storage", (event) => {
  if (event.key === SOUND_KEY) applySoundPreference(event.newValue !== "off");
});
$("#sound-toggle").addEventListener("click", toggleSound);
$("#game-sound-toggle").addEventListener("click", toggleSound);

questionsReadyPromise = loadQuestions();
