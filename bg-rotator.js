/**
 * Left + right side galleries beside the board.
 * Supports SAFE (bikini) vs ADULT (topless) image sets via toggle.
 *
 * Folders:
 *   assets/bg/slides/        → 01.jpg … 20.jpg  (default)
 *   assets/bg/slides-adult/  → 01.jpg … 20.jpg  (adult toggle)
 */
(function () {
  "use strict";

  var SLIDE_COUNT = 20;
  var FADE_MS = 2000;
  var HOLD_MS = 6000;
  var SAFE_DIR = "assets/bg/slides/";
  var ADULT_DIR = "assets/bg/slides-adult/";
  var STORAGE_KEY = "sbt-adult-mode";

  var leftA = document.getElementById("side-left-a");
  var leftB = document.getElementById("side-left-b");
  var rightA = document.getElementById("side-right-a");
  var rightB = document.getElementById("side-right-b");
  var toggle = document.getElementById("adult-toggle");
  var toggleLabel = document.getElementById("adult-toggle-label");
  var adultNote = document.getElementById("adult-note");

  if (!leftA || !leftB || !rightA || !rightB) return;

  var currentDir = SAFE_DIR;
  var adultAvailable = false;
  var sides = [];
  var timers = [];

  function pad(i) {
    return i < 10 ? "0" + i : String(i);
  }

  function buildSlides(dir) {
    var list = [];
    for (var i = 1; i <= SLIDE_COUNT; i++) {
      list.push(dir + pad(i) + ".jpg");
    }
    return list;
  }

  function setBg(el, src) {
    el.style.backgroundImage = 'url("' + src + '")';
  }

  function preload(list) {
    list.forEach(function (src) {
      var img = new Image();
      img.src = src;
    });
  }

  /** Returns true if at least half the adult slides load. */
  function probeAdultSet(callback) {
    var needed = Math.min(SLIDE_COUNT, 10);
    var loaded = 0;
    var failed = 0;
    var done = false;

    function finish() {
      if (done) return;
      if (loaded + failed < needed) return;
      done = true;
      callback(loaded >= Math.ceil(needed * 0.5));
    }

    for (var i = 1; i <= needed; i++) {
      (function (src) {
        var img = new Image();
        img.onload = function () {
          loaded += 1;
          finish();
        };
        img.onerror = function () {
          failed += 1;
          finish();
        };
        img.src = src + "?probe=" + Date.now();
      })(ADULT_DIR + pad(i) + ".jpg");
    }
  }

  function clearTimers() {
    timers.forEach(function (id) {
      clearInterval(id);
    });
    timers = [];
  }

  function createSide(elA, elB, startIndex, intervalMs, slides) {
    var index = startIndex % slides.length;
    var showingA = true;

    setBg(elA, slides[index]);
    elA.classList.add("is-active");
    setBg(elB, slides[(index + 1) % slides.length]);
    elB.classList.remove("is-active");

    var id = setInterval(function () {
      index = (index + 1) % slides.length;
      var incoming = showingA ? elB : elA;
      var outgoing = showingA ? elA : elB;
      setBg(incoming, slides[index]);
      void incoming.offsetWidth;
      incoming.classList.add("is-active");
      outgoing.classList.remove("is-active");
      showingA = !showingA;
    }, intervalMs);

    timers.push(id);

    return {
      showNow: function (list) {
        slides = list;
        index = startIndex % slides.length;
        setBg(elA, slides[index]);
        elA.classList.add("is-active");
        elB.classList.remove("is-active");
        showingA = true;
      },
    };
  }

  function applyMode(adultOn) {
    if (adultOn && !adultAvailable) {
      if (toggle) toggle.checked = false;
      if (adultNote) {
        adultNote.hidden = false;
        adultNote.textContent =
          "Adult photos not found. Drop 01.jpg–20.jpg into assets/bg/slides-adult/ (topless set), then refresh.";
      }
      adultOn = false;
    } else if (adultNote) {
      adultNote.hidden = true;
    }

    currentDir = adultOn ? ADULT_DIR : SAFE_DIR;
    var slides = buildSlides(currentDir);
    preload(slides);

    document.body.classList.toggle("adult-mode", adultOn);

    if (toggleLabel) {
      toggleLabel.textContent = adultOn ? "Adult on" : "Adult off";
    }

    try {
      localStorage.setItem(STORAGE_KEY, adultOn ? "1" : "0");
    } catch (e) {
      /* ignore */
    }

    // Restart sides with new set
    clearTimers();
    sides = [];
    sides.push(
      createSide(leftA, leftB, 0, HOLD_MS + FADE_MS, slides)
    );
    sides.push(
      createSide(
        rightA,
        rightB,
        Math.floor(slides.length / 2),
        HOLD_MS + FADE_MS + 900,
        slides
      )
    );
  }

  // Start safe set immediately
  applyMode(false);

  probeAdultSet(function (ok) {
    adultAvailable = ok;
    if (toggle) {
      toggle.disabled = !ok;
      if (!ok) {
        toggle.title =
          "Add 01.jpg–20.jpg to assets/bg/slides-adult/ to enable";
      }
    }

    var wantAdult = false;
    try {
      wantAdult = localStorage.getItem(STORAGE_KEY) === "1";
    } catch (e) {
      wantAdult = false;
    }

    if (wantAdult && ok && toggle) {
      toggle.checked = true;
      applyMode(true);
    } else if (wantAdult && !ok && adultNote) {
      adultNote.hidden = false;
      adultNote.textContent =
        "Adult mode was on, but slides-adult photos are missing. Add 01.jpg–20.jpg there.";
    }
  });

  if (toggle) {
    toggle.addEventListener("change", function () {
      applyMode(toggle.checked);
    });
  }
})();
