/**
 * Web Audio SFX — no external files.
 * Short, pleasant tones with slight pitch variance.
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "sbt-sfx-muted";
  var ctx = null;
  var muted = false;
  var unlocked = false;

  try {
    muted = localStorage.getItem(STORAGE_KEY) === "1";
  } catch (e) {
    muted = false;
  }

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  function unlock() {
    var c = ensureCtx();
    if (!c) return;
    if (c.state === "suspended") {
      c.resume().catch(function () {});
    }
    unlocked = true;
  }

  function now() {
    var c = ensureCtx();
    return c ? c.currentTime : 0;
  }

  function jitter(base, amount) {
    return base + (Math.random() * 2 - 1) * amount;
  }

  function envGain(c, start, attack, peak, decay, endVal) {
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), start + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, endVal), start + attack + decay);
    return g;
  }

  function tone(opts) {
    if (muted) return;
    var c = ensureCtx();
    if (!c) return;
    if (c.state === "suspended") {
      c.resume().catch(function () {});
    }

    var t0 = c.currentTime + (opts.delay || 0);
    var freq = jitter(opts.freq || 440, opts.jitter || 12);
    var dur = opts.dur || 0.12;
    var type = opts.type || "sine";
    var peak = opts.vol != null ? opts.vol : 0.12;

    var osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        t0 + dur
      );
    }

    var g = envGain(c, t0, opts.attack || 0.008, peak, opts.decay || dur, 0.0001);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noiseBurst(opts) {
    if (muted) return;
    var c = ensureCtx();
    if (!c) return;
    if (c.state === "suspended") {
      c.resume().catch(function () {});
    }

    var t0 = c.currentTime + (opts.delay || 0);
    var dur = opts.dur || 0.15;
    var len = Math.floor(c.sampleRate * dur);
    var buffer = c.createBuffer(1, len, c.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    var src = c.createBufferSource();
    src.buffer = buffer;

    var filter = c.createBiquadFilter();
    filter.type = opts.filter || "bandpass";
    filter.frequency.value = opts.freq || 1200;
    filter.Q.value = opts.q || 0.8;

    var g = envGain(c, t0, 0.005, opts.vol != null ? opts.vol : 0.08, dur, 0.0001);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  var SFX = {
    unlock: unlock,

    isMuted: function () {
      return muted;
    },

    setMuted: function (on) {
      muted = !!on;
      try {
        localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
      } catch (e) {
        /* ignore */
      }
      if (!muted) unlock();
    },

    toggleMute: function () {
      SFX.setMuted(!muted);
      return muted;
    },

    /** Soft confirmation for a valid swap */
    swap: function () {
      tone({ freq: 520, freqEnd: 680, dur: 0.07, type: "triangle", vol: 0.07, jitter: 18 });
      tone({ freq: 780, dur: 0.05, type: "sine", vol: 0.04, delay: 0.04, jitter: 20 });
    },

    /** Invalid / reject */
    invalid: function () {
      tone({ freq: 180, freqEnd: 110, dur: 0.12, type: "square", vol: 0.05, jitter: 8 });
    },

    /** Select a tile */
    select: function () {
      tone({ freq: 640, dur: 0.04, type: "sine", vol: 0.035, jitter: 25 });
    },

    /** Match / clear pop — clink */
    match: function (comboLevel) {
      var level = comboLevel || 1;
      var base = 520 + Math.min(level, 6) * 40;
      tone({
        freq: base,
        freqEnd: base * 1.6,
        dur: 0.1,
        type: "triangle",
        vol: 0.1,
        jitter: 22,
      });
      tone({
        freq: base * 1.5,
        dur: 0.08,
        type: "sine",
        vol: 0.055,
        delay: 0.03,
        jitter: 18,
      });
      noiseBurst({ freq: 2400, dur: 0.06, vol: 0.03, filter: "highpass" });
    },

    /** Light score chime */
    score: function () {
      tone({ freq: jitter(880, 30), dur: 0.07, type: "sine", vol: 0.045, jitter: 0 });
      tone({
        freq: jitter(1175, 40),
        dur: 0.08,
        type: "sine",
        vol: 0.03,
        delay: 0.05,
        jitter: 0,
      });
    },

    /** Board refill / drop-in */
    refill: function () {
      tone({ freq: 320, dur: 0.05, type: "triangle", vol: 0.03, jitter: 15 });
      tone({ freq: 400, dur: 0.05, type: "triangle", vol: 0.025, delay: 0.04, jitter: 15 });
      tone({ freq: 480, dur: 0.06, type: "triangle", vol: 0.02, delay: 0.08, jitter: 15 });
    },

    /** Zap booster */
    zap: function () {
      noiseBurst({ freq: 2800, dur: 0.1, vol: 0.07, filter: "highpass", q: 1.2 });
      tone({ freq: 900, freqEnd: 200, dur: 0.12, type: "sawtooth", vol: 0.05, jitter: 40 });
    },

    /** Type wipe — coin jingle */
    color: function () {
      var notes = [784, 988, 1175, 1319];
      for (var i = 0; i < notes.length; i++) {
        tone({
          freq: notes[i] + jitter(0, 10),
          dur: 0.07,
          type: "triangle",
          vol: 0.055,
          delay: i * 0.055,
          jitter: 0,
        });
      }
    },

    /** Shuffle whoosh */
    shuffle: function () {
      noiseBurst({ freq: 600, dur: 0.22, vol: 0.07, filter: "lowpass", q: 0.5 });
      tone({ freq: 220, freqEnd: 90, dur: 0.18, type: "triangle", vol: 0.04, jitter: 10 });
    },

    /** Party wave — watery whoosh */
    wave: function () {
      noiseBurst({ freq: 400, dur: 0.2, vol: 0.06, filter: "bandpass", q: 0.6 });
      tone({ freq: 180, freqEnd: 360, dur: 0.16, type: "sine", vol: 0.05, jitter: 12 });
      tone({ freq: 90, freqEnd: 160, dur: 0.2, type: "triangle", vol: 0.035, delay: 0.03 });
    },

    /** Free continue cheer */
    continue: function () {
      var notes = [523, 659, 784, 1047];
      for (var i = 0; i < notes.length; i++) {
        tone({
          freq: notes[i],
          dur: 0.1,
          type: "triangle",
          vol: 0.07,
          delay: i * 0.07,
          jitter: 8,
        });
      }
    },

    /** Restart soft blip */
    restart: function () {
      tone({ freq: 400, freqEnd: 600, dur: 0.1, type: "sine", vol: 0.05, jitter: 10 });
    },

    /** UI open soft */
    ui: function () {
      tone({ freq: 500, dur: 0.05, type: "sine", vol: 0.03, jitter: 12 });
    },
  };

  // Unlock audio on first user gesture
  function onFirstGesture() {
    unlock();
    global.removeEventListener("pointerdown", onFirstGesture, true);
    global.removeEventListener("keydown", onFirstGesture, true);
  }
  global.addEventListener("pointerdown", onFirstGesture, true);
  global.addEventListener("keydown", onFirstGesture, true);

  global.SBTAudio = SFX;
})(typeof window !== "undefined" ? window : this);
