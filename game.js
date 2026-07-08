/**
 * Swedish Bikini Team Match-3
 * Unlimited free play · always-on free boosters · free continue when stuck
 */

(function () {
  "use strict";

  const GRID_SIZE = 8;
  const PIECE_TYPES = 6;
  const MIN_MATCH = 3;
  const CONTINUE_BONUS = 1000;

  const PIECE_NAMES = [
    "Blue bikini",
    "Sunglasses",
    "Beach ball",
    "Flip-flops",
    "Palm tree",
    "Boombox",
  ];

  const PIECE_ICONS = [
    "assets/icons/bikini.png",
    "assets/icons/sunglasses.png",
    "assets/icons/beach-ball.png",
    "assets/icons/flip-flops.png",
    "assets/icons/palm-tree.png",
    "assets/icons/boombox.png",
  ];

  const ANIM = {
    swap: 280,
    match: 420,
    gravity: 340,
    spawn: 380,
    shake: 380,
    betweenWaves: 90,
    booster: 360,
  };

  let board = [];
  let score = 0;
  let selected = null;
  let isAnimating = false;
  let cascadeToken = 0;
  let reducedMotion = false;
  /** @type {null | 'zap' | 'color' | 'wave'} */
  let armedBooster = null;
  let stuckOpen = false;

  const boardEl = document.getElementById("board");
  const scoreEl = document.getElementById("score");
  const comboEl = document.getElementById("combo");
  const comboMeter = document.getElementById("combo-meter");
  const statusEl = document.getElementById("status");
  const restartBtn = document.getElementById("restart");
  const boosterStatusEl = document.getElementById("booster-status");
  const stuckOverlay = document.getElementById("stuck-overlay");
  const stuckContinueBtn = document.getElementById("stuck-continue");
  const stuckNewBtn = document.getElementById("stuck-new");
  const howOverlay = document.getElementById("how-overlay");
  const howCloseBtn = document.getElementById("how-close");
  const howGotItBtn = document.getElementById("how-got-it");
  const howOpenBtn = document.getElementById("btn-how");
  const muteBtn = document.getElementById("btn-mute");
  const muteIcon = document.getElementById("mute-icon");
  const boosterButtons = document.querySelectorAll(".booster-btn");

  try {
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    reducedMotion = false;
  }

  function animMs(ms) {
    return reducedMotion ? Math.min(ms, 40) : ms;
  }

  /** Safe SFX helper — audio.js may be missing */
  function sfx(name) {
    var a = typeof window !== "undefined" ? window.SBTAudio : null;
    if (!a || typeof a[name] !== "function") return;
    try {
      a[name]();
    } catch (e) {
      /* ignore audio errors */
    }
  }

  function sfxMatch(level) {
    var a = typeof window !== "undefined" ? window.SBTAudio : null;
    if (!a || typeof a.match !== "function") return;
    try {
      a.match(level);
    } catch (e) {
      /* ignore */
    }
  }

  function syncMuteButton() {
    var a = window.SBTAudio;
    if (!muteBtn || !a) return;
    var isMuted = a.isMuted();
    muteBtn.setAttribute("aria-pressed", isMuted ? "true" : "false");
    muteBtn.setAttribute("aria-label", isMuted ? "Unmute sound" : "Mute sound");
    muteBtn.title = isMuted ? "Unmute" : "Mute";
    if (muteIcon) muteIcon.textContent = isMuted ? "🔇" : "🔊";
  }

  function randomPiece() {
    return Math.floor(Math.random() * PIECE_TYPES);
  }

  function delay(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function createEmptyBoard() {
    const b = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      b[r] = [];
      for (let c = 0; c < GRID_SIZE; c++) {
        b[r][c] = null;
      }
    }
    return b;
  }

  function posKey(r, c) {
    return r + "," + c;
  }

  function areAdjacent(a, b) {
    const dr = Math.abs(a.r - b.r);
    const dc = Math.abs(a.c - b.c);
    return (dr === 1 && dc === 0) || (dr === 0 && dc === 1);
  }

  function swapCells(a, b) {
    const tmp = board[a.r][a.c];
    board[a.r][a.c] = board[b.r][b.c];
    board[b.r][b.c] = tmp;
  }

  function getCellEl(r, c) {
    return boardEl.querySelector('[data-row="' + r + '"][data-col="' + c + '"]');
  }

  function cloneBoard(grid) {
    return grid.map(function (row) {
      return row.slice();
    });
  }

  // ── Match detection ────────────────────────────────────────────────
  function findMatches(grid) {
    const positions = new Set();
    const runs = [];

    for (let r = 0; r < GRID_SIZE; r++) {
      let c = 0;
      while (c < GRID_SIZE) {
        const type = grid[r][c];
        if (type === null || type === undefined) {
          c++;
          continue;
        }
        let end = c + 1;
        while (end < GRID_SIZE && grid[r][end] === type) end++;
        const length = end - c;
        if (length >= MIN_MATCH) {
          const cells = [];
          for (let i = c; i < end; i++) {
            positions.add(posKey(r, i));
            cells.push({ r: r, c: i });
          }
          runs.push({ length: length, cells: cells });
        }
        c = end;
      }
    }

    for (let c = 0; c < GRID_SIZE; c++) {
      let r = 0;
      while (r < GRID_SIZE) {
        const type = grid[r][c];
        if (type === null || type === undefined) {
          r++;
          continue;
        }
        let end = r + 1;
        while (end < GRID_SIZE && grid[end][c] === type) end++;
        const length = end - r;
        if (length >= MIN_MATCH) {
          const cells = [];
          for (let i = r; i < end; i++) {
            positions.add(posKey(i, c));
            cells.push({ r: i, c: c });
          }
          runs.push({ length: length, cells: cells });
        }
        r = end;
      }
    }

    return { positions: positions, runs: runs };
  }

  function hasAnyMatch(grid) {
    return findMatches(grid).positions.size > 0;
  }

  /** True if any orthogonal swap would create a match (non-destructive). */
  function hasValidMoves(grid) {
    const source = grid || board;
    const g = cloneBoard(source);
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (c + 1 < GRID_SIZE) {
          const tmp = g[r][c];
          g[r][c] = g[r][c + 1];
          g[r][c + 1] = tmp;
          if (hasAnyMatch(g)) return true;
          g[r][c + 1] = g[r][c];
          g[r][c] = tmp;
        }
        if (r + 1 < GRID_SIZE) {
          const tmp = g[r][c];
          g[r][c] = g[r + 1][c];
          g[r + 1][c] = tmp;
          if (hasAnyMatch(g)) return true;
          g[r + 1][c] = g[r][c];
          g[r][c] = tmp;
        }
      }
    }
    return false;
  }

  // ── Board fill ─────────────────────────────────────────────────────
  function fillBoardWithoutMatches() {
    board = createEmptyBoard();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        let piece;
        let attempts = 0;
        do {
          piece = randomPiece();
          board[r][c] = piece;
          attempts++;
        } while (attempts < 30 && createsMatchAt(r, c));
        board[r][c] = piece;
      }
    }

    let guard = 0;
    while (hasAnyMatch(board) && guard < 100) {
      const { positions } = findMatches(board);
      positions.forEach(function (key) {
        const parts = key.split(",");
        board[+parts[0]][+parts[1]] = randomPiece();
      });
      guard++;
    }

    // Prefer a board that actually has moves
    guard = 0;
    while (!hasValidMoves(board) && guard < 40) {
      reshuffleInPlace();
      guard++;
    }
  }

  function createsMatchAt(r, c) {
    const type = board[r][c];
    if (type === null) return false;

    let left = 0;
    for (let i = c - 1; i >= 0 && board[r][i] === type; i--) left++;
    if (left >= MIN_MATCH - 1) return true;

    let up = 0;
    for (let i = r - 1; i >= 0 && board[i][c] === type; i--) up++;
    if (up >= MIN_MATCH - 1) return true;

    return false;
  }

  /** Fisher–Yates over pieces; avoid starting matches when possible. */
  function reshuffleInPlace() {
    const pieces = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (board[r][c] !== null) pieces.push(board[r][c]);
      }
    }
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = pieces[i];
      pieces[i] = pieces[j];
      pieces[j] = t;
    }
    let idx = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        board[r][c] = pieces[idx++];
      }
    }
    let guard = 0;
    while (hasAnyMatch(board) && guard < 80) {
      findMatches(board).positions.forEach(function (key) {
        const parts = key.split(",");
        board[+parts[0]][+parts[1]] = randomPiece();
      });
      guard++;
    }
  }

  // ── Scoring & feedback ─────────────────────────────────────────────
  function computeScore(matchResult, chainLevel) {
    const cellCount = matchResult.positions.size;
    let lengthBonus = 0;
    matchResult.runs.forEach(function (run) {
      lengthBonus += (run.length - 2) * 5;
    });
    return (cellCount * 10 + lengthBonus) * chainLevel;
  }

  function formatScore(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function updateScoreDisplay(delta) {
    scoreEl.textContent = formatScore(score);
    if (delta > 0) {
      scoreEl.classList.remove("pulse");
      void scoreEl.offsetWidth;
      scoreEl.classList.add("pulse");
    }
  }

  function setCombo(level) {
    if (!comboEl || !comboMeter) return;
    comboEl.textContent = "×" + level;
    comboMeter.setAttribute("data-active", level > 1 ? "true" : "false");
    if (level > 1) {
      comboEl.classList.remove("is-bump");
      void comboEl.offsetWidth;
      comboEl.classList.add("is-bump");
    }
  }

  function resetCombo() {
    setCombo(1);
    if (comboMeter) comboMeter.setAttribute("data-active", "false");
  }

  function setStatus(msg) {
    statusEl.textContent = msg || "";
  }

  function setBoosterStatus(msg) {
    if (boosterStatusEl) boosterStatusEl.textContent = msg || "";
  }

  function spawnScorePopup(points, positions, chainLevel) {
    if (!boardEl || points <= 0) return;

    let sumX = 0;
    let sumY = 0;
    let count = 0;
    const boardRect = boardEl.getBoundingClientRect();

    positions.forEach(function (key) {
      const parts = key.split(",");
      const cell = getCellEl(+parts[0], +parts[1]);
      if (!cell) return;
      const rect = cell.getBoundingClientRect();
      sumX += rect.left + rect.width / 2 - boardRect.left;
      sumY += rect.top + rect.height / 2 - boardRect.top;
      count++;
    });

    if (count === 0) {
      sumX = boardRect.width / 2;
      sumY = boardRect.height / 2;
      count = 1;
    }

    const popup = document.createElement("div");
    popup.className = "score-float" + (chainLevel > 1 ? " is-combo" : "");
    popup.textContent = "+" + formatScore(points);
    popup.style.left = sumX / count + "px";
    popup.style.top = sumY / count + "px";
    boardEl.appendChild(popup);

    setTimeout(function () {
      if (popup.parentNode) popup.parentNode.removeChild(popup);
    }, reducedMotion ? 400 : 950);
  }

  // ── Gravity & refill ───────────────────────────────────────────────
  function applyGravity() {
    const moved = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      const stack = [];
      const origins = [];
      for (let r = 0; r < GRID_SIZE; r++) {
        if (board[r][c] !== null) {
          stack.push(board[r][c]);
          origins.push(r);
        }
      }
      while (stack.length < GRID_SIZE) {
        stack.unshift(null);
        origins.unshift(-1);
      }
      for (let r = 0; r < GRID_SIZE; r++) {
        board[r][c] = stack[r];
        if (stack[r] !== null && origins[r] !== -1 && origins[r] < r) {
          moved.push({ r: r, c: c, dist: r - origins[r] });
        }
      }
    }
    return moved;
  }

  function refillBoard() {
    const spawned = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      let emptyTop = 0;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (board[r][c] === null) emptyTop++;
        else break;
      }
      let fillIndex = 0;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (board[r][c] === null) {
          board[r][c] = randomPiece();
          const dist = emptyTop - fillIndex;
          spawned.push({ r: r, c: c, dist: Math.max(1, dist) });
          fillIndex++;
        }
      }
    }
    return spawned;
  }

  // ── Render ─────────────────────────────────────────────────────────
  function buildBoardDOM() {
    boardEl.innerHTML = "";
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cell";
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.setAttribute("role", "gridcell");
        btn.setAttribute(
          "aria-label",
          "Beach icon row " + (r + 1) + " column " + (c + 1)
        );

        const gem = document.createElement("span");
        gem.className = "gem";
        gem.setAttribute("aria-hidden", "true");
        btn.appendChild(gem);

        btn.addEventListener("click", onCellClick);
        boardEl.appendChild(btn);
      }
    }
  }

  function renderBoard(options) {
    options = options || {};
    const matchKeys = options.matchKeys || null;
    const spawnMap = options.spawnMap || null;
    const fallMap = options.fallMap || null;

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = getCellEl(r, c);
        if (!cell) continue;
        const gem = cell.querySelector(".gem");
        const type = board[r][c];
        const key = posKey(r, c);

        cell.classList.toggle(
          "selected",
          !!(selected && selected.r === r && selected.c === c)
        );

        if (!options.preserveTransforms) {
          gem.style.transform = "";
          gem.style.transition = "";
          gem.classList.remove("is-swapping");
        }

        if (type === null) {
          cell.classList.add("empty");
          gem.className = "gem";
          gem.innerHTML = "";
          delete gem.dataset.type;
          gem.style.removeProperty("--fall-cells");
          cell.setAttribute(
            "aria-label",
            "Empty row " + (r + 1) + " column " + (c + 1)
          );
        } else {
          cell.classList.remove("empty");
          let cls = "gem gem-" + type;
          if (matchKeys && matchKeys.has(key)) cls += " matched";
          if (spawnMap && spawnMap.has(key)) cls += " spawn";
          if (fallMap && fallMap.has(key)) cls += " falling";
          gem.className = cls;

          if (spawnMap && spawnMap.has(key)) {
            gem.style.setProperty("--fall-cells", String(spawnMap.get(key)));
          } else if (fallMap && fallMap.has(key)) {
            gem.style.setProperty("--fall-cells", String(fallMap.get(key)));
          } else {
            gem.style.removeProperty("--fall-cells");
          }

          if (gem.dataset.type !== String(type)) {
            gem.dataset.type = String(type);
            const src = PIECE_ICONS[type] || "";
            gem.innerHTML = src
              ? '<img src="' +
                src +
                '" alt="" draggable="false" class="gem-img" />'
              : "";
          }

          cell.setAttribute(
            "aria-label",
            PIECE_NAMES[type] + " row " + (r + 1) + " column " + (c + 1)
          );
        }
      }
    }
  }

  function clearSelectionUI() {
    selected = null;
    boardEl.querySelectorAll(".cell.selected").forEach(function (el) {
      el.classList.remove("selected");
    });
  }

  // ── Boosters (always free, unlimited) ──────────────────────────────
  function setArmedBooster(mode) {
    armedBooster = mode;
    document.body.classList.toggle("booster-targeting", !!mode);
    boosterButtons.forEach(function (btn) {
      const id = btn.getAttribute("data-boost");
      btn.classList.toggle("is-armed", !!mode && id === mode);
    });
    if (!mode) {
      setBoosterStatus("");
    }
  }

  function disarmBooster() {
    setArmedBooster(null);
  }

  function setBoostersEnabled(on) {
    boosterButtons.forEach(function (btn) {
      btn.disabled = !on;
    });
  }

  async function clearPositionsAndResolve(positions, label, basePoints) {
    const token = cascadeToken;
    isAnimating = true;
    clearSelectionUI();
    disarmBooster();
    setBoostersEnabled(false);

    if (positions.size === 0) {
      isAnimating = false;
      setBoostersEnabled(true);
      return;
    }

    const gained = basePoints || positions.size * 15;
    score += gained;
    updateScoreDisplay(gained);
    spawnScorePopup(gained, positions, 1);
    setStatus(label || "Booster!");
    setBoosterStatus("");
    sfxMatch(1);

    renderBoard({ matchKeys: positions });
    await delay(animMs(ANIM.booster));
    if (token !== cascadeToken) return;

    positions.forEach(function (key) {
      const parts = key.split(",");
      board[+parts[0]][+parts[1]] = null;
    });
    renderBoard();

    // Fall + refill then full cascade resolve
    const moved = applyGravity();
    const fallMap = new Map();
    moved.forEach(function (p) {
      fallMap.set(posKey(p.r, p.c), p.dist);
    });
    renderBoard({ fallMap: fallMap });
    await delay(animMs(ANIM.gravity));
    if (token !== cascadeToken) return;

    const spawned = refillBoard();
    const spawnMap = new Map();
    spawned.forEach(function (p) {
      spawnMap.set(posKey(p.r, p.c), p.dist);
    });
    renderBoard({ spawnMap: spawnMap });
    sfx("refill");
    await delay(animMs(ANIM.spawn));
    if (token !== cascadeToken) return;

    await resolveBoard(true);
  }

  async function useZap(r, c) {
    if (board[r][c] === null) return;
    sfx("zap");
    const positions = new Set([posKey(r, c)]);
    await clearPositionsAndResolve(positions, "Zap!", 50);
  }

  async function useColorWipe(r, c) {
    const type = board[r][c];
    if (type === null) return;
    sfx("color");
    const positions = new Set();
    for (let rr = 0; rr < GRID_SIZE; rr++) {
      for (let cc = 0; cc < GRID_SIZE; cc++) {
        if (board[rr][cc] === type) positions.add(posKey(rr, cc));
      }
    }
    await clearPositionsAndResolve(
      positions,
      "Type wipe · " + PIECE_NAMES[type],
      positions.size * 12
    );
  }

  async function usePartyWave(r, c) {
    sfx("wave");
    const positions = new Set();
    for (let cc = 0; cc < GRID_SIZE; cc++) {
      if (board[r][cc] !== null) positions.add(posKey(r, cc));
    }
    for (let rr = 0; rr < GRID_SIZE; rr++) {
      if (board[rr][c] !== null) positions.add(posKey(rr, c));
    }
    await clearPositionsAndResolve(positions, "Party wave!", positions.size * 14);
  }

  async function useShuffle() {
    if (isAnimating || stuckOpen) return;
    const token = ++cascadeToken;
    isAnimating = true;
    clearSelectionUI();
    disarmBooster();
    setBoostersEnabled(false);
    sfx("shuffle");
    setStatus("Shuffling…");
    setBoosterStatus("Free shuffle — remixing the beach");

    // Visual flash: mark all matched-style briefly
    const all = new Set();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        all.add(posKey(r, c));
      }
    }
    renderBoard({ matchKeys: all });
    await delay(animMs(220));
    if (token !== cascadeToken) return;

    let guard = 0;
    do {
      reshuffleInPlace();
      guard++;
    } while ((!hasValidMoves(board) || hasAnyMatch(board)) && guard < 50);

    // Ensure no matches; ensure moves
    guard = 0;
    while (hasAnyMatch(board) && guard < 40) {
      findMatches(board).positions.forEach(function (key) {
        const parts = key.split(",");
        board[+parts[0]][+parts[1]] = randomPiece();
      });
      guard++;
    }
    guard = 0;
    while (!hasValidMoves(board) && guard < 40) {
      reshuffleInPlace();
      guard++;
    }

    renderBoard({ spawnMap: allToDistMap(1) });
    await delay(animMs(ANIM.spawn));
    if (token !== cascadeToken) return;

    isAnimating = false;
    setBoostersEnabled(true);
    setStatus("Board remixed — free");
    setBoosterStatus("Shuffle is always free. Unlimited uses.");
    await delay(animMs(600));
    if (token !== cascadeToken) return;
    setStatus("");
    checkStuck();
  }

  function allToDistMap(dist) {
    const m = new Map();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        m.set(posKey(r, c), dist);
      }
    }
    return m;
  }

  function onBoosterClick(e) {
    const btn = e.currentTarget;
    const mode = btn.getAttribute("data-boost");
    if (isAnimating || stuckOpen) return;

    if (mode === "shuffle") {
      useShuffle();
      return;
    }

    if (armedBooster === mode) {
      disarmBooster();
      setBoosterStatus("Booster cancelled");
      setStatus("");
      return;
    }

    clearSelectionUI();
    renderBoard();
    setArmedBooster(mode);

    if (mode === "zap") {
      setBoosterStatus("Zap armed — tap any tile (free, unlimited)");
      setStatus("Tap a tile to zap");
    } else if (mode === "color") {
      setBoosterStatus("Type wipe armed — tap a type to clear all (free)");
      setStatus("Tap a type to clear all of it");
    } else if (mode === "wave") {
      setBoosterStatus("Party wave armed — tap center of row + column (free)");
      setStatus("Tap a tile for row + column clear");
    }
  }

  // ── Swap animation ─────────────────────────────────────────────────
  async function animateSwap(a, b) {
    const elA = getCellEl(a.r, a.c);
    const elB = getCellEl(b.r, b.c);
    if (!elA || !elB || reducedMotion) {
      swapCells(a, b);
      renderBoard();
      return;
    }

    const gemA = elA.querySelector(".gem");
    const gemB = elB.querySelector(".gem");
    const rectA = elA.getBoundingClientRect();
    const rectB = elB.getBoundingClientRect();
    const dx = rectB.left - rectA.left;
    const dy = rectB.top - rectA.top;

    gemA.classList.add("is-swapping");
    gemB.classList.add("is-swapping");
    void gemA.offsetWidth;
    gemA.style.transform = "translate(" + dx + "px, " + dy + "px)";
    gemB.style.transform = "translate(" + -dx + "px, " + -dy + "px)";

    await delay(animMs(ANIM.swap));

    gemA.style.transform = "";
    gemB.style.transform = "";
    gemA.classList.remove("is-swapping");
    gemB.classList.remove("is-swapping");

    swapCells(a, b);
    renderBoard();
  }

  async function animateInvalidSwap(a, b) {
    const elA = getCellEl(a.r, a.c);
    const elB = getCellEl(b.r, b.c);
    if (!elA || !elB || reducedMotion) {
      if (elA) {
        elA.classList.add("invalid-shake");
        setTimeout(function () {
          elA.classList.remove("invalid-shake");
        }, animMs(ANIM.shake));
      }
      if (elB) {
        elB.classList.add("invalid-shake");
        setTimeout(function () {
          elB.classList.remove("invalid-shake");
        }, animMs(ANIM.shake));
      }
      await delay(animMs(ANIM.shake));
      return;
    }

    const gemA = elA.querySelector(".gem");
    const gemB = elB.querySelector(".gem");
    const rectA = elA.getBoundingClientRect();
    const rectB = elB.getBoundingClientRect();
    const dx = (rectB.left - rectA.left) * 0.45;
    const dy = (rectB.top - rectA.top) * 0.45;

    gemA.classList.add("is-swapping");
    gemB.classList.add("is-swapping");
    void gemA.offsetWidth;
    gemA.style.transform = "translate(" + dx + "px, " + dy + "px)";
    gemB.style.transform = "translate(" + -dx + "px, " + -dy + "px)";
    await delay(animMs(Math.floor(ANIM.swap * 0.55)));

    gemA.style.transform = "";
    gemB.style.transform = "";
    await delay(animMs(Math.floor(ANIM.swap * 0.45)));
    gemA.classList.remove("is-swapping");
    gemB.classList.remove("is-swapping");

    elA.classList.add("invalid-shake");
    elB.classList.add("invalid-shake");
    await delay(animMs(ANIM.shake));
    elA.classList.remove("invalid-shake");
    elB.classList.remove("invalid-shake");
  }

  // ── Cascade resolve ────────────────────────────────────────────────
  /**
   * @param {boolean} [fromBooster] skip initial has-moves check until end
   */
  async function resolveBoard(fromBooster) {
    const token = cascadeToken;
    isAnimating = true;
    setBoostersEnabled(false);
    clearSelectionUI();
    let chainLevel = 0;

    while (true) {
      if (token !== cascadeToken) return;

      const matchResult = findMatches(board);
      if (matchResult.positions.size === 0) break;

      chainLevel += 1;
      const gained = computeScore(matchResult, chainLevel);
      score += gained;
      updateScoreDisplay(gained);
      setCombo(chainLevel);
      spawnScorePopup(gained, matchResult.positions, chainLevel);
      sfxMatch(chainLevel);

      if (chainLevel === 1) setStatus("Match");
      else setStatus("Combo ×" + chainLevel);

      renderBoard({ matchKeys: matchResult.positions });
      await delay(animMs(ANIM.match));
      if (token !== cascadeToken) return;

      matchResult.positions.forEach(function (key) {
        const parts = key.split(",");
        board[+parts[0]][+parts[1]] = null;
      });
      renderBoard();

      const moved = applyGravity();
      const fallMap = new Map();
      moved.forEach(function (p) {
        fallMap.set(posKey(p.r, p.c), p.dist);
      });
      renderBoard({ fallMap: fallMap });
      await delay(animMs(ANIM.gravity));
      if (token !== cascadeToken) return;

      const spawned = refillBoard();
      const spawnMap = new Map();
      spawned.forEach(function (p) {
        spawnMap.set(posKey(p.r, p.c), p.dist);
      });
      renderBoard({ spawnMap: spawnMap });
      if (spawned.length) sfx("refill");
      await delay(animMs(ANIM.spawn));
      if (token !== cascadeToken) return;

      await delay(animMs(ANIM.betweenWaves));
    }

    if (token !== cascadeToken) return;
    isAnimating = false;
    setBoostersEnabled(true);
    resetCombo();
    setStatus("");
    renderBoard();
    checkStuck();
  }

  async function trySwap(a, b) {
    const token = cascadeToken;
    isAnimating = true;
    setBoostersEnabled(false);
    clearSelectionUI();

    swapCells(a, b);
    const matchResult = findMatches(board);
    swapCells(a, b);

    if (matchResult.positions.size === 0) {
      sfx("invalid");
      await animateInvalidSwap(a, b);
      if (token !== cascadeToken) return;
      setStatus("Need a match of 3+");
      await delay(animMs(200));
      if (token !== cascadeToken) return;
      isAnimating = false;
      setBoostersEnabled(true);
      setStatus("");
      return;
    }

    sfx("swap");
    await animateSwap(a, b);
    if (token !== cascadeToken) return;
    await resolveBoard();
  }

  // ── Stuck / free continue ──────────────────────────────────────────
  function checkStuck() {
    if (stuckOpen || isAnimating) return;
    if (hasValidMoves(board)) return;
    openStuckOverlay();
  }

  function openStuckOverlay() {
    stuckOpen = true;
    disarmBooster();
    setBoostersEnabled(false);
    if (stuckOverlay) stuckOverlay.hidden = false;
    setStatus("No moves — free continue ready");
    sfx("ui");
  }

  function closeStuckOverlay() {
    stuckOpen = false;
    if (stuckOverlay) stuckOverlay.hidden = true;
    setBoostersEnabled(true);
  }

  async function freeContinue() {
    closeStuckOverlay();
    const token = ++cascadeToken;
    isAnimating = true;
    setBoostersEnabled(false);
    sfx("continue");

    score += CONTINUE_BONUS;
    updateScoreDisplay(CONTINUE_BONUS);
    sfx("score");
    setStatus("Free continue · +" + formatScore(CONTINUE_BONUS));
    setBoosterStatus("Remix + bonus — still no paywall");

    const all = new Set();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) all.add(posKey(r, c));
    }
    spawnScorePopup(CONTINUE_BONUS, all, 2);
    renderBoard({ matchKeys: all });
    await delay(animMs(280));
    if (token !== cascadeToken) return;

    let guard = 0;
    do {
      reshuffleInPlace();
      guard++;
    } while ((!hasValidMoves(board) || hasAnyMatch(board)) && guard < 60);

    renderBoard({ spawnMap: allToDistMap(2) });
    await delay(animMs(ANIM.spawn));
    if (token !== cascadeToken) return;

    // Generous: if refill created matches, resolve them for free points
    if (hasAnyMatch(board)) {
      await resolveBoard(true);
      return;
    }

    isAnimating = false;
    setBoostersEnabled(true);
    setStatus("Back in — unlimited play");
    await delay(animMs(700));
    if (token !== cascadeToken) return;
    setStatus("");
    setBoosterStatus("Boosters remain free and unlimited.");
  }

  // ── Input ──────────────────────────────────────────────────────────
  function onCellClick(e) {
    if (isAnimating || stuckOpen) return;

    const btn = e.currentTarget;
    const r = parseInt(btn.dataset.row, 10);
    const c = parseInt(btn.dataset.col, 10);
    const pos = { r: r, c: c };

    if (armedBooster) {
      if (armedBooster === "zap") {
        useZap(r, c);
      } else if (armedBooster === "color") {
        useColorWipe(r, c);
      } else if (armedBooster === "wave") {
        usePartyWave(r, c);
      }
      return;
    }

    if (!selected) {
      selected = pos;
      renderBoard();
      sfx("select");
      setStatus("Select a neighbor");
      return;
    }

    if (selected.r === r && selected.c === c) {
      clearSelectionUI();
      renderBoard();
      setStatus("");
      return;
    }

    if (!areAdjacent(selected, pos)) {
      selected = pos;
      renderBoard();
      sfx("select");
      setStatus("Select a neighbor");
      return;
    }

    const from = { r: selected.r, c: selected.c };
    trySwap(from, pos);
  }

  function restart() {
    cascadeToken += 1;
    isAnimating = false;
    selected = null;
    score = 0;
    closeStuckOverlay();
    closeHowOverlay();
    disarmBooster();
    fillBoardWithoutMatches();
    updateScoreDisplay(0);
    scoreEl.classList.remove("pulse");
    resetCombo();
    setStatus("");
    setBoosterStatus("All boosters free · unlimited");
    setBoostersEnabled(true);
    boardEl.querySelectorAll(".score-float").forEach(function (el) {
      el.remove();
    });
    renderBoard();
    sfx("restart");
  }

  function openHowOverlay() {
    if (!howOverlay) return;
    howOverlay.hidden = false;
    sfx("ui");
    if (howGotItBtn) howGotItBtn.focus();
  }

  function closeHowOverlay() {
    if (!howOverlay) return;
    howOverlay.hidden = true;
  }

  function initMute() {
    syncMuteButton();
    if (!muteBtn) return;
    muteBtn.addEventListener("click", function () {
      if (window.SBTAudio) {
        window.SBTAudio.toggleMute();
        syncMuteButton();
        if (!window.SBTAudio.isMuted()) sfx("ui");
      }
    });
  }

  function initHowToPlay() {
    if (howOpenBtn) howOpenBtn.addEventListener("click", openHowOverlay);
    if (howCloseBtn) howCloseBtn.addEventListener("click", closeHowOverlay);
    if (howGotItBtn) howGotItBtn.addEventListener("click", closeHowOverlay);
    if (howOverlay) {
      howOverlay.addEventListener("click", function (e) {
        if (e.target === howOverlay) closeHowOverlay();
      });
    }
  }

  function init() {
    buildBoardDOM();
    if (restartBtn) restartBtn.addEventListener("click", restart);
    boosterButtons.forEach(function (btn) {
      btn.addEventListener("click", onBoosterClick);
    });
    if (stuckContinueBtn) {
      stuckContinueBtn.addEventListener("click", freeContinue);
    }
    if (stuckNewBtn) {
      stuckNewBtn.addEventListener("click", function () {
        closeStuckOverlay();
        restart();
      });
    }
    initMute();
    initHowToPlay();

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (howOverlay && !howOverlay.hidden) {
          closeHowOverlay();
          return;
        }
        if (stuckOpen) return;
        if (armedBooster) {
          disarmBooster();
          setBoosterStatus("Booster cancelled");
          setStatus("");
        }
      }
    });

    restart();

    // First-visit tip: open how-to once per browser
    try {
      if (!localStorage.getItem("sbt-how-seen")) {
        openHowOverlay();
        localStorage.setItem("sbt-how-seen", "1");
      }
    } catch (e) {
      /* private mode — skip */
    }
  }

  init();
})();
