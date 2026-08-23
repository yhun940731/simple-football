import {
  CONFIG,
  clamp,
  difficulty,
  formatClock,
  formatScore,
  scoreCatch,
  sweptCircleHit,
} from "./engine.js";

const elementIds = [
  "game",
  "gameCanvas",
  "gameStatus",
  "score",
  "streak",
  "best",
  "clock",
  "startPanel",
  "pausePanel",
  "endPanel",
  "finalScore",
  "finalStats",
  "finalTitle",
  "startButton",
  "resumeButton",
  "restartButton",
  "soundButton",
  "helpButton",
  "helpDialog",
  "closeHelp",
];

const elements = Object.fromEntries(
  elementIds.map((id) => {
    const element = document.querySelector(`#${id}`);
    if (!element) {
      throw new Error(`Required game element is missing: #${id}`);
    }
    return [id, element];
  }),
);

const canvas = elements.gameCanvas;
const context = canvas.getContext("2d");
if (!context) {
  throw new Error("A 2D canvas context is required to run the game.");
}

const keys = new Set();
let audioEnabled = true;
let audioContext;
let previousTime = performance.now();

function loadBestScore() {
  try {
    return Number(localStorage.getItem("deskDownBest")) || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(value) {
  try {
    localStorage.setItem("deskDownBest", String(value));
  } catch {
    // The game remains playable when browser storage is unavailable.
  }
}

const state = {
  mode: "menu",
  score: 0,
  streak: 0,
  best: loadBestScore(),
  remaining: CONFIG.duration,
  catches: 0,
  throws: 0,
  message: "",
  messageLife: 0,
  shakeLife: 0,
  receiver: { x: 1035, y: 340, r: 25, speed: 310 },
  quarterback: { x: 130, y: 340, r: 22 },
  defenders: [],
  ball: null,
  particles: [],
};

function announce(message) {
  elements.gameStatus.textContent = "";
  requestAnimationFrame(() => {
    elements.gameStatus.textContent = message;
  });
}

function hidePanels() {
  for (const panel of [elements.startPanel, elements.pausePanel, elements.endPanel]) {
    panel.classList.add("hidden");
  }
}

function showPanel(panel) {
  hidePanels();
  panel.classList.remove("hidden");
}

function updateInterface() {
  elements.score.textContent = formatScore(state.score);
  elements.streak.textContent = `×${state.streak}`;
  elements.best.textContent = formatScore(Math.max(state.best, state.score));
  elements.clock.textContent = formatClock(state.remaining);
}

function beep(frequency, duration, type = "sine") {
  if (!audioEnabled) {
    return;
  }

  try {
    audioContext ??= new AudioContext();
    void audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audioContext.currentTime + duration,
    );
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch {
    // Audio feedback is optional and never blocks gameplay.
  }
}

function resetGame() {
  Object.assign(state, {
    mode: "playing",
    score: 0,
    streak: 0,
    remaining: CONFIG.duration,
    catches: 0,
    throws: 0,
    message: "",
    messageLife: 0,
    shakeLife: 0,
    ball: null,
    particles: [],
  });
  state.receiver.y = 340;
  state.defenders = [
    { x: 650, y: 210, r: 25, direction: 1, phase: 0 },
    { x: 790, y: 480, r: 25, direction: -1, phase: 1.7 },
  ];
  previousTime = performance.now();
  hidePanels();
  updateInterface();
  elements.game.focus({ preventScroll: true });
  announce("경기가 시작되었습니다. Space 키로 패스하세요.");
  beep(280, 0.05);
}

function throwBall() {
  if (state.mode !== "playing" || state.ball) {
    return;
  }

  const spread = (Math.random() - 0.5) * 95;
  const targetY = clamp(
    state.receiver.y + spread,
    CONFIG.fieldTop + 35,
    CONFIG.fieldBottom - 35,
  );
  const deltaX = state.receiver.x - state.quarterback.x;
  const deltaY = targetY - state.quarterback.y;
  const distance = Math.hypot(deltaX, deltaY);
  const speed = difficulty(CONFIG.duration - state.remaining).ballSpeed;
  const startX = state.quarterback.x + 25;
  const startY = state.quarterback.y - 18;

  state.ball = {
    x: startX,
    y: startY,
    r: 10,
    velocityX: (deltaX / distance) * speed,
    velocityY: (deltaY / distance) * speed,
    spin: 0,
    targetY,
    trail: [],
  };
  state.throws += 1;
  announce("패스가 출발했습니다. 리시버를 목표 링으로 이동하세요.");
  beep(150, 0.07, "triangle");
}

function burst(x, y, count, perfect) {
  const colors = perfect
    ? ["#f3eee0", "#d5ff49", "#ff6d54"]
    : ["#f3eee0", "#d5ff49"];

  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 55 + Math.random() * 150;
    state.particles.push({
      x,
      y,
      velocityX: Math.cos(angle) * speed,
      velocityY: Math.sin(angle) * speed - 50,
      rotation: Math.random() * Math.PI,
      rotationSpeed: (Math.random() - 0.5) * 10,
      life: 0.45 + Math.random() * 0.35,
      size: 3 + Math.random() * 5,
      color: colors[index % colors.length],
    });
  }
}

function catchBall() {
  const perfect = Math.abs(state.ball.y - state.receiver.y) < 11;
  state.streak += 1;
  state.catches += 1;
  const points = scoreCatch(state.streak - 1, perfect);
  state.score += points;
  state.message = perfect ? `PERFECT CATCH +${points}` : `COMPLETE +${points}`;
  state.messageLife = 0.75;
  burst(state.receiver.x, state.receiver.y, perfect ? 24 : 14, perfect);
  state.ball = null;
  updateInterface();
  announce(
    perfect
      ? `퍼펙트 캐치, ${points}점입니다.`
      : `패스 성공, ${points}점입니다.`,
  );
  beep(perfect ? 720 : 520, 0.09);
}

function miss(reason = "INCOMPLETE") {
  state.streak = 0;
  state.ball = null;
  state.message = reason;
  state.messageLife = 0.65;
  state.shakeLife = 0.25;
  updateInterface();
  announce(reason === "INTERCEPTED" ? "인터셉트되었습니다." : "패스에 실패했습니다.");
  beep(100, 0.12, "sawtooth");
}

function endGame() {
  state.mode = "ended";
  state.ball = null;
  if (state.score > state.best) {
    state.best = state.score;
    saveBestScore(state.best);
  }

  elements.finalScore.textContent = formatScore(state.score);
  elements.finalTitle.textContent =
    state.score >= 1500
      ? "MVP급 경기였어요!"
      : state.score >= 700
        ? "좋은 경기였어요!"
        : "다음 드라이브를 노려보세요!";
  elements.finalStats.textContent = `${state.throws}번 던져 ${state.catches}번의 패스를 완성했습니다.`;
  showPanel(elements.endPanel);
  updateInterface();
  elements.restartButton.focus({ preventScroll: true });
  announce(`경기가 종료되었습니다. 최종 점수는 ${state.score}점입니다.`);
  beep(220, 0.2);
}

function pauseGame() {
  if (state.mode !== "playing") {
    return;
  }

  state.mode = "paused";
  keys.clear();
  showPanel(elements.pausePanel);
  elements.resumeButton.focus({ preventScroll: true });
  announce("게임이 일시정지되었습니다.");
  void audioContext?.suspend();
}

function resumeGame() {
  if (state.mode !== "paused") {
    return;
  }

  state.mode = "playing";
  previousTime = performance.now();
  hidePanels();
  elements.game.focus({ preventScroll: true });
  announce("게임을 다시 시작합니다.");
  void audioContext?.resume();
  beep(320, 0.05);
}

function togglePause() {
  if (state.mode === "playing") {
    pauseGame();
  } else if (state.mode === "paused") {
    resumeGame();
  }
}

function updateParticles(deltaSeconds) {
  for (const particle of state.particles) {
    particle.x += particle.velocityX * deltaSeconds;
    particle.y += particle.velocityY * deltaSeconds;
    particle.velocityY += 210 * deltaSeconds;
    particle.rotation += particle.rotationSpeed * deltaSeconds;
    particle.life -= deltaSeconds;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

function update(deltaSeconds, now) {
  if (state.mode !== "playing") {
    return;
  }

  state.remaining -= deltaSeconds;
  if (state.remaining <= 0) {
    state.remaining = 0;
    endGame();
    return;
  }

  const movement =
    Number(keys.has("ArrowDown") || keys.has("KeyS")) -
    Number(keys.has("ArrowUp") || keys.has("KeyW"));
  state.receiver.y = clamp(
    state.receiver.y + movement * state.receiver.speed * deltaSeconds,
    CONFIG.fieldTop + 35,
    CONFIG.fieldBottom - 35,
  );

  const currentDifficulty = difficulty(CONFIG.duration - state.remaining);
  for (const [index, defender] of state.defenders.entries()) {
    defender.y +=
      defender.direction *
      currentDifficulty.defenderSpeed *
      deltaSeconds *
      (index ? 0.84 : 1);
    defender.x = 650 + index * 140 + Math.sin(now / 900 + defender.phase) * 45;

    if (
      defender.y < CONFIG.fieldTop + 40 ||
      defender.y > CONFIG.fieldBottom - 40
    ) {
      defender.direction *= -1;
      defender.y = clamp(
        defender.y,
        CONFIG.fieldTop + 40,
        CONFIG.fieldBottom - 40,
      );
    }
  }

  if (state.ball) {
    const previous = { x: state.ball.x, y: state.ball.y, r: state.ball.r };
    state.ball.x += state.ball.velocityX * deltaSeconds;
    state.ball.y += state.ball.velocityY * deltaSeconds;
    state.ball.spin += deltaSeconds * 14;
    state.ball.trail.push({ x: state.ball.x, y: state.ball.y });
    if (state.ball.trail.length > 9) {
      state.ball.trail.shift();
    }

    if (
      state.defenders.some((defender) =>
        sweptCircleHit(previous, state.ball, defender, -6),
      )
    ) {
      miss("INTERCEPTED");
    } else if (sweptCircleHit(previous, state.ball, state.receiver, 6)) {
      catchBall();
    } else if (
      state.ball.x > CONFIG.width + 20 ||
      state.ball.y < 20 ||
      state.ball.y > CONFIG.height - 20
    ) {
      miss();
    }
  }

  updateParticles(deltaSeconds);
  state.messageLife = Math.max(0, state.messageLife - deltaSeconds);
  state.shakeLife = Math.max(0, state.shakeLife - deltaSeconds);
  updateInterface();
}

function line(x1, y1, x2, y2, width = 5) {
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.lineWidth = width;
  context.stroke();
}

function drawPlayer(player, color, facing = 1, running = false) {
  context.save();
  context.translate(player.x, player.y);
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineCap = "round";
  context.beginPath();
  context.arc(0, -30, 12, 0, Math.PI * 2);
  context.fill();
  line(0, -16, 0, 20, 7);
  line(0, -5, 20 * facing, running ? 8 : 3, 6);
  line(0, -5, -15 * facing, 10, 6);
  line(0, 19, 15 * facing, 43, 7);
  line(0, 19, -13 * facing, 43, 7);
  context.restore();
}

function drawField() {
  const gradient = context.createLinearGradient(0, 0, 0, CONFIG.height);
  gradient.addColorStop(0, "#1c3b32");
  gradient.addColorStop(1, "#10261f");
  context.fillStyle = gradient;
  context.fillRect(0, 0, CONFIG.width, CONFIG.height);

  context.strokeStyle = "rgb(227 239 214 / 14%)";
  context.lineWidth = 2;
  for (let x = 75; x < CONFIG.width; x += 75) {
    line(x, CONFIG.fieldTop, x, CONFIG.fieldBottom, 1);
  }

  context.strokeStyle = "rgb(238 246 226 / 55%)";
  line(0, CONFIG.fieldTop, CONFIG.width, CONFIG.fieldTop, 3);
  line(0, CONFIG.fieldBottom, CONFIG.width, CONFIG.fieldBottom, 3);
  for (let x = 120; x < CONFIG.width; x += 120) {
    line(x, CONFIG.fieldTop, x, CONFIG.fieldTop + 17, 2);
    line(x, CONFIG.fieldBottom - 17, x, CONFIG.fieldBottom, 2);
  }

  context.font = "700 15px ui-monospace, monospace";
  context.fillStyle = "rgb(238 246 226 / 26%)";
  context.textAlign = "center";
  [20, 30, 40, 50, 40, 30, 20].forEach((number, index) => {
    context.fillText(String(number), 180 + index * 140, 105);
  });
}

function drawCatchZones(now) {
  context.strokeStyle = "rgb(213 255 73 / 38%)";
  context.lineWidth = 2;
  context.setLineDash([6, 8]);
  context.beginPath();
  context.arc(state.receiver.x, state.receiver.y, 42, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);

  if (!state.ball) {
    return;
  }

  const pulse = 18 + Math.sin(now / 90) * 3;
  context.strokeStyle = "#d5ff49";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(state.receiver.x, state.ball.targetY, pulse, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = "rgb(213 255 73 / 12%)";
  context.fill();
}

function drawBall() {
  if (!state.ball) {
    return;
  }

  state.ball.trail.forEach((point, index) => {
    context.globalAlpha = ((index + 1) / state.ball.trail.length) * 0.22;
    context.fillStyle = "#fff4db";
    context.beginPath();
    context.arc(point.x, point.y, 3 + index / 3, 0, Math.PI * 2);
    context.fill();
  });
  context.globalAlpha = 1;

  context.save();
  context.translate(state.ball.x, state.ball.y);
  context.rotate(state.ball.spin);
  context.fillStyle = "#bc6f3d";
  context.beginPath();
  context.ellipse(0, 0, 15, 8, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#fff4db";
  line(-3, -5, -3, 5, 2);
  context.restore();

  context.fillStyle = "rgb(213 255 73 / 13%)";
  context.beginPath();
  context.arc(state.ball.x, state.ball.y, 28, 0, Math.PI * 2);
  context.fill();
}

function drawEffects() {
  for (const particle of state.particles) {
    context.save();
    context.globalAlpha = Math.max(0, particle.life / 0.7);
    context.translate(particle.x, particle.y);
    context.rotate(particle.rotation);
    context.fillStyle = particle.color;
    context.fillRect(0, 0, particle.size, particle.size * 0.7);
    context.restore();
  }

  if (state.messageLife > 0) {
    context.globalAlpha = Math.min(1, state.messageLife * 2);
    context.fillStyle = state.message.includes("INTER") ? "#ff6d54" : "#d5ff49";
    context.font = "900 36px Inter, sans-serif";
    context.textAlign = "center";
    context.fillText(state.message, CONFIG.width / 2, 160);
    context.globalAlpha = 1;
  }
}

function draw(now) {
  const shakeX = state.shakeLife ? (Math.random() - 0.5) * 8 : 0;
  context.save();
  context.translate(shakeX, 0);
  drawField();
  drawCatchZones(now);

  const receiverMoving =
    keys.has("ArrowUp") ||
    keys.has("ArrowDown") ||
    keys.has("KeyW") ||
    keys.has("KeyS");
  drawPlayer(state.quarterback, "#f3eee0");
  drawPlayer(state.receiver, "#d5ff49", -1, receiverMoving);
  for (const defender of state.defenders) {
    drawPlayer(defender, "#ff6d54", 1, true);
  }

  drawBall();
  drawEffects();
  context.restore();
}

function fitCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(3, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(bounds.width * pixelRatio));
  const height = Math.max(1, Math.round(bounds.height * pixelRatio));

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  context.setTransform(
    canvas.width / CONFIG.width,
    0,
    0,
    canvas.height / CONFIG.height,
    0,
    0,
  );
  draw(performance.now());
}

function loop(now) {
  const deltaSeconds = Math.min(0.033, (now - previousTime) / 1000);
  previousTime = now;
  update(deltaSeconds, now);
  draw(now);
  requestAnimationFrame(loop);
}

function toggleSound() {
  audioEnabled = !audioEnabled;
  elements.soundButton.textContent = audioEnabled ? "♪" : "×";
  elements.soundButton.setAttribute(
    "aria-label",
    audioEnabled ? "사운드 끄기" : "사운드 켜기",
  );
  if (!audioEnabled) {
    void audioContext?.suspend();
  } else {
    void audioContext?.resume();
    beep(440, 0.05);
  }
}

function onKeyDown(event) {
  if (elements.helpDialog.open) {
    return;
  }

  const handledCodes = [
    "ArrowUp",
    "ArrowDown",
    "KeyW",
    "KeyS",
    "Space",
    "Escape",
    "KeyM",
  ];
  if (!handledCodes.includes(event.code)) {
    return;
  }

  if (
    event.target instanceof HTMLButtonElement &&
    ["Space", "Enter"].includes(event.code)
  ) {
    return;
  }

  event.preventDefault();
  if (event.repeat && ["Space", "Escape", "KeyM"].includes(event.code)) {
    return;
  }

  if (event.code === "Escape") {
    togglePause();
  } else if (event.code === "KeyM") {
    toggleSound();
  } else if (event.code === "Space") {
    if (state.mode === "menu" || state.mode === "ended") {
      resetGame();
    } else if (state.mode === "paused") {
      resumeGame();
    } else {
      throwBall();
    }
  } else if (state.mode === "playing") {
    keys.add(event.code);
  }
}

function onKeyUp(event) {
  keys.delete(event.code);
}

elements.startButton.addEventListener("click", resetGame);
elements.resumeButton.addEventListener("click", resumeGame);
elements.restartButton.addEventListener("click", resetGame);
elements.soundButton.addEventListener("click", toggleSound);
elements.helpButton.addEventListener("click", () => {
  pauseGame();
  elements.helpDialog.showModal();
});
elements.closeHelp.addEventListener("click", () => elements.helpDialog.close());
canvas.addEventListener("pointerdown", () => elements.game.focus());
window.addEventListener("keydown", onKeyDown);
window.addEventListener("keyup", onKeyUp);
window.addEventListener("blur", pauseGame);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pauseGame();
  }
});

const resizeObserver = new ResizeObserver(fitCanvas);
resizeObserver.observe(canvas);
fitCanvas();
updateInterface();
requestAnimationFrame(loop);
