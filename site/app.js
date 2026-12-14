/* Coulée: scroll scenes, the turning ring, the 3D carousel and the booking form.
   Plain JavaScript, no libraries. Each scene reads one number, its progress
   from 0 to 1 while it is pinned, and sets CSS variables from it. */

(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // the story starts with the pour, so a reload starts at the top
  if ("scrollRestoration" in history && !location.hash) history.scrollRestoration = "manual";

  /* ---------- helpers ---------- */
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  // a value that moves in steps: rests on each whole number, moves between them
  function stepped(v, n) {
    var k = Math.min(Math.floor(v), n), f = v - k;
    return k >= n ? n : k + smooth(0.2, 0.8, f);
  }
  function progress(el) {
    var r = el.getBoundingClientRect(), travel = r.height - H;
    return travel > 0 ? clamp(-r.top / travel, 0, 1) : 0;
  }
  function set(el, name, v) { el.style.setProperty(name, typeof v === "number" ? (Math.round(v * 10000) / 10000) : v); }
  function px(v) { return v.toFixed(1) + "px"; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var W = window.innerWidth, H = window.innerHeight, phone = W <= 760;
  // where a point of a cover-fitted picture lands on the screen
  function coverPoint(mw, mh, fx, fy) {
    var s = Math.max(W / mw, H / mh);
    return [W / 2 + (fx - 0.5) * mw * s, H / 2 + (fy - 0.5) * mh * s];
  }
  // distance from a point to the farthest corner of the screen
  function reach(x, y) { return Math.hypot(Math.max(x, W - x), Math.max(y, H - y)); }

  var scenes = [];

  /* ---------- 1. the pour inside the name ---------- */
  var pour = $(".pour"), film = $(".pour-film"), letters = $(".letters"), stem = $(".stem");
  var origin = [W / 2, H / 2], zMax = 60, pool = [W / 2, H * 0.74];
  function measurePour() {
    letters.style.transform = "none";
    var r = stem.getBoundingClientRect();
    letters.style.transform = "";
    origin = [r.left + r.width / 2, r.top + r.height * 0.56];
    var stemW = Math.max(6, r.width * 0.42);
    zMax = Math.max(60, 5 * Math.max(origin[0], W - origin[0], origin[1], H - origin[1]) / stemW);
    set(letters, "--ox", px(origin[0]));
    set(letters, "--oy", px(origin[1]));
    pool = coverPoint(1916, 1080, 0.5125, 0.74);
    set(pour, "--gx", px(pool[0]));
    set(pour, "--gy", px(pool[1]));
  }
  scenes.push({
    el: pour, base: "night",
    update: function (p) {
      set(pour, "--hint", 1 - smooth(0, 0.03, p));
      var e = smooth(0.03, 0.3, p);
      set(pour, "--z", 1 + e * e * e * zMax);
      set(pour, "--lo", 1 - smooth(0.17, 0.27, p));
      set(pour, "--mo", 1 - smooth(0.06, 0.18, p));
      set(pour, "--line", smooth(0.29, 0.36, p) * (1 - smooth(0.5, 0.56, p)));
      set(pour, "--glow", smooth(0.54, 0.64, p) * (1 - smooth(0.8, 0.86, p)));
      set(pour, "--gs", 0.3 + 1.1 * smooth(0.54, 0.72, p));
      var f = smooth(0.62, 0.88, p);
      set(pour, "--fr", px(f * f * (reach(pool[0], pool[1]) + 80)));
    },
    tone: function (p) { return p > 0.78 ? "gold" : "night"; }
  });

  /* ---------- 2. 1,064°C and the moving words ---------- */
  var marquee = $(".marquee"), rowA = $(".row-a"), rowB = $(".row-b"), heat = $(".heat");
  var floaters = $$(".fl"), portal = $(".portal"), portalMax = 30;
  function measureMarquee() {
    var size = Math.min(W, H) * 0.26;
    portalMax = Math.hypot(W, H) / (size * 0.63) * 1.06;
  }
  scenes.push({
    el: marquee, base: "gold",
    update: function (p) {
      set(marquee, "--heat", 1 - smooth(0.16, 0.3, p));
      set(marquee, "--hy", px(-smooth(0.12, 0.34, p) * H * 0.5));
      set(marquee, "--hs", 1 - 0.12 * smooth(0.12, 0.34, p));
      set(marquee, "--rows", smooth(0.14, 0.26, p));
      var t = clamp((p - 0.08) / 0.8, 0, 1);
      var wa = rowA.scrollWidth, wb = rowB.scrollWidth;
      set(rowA, "--rx", px(lerp(W * 0.35, W * 0.65 - wa, t)));
      set(rowB, "--rx", px(lerp(W * 0.65 - wb, W * 0.35, t)));
      var ft = clamp((p - 0.12) / 0.7, 0, 1);
      floaters.forEach(function (fl) {
        var s = parseFloat(fl.style.getPropertyValue("--s")) || 1;
        set(fl, "--fy", px(-ft * H * 1.9 * s));
      });
      var e = smooth(0.8, 0.99, p);
      set(marquee, "--ps", e * e * e * portalMax);
    },
    tone: function (p) { return p > 0.95 ? "night" : "gold"; }
  });

  /* ---------- 3. the Solitaire: 72 frames, one full turn ---------- */
  var ring = $(".ring"), canvas = $(".ring-canvas"), ctx = canvas.getContext("2d");
  var stage = $(".ring-stage"), ringWord = $(".ring-word");
  var callouts = $$(".co"), dots = $$(".dot"), lines = $$(".ring-lines path");
  var FRAMES = 72, frames = [], shownImg = null, shownI = -1;
  var WINDOWS = [0.16, 0.34, 0.52, 0.68, 0.86];   // when each callout arrives
  lines.forEach(function (l) { l.setAttribute("pathLength", "1"); l.style.strokeDasharray = "1 1"; });

  function loadFrames() {
    for (var i = 0; i < FRAMES; i++) {
      var img = new Image();
      img.decoding = "async";
      img.onload = queue;
      img.src = "assets/ring/r" + (i < 10 ? "0" : "") + i + ".webp";
      frames.push(img);
    }
  }
  function readyFrame(i) {
    for (var d = 0; d < FRAMES; d++) {
      var a = frames[(i + d) % FRAMES], b = frames[(i - d + FRAMES) % FRAMES];
      if (a && a.complete && a.naturalWidth) return a;
      if (b && b.complete && b.naturalWidth) return b;
    }
    return null;
  }
  scenes.push({
    el: ring, base: "night",
    update: function (p) {
      set(ring, "--rise", smooth(0, 0.12, p));
      set(ring, "--end", smooth(0.86, 0.93, p));
      set(ringWord, "--wx", px(lerp(W * 0.12, W * 0.88 - ringWord.scrollWidth, p)));

      var i = Math.round(clamp((p - 0.04) / 0.9, 0, 1) * FRAMES) % FRAMES;
      var img = readyFrame(i);
      if (img && (i !== shownI || img !== shownImg)) {
        ctx.clearRect(0, 0, 800, 800);
        ctx.drawImage(img, 100, 105, 600, 600, 0, 0, 800, 800);   // crop to the ring
        shownI = i; shownImg = img;
      }

      var sr = stage.getBoundingClientRect();
      callouts.forEach(function (co, k) {
        var on = phone
          ? smooth(WINDOWS[k], WINDOWS[k] + 0.04, p) * (1 - smooth(WINDOWS[k + 1] - 0.03, WINDOWS[k + 1], p))
          : smooth(WINDOWS[k], WINDOWS[k] + 0.06, p) * (1 - smooth(0.84, 0.88, p));
        set(co, "--on", on);
        set(dots[k], "--on", on);
        if (phone) return;
        var cy = parseFloat(co.style.getPropertyValue("--cy"));
        var top = sr.top + cy * sr.height;
        set(co, "--top", px(top));
        var d = dots[k];
        var ax = sr.left + parseFloat(d.style.getPropertyValue("--ax")) * sr.width;
        var ay = sr.top + parseFloat(d.style.getPropertyValue("--ay")) * sr.height;
        var cr = co.getBoundingClientRect();
        var left = co.classList.contains("co-l");
        var x0 = left ? cr.right + 18 : cr.left - 18;
        var y0 = top - cr.height / 2 + 14;
        var xm = left ? Math.min(ax - 30, x0 + 60) : Math.max(ax + 30, x0 - 60);
        lines[k].setAttribute("d", "M" + x0.toFixed(1) + " " + y0.toFixed(1) + " H" + xm.toFixed(1) + " L" + ax.toFixed(1) + " " + ay.toFixed(1));
        lines[k].style.strokeDashoffset = (1 - on).toFixed(4);
      });
    },
    tone: function () { return "night"; }
  });

  /* ---------- 4. the atelier: the lamp's light fills the room ---------- */
  var atelier = $(".atelier");
  scenes.push({
    el: atelier, base: "night",
    update: function (p) {
      var z = 1 + 0.18 * p;
      set(atelier, "--zoom", z);
      set(atelier, "--copy", smooth(0.06, 0.2, p) * (1 - smooth(0.55, 0.62, p)));
      var lamp = coverPoint(2400, 1355, phone ? 0.62 : 0.59, 0.05);
      var ox = W * 0.52, oy = H * 0.48;
      var lx = ox + (lamp[0] - ox) * z, ly = Math.max(0, oy + (lamp[1] - oy) * z);
      set(atelier, "--lx", px(lx));
      set(atelier, "--ly", px(ly));
      var e = smooth(0.58, 0.94, p);
      set(atelier, "--lr", px(e * e * (reach(lx, ly) + 100)));
    },
    tone: function (p) { return p > 0.88 ? "day" : "night"; }
  });

  /* ---------- 5. the process draws itself ---------- */
  var processEl = $(".process"), strip = $(".strip"), stations = $$(".st", strip), piece = $(".piece", strip);
  scenes.push({
    el: processEl, base: "day",
    update: function (p) {
      var k = strip.getBoundingClientRect().height / 640;
      var cx = 250 + 500 * stepped(clamp((p - 0.08) / 0.8, 0, 1) * 5, 5);
      set(strip, "--sx", px(W / 2 - cx * k));
      set(strip, "--b", smooth(0, 0.06, p));
      stations.forEach(function (st, i) {
        var x = 250 + 500 * i;
        var t = i === 0 ? smooth(0.01, 0.08, p) : smooth(x - 440, x - 30, cx);
        set(st, "--t", t);
        set(st, "--m", smooth(0.75, 1, t));
      });
      piece.setAttribute("transform", "translate(" + cx.toFixed(1) + " 0)");
      set(piece, "--pd", 1 - smooth(1080, 1200, cx));
      set(piece, "--pr", smooth(1080, 1200, cx));
      var l = smooth(0.92, 1, p);
      set(processEl, "--lid", l * l);
    },
    tone: function (p) { return p > 0.97 ? "night" : "day"; }
  });

  /* ---------- 6. the 3D carousel ---------- */
  var carousel = $(".carousel"), spin = $(".car-spin"), cards = $$(".card", spin);
  var carWord = $(".car-word"), carName = $(".car-name"), carLine = $(".car-line");
  var N = cards.length, STEP = 360 / N, active = -1;
  cards.forEach(function (c, i) { set(c, "--a", (i * STEP).toFixed(3) + "deg"); });
  function measureCarousel() {
    var cw = phone ? W * 0.52 : Math.min(W * 0.19, H * 0.42 * 0.75);
    var R = (cw / 2) / Math.tan(Math.PI / N) * 1.16;
    set(carousel, "--cw", px(cw));
    set(carousel, "--R", px(R));
  }
  scenes.push({
    el: carousel, base: "night",
    update: function (p) {
      var pos = stepped(clamp((p - 0.08) / 0.82, 0, 1) * (N - 1), N - 1);
      var rot = -pos * STEP;
      set(spin, "--rot", rot.toFixed(2) + "deg");
      set(spin, "--cs", 0.62 + 0.38 * smooth(0, 0.09, p));
      set(carWord, "--wx", px(lerp(W * 0.1, W * 0.9 - carWord.scrollWidth, p)));
      cards.forEach(function (c, i) {
        var a = ((i * STEP + rot) % 360 + 540) % 360 - 180;
        var cos = Math.cos(a * Math.PI / 180);
        set(c, "--face", cos <= 0 ? 0 : 0.3 + 0.7 * smooth(0.35, 0.97, cos));
      });
      var now = Math.round(pos);
      if (now !== active) {
        active = now;
        carName.textContent = cards[now].getAttribute("data-name");
        carLine.textContent = cards[now].getAttribute("data-line");
      }
    },
    tone: function () { return "night"; }
  });

  /* ---------- 7. worn: the photo opens out of an arch ---------- */
  var worn = $(".worn");
  scenes.push({
    el: worn, base: "night",
    update: function (p) {
      var s = smooth(0.04, 0.62, p);
      var aw = phone ? W * 0.62 : Math.min(W * 0.28, H * 0.5);
      var ah = phone ? H * 0.5 : H * 0.66;
      set(worn, "--ix", px(lerp((W - aw) / 2, 0, s)));
      set(worn, "--it", px(lerp((H - ah) / 2, 0, s)));
      set(worn, "--ib", px(lerp((H - ah) / 2, 0, s)));
      set(worn, "--r", px(lerp(aw / 2, 0, s)));
      set(worn, "--zoom", 1.12 - 0.12 * s);
      set(worn, "--line", smooth(0.6, 0.78, p));
    },
    tone: function () { return "night"; }
  });

  /* ---------- 8. the promise: words fill in, pictures pop ---------- */
  var promise = $(".promise"), promiseText = $(".promise-text");
  (function splitWords() {
    $$(".promise-text").forEach(function (p) {
      Array.prototype.slice.call(p.childNodes).forEach(function (node) {
        if (node.nodeType !== 3) return;
        var frag = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          var s = document.createElement("span");
          s.className = "w";
          s.textContent = part;
          frag.appendChild(s);
        });
        p.replaceChild(frag, node);
      });
    });
  })();
  var bits = $$(".w, .pic", promiseText);
  scenes.push({
    el: promise, base: "day",
    update: function (p) {
      var n = Math.round(clamp((p - 0.06) / 0.78, 0, 1) * bits.length);
      bits.forEach(function (b, i) { b.classList.toggle("on", i < n); });
    },
    tone: function () { return "day"; }
  });

  /* ---------- page tone: the top bar follows the ground under it ---------- */
  var plain = [{ el: $(".visit"), tone: "day", solid: true }, { el: $(".foot"), tone: "night", solid: false }];
  var tone = "", solid = false;
  function updateTone() {
    var y = 40, t = "night", sol = false, k, r;
    for (k = 0; k < scenes.length; k++) {
      r = scenes[k].el.getBoundingClientRect();
      if (r.top <= y && r.bottom > y) {
        t = reduced ? scenes[k].base : scenes[k].tone(scenes[k].p || 0);
        break;
      }
    }
    for (k = 0; k < plain.length; k++) {
      r = plain[k].el.getBoundingClientRect();
      if (r.top <= y && r.bottom > y) { t = plain[k].tone; sol = plain[k].solid; }
    }
    if (t !== tone) { tone = t; document.body.setAttribute("data-tone", t); }
    if (sol !== solid) { solid = sol; document.body.toggleAttribute("data-solid", sol); }
  }

  /* ---------- the frame loop: only scenes near the screen are updated ---------- */
  var queued = false;
  function frame() {
    queued = false;
    for (var k = 0; k < scenes.length; k++) {
      var s = scenes[k], r = s.el.getBoundingClientRect();
      if (r.bottom < -H * 0.2 || r.top > H * 1.2) continue;
      s.p = progress(s.el);
      s.update(s.p);
    }
    updateTone();
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  function measure() {
    W = window.innerWidth; H = window.innerHeight; phone = W <= 760;
    measurePour();
    measureMarquee();
    measureCarousel();
    queue();
  }

  /* ---------- smooth wheel scrolling ----------
     With a mouse or trackpad the wheel sets a target and the page eases
     toward it, so the scenes move smoothly instead of a notch at a time.
     Keys, the scrollbar, touch and pinch zoom stay native. */
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  var target = 0, current = 0, gliding = false, lastT = 0, glideId = 0;
  function glide(t) {
    glideId = 0;
    if (!gliding) return;
    var dt = Math.min(64, t - lastT || 16);
    lastT = t;
    current += (target - current) * (1 - Math.exp(-dt / 115));
    if (Math.abs(target - current) < 0.4) { current = target; gliding = false; }
    window.scrollTo({ top: current, behavior: "instant" });
    frame();
    if (gliding) glideId = requestAnimationFrame(glide);
  }
  function glideTo(y) {
    if (!gliding) { current = window.scrollY; lastT = performance.now(); gliding = true; }
    target = clamp(y, 0, document.documentElement.scrollHeight - H);
    if (!glideId) glideId = requestAnimationFrame(glide);
  }
  function onWheel(e) {
    if (!finePointer.matches || e.ctrlKey) return;
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    e.preventDefault();
    var unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? H : 1;
    if (!gliding) target = window.scrollY;
    glideTo(target + e.deltaY * unit);
  }
  function onScroll() {
    if (gliding) {
      if (Math.abs(window.scrollY - current) < 2) return;
      gliding = false;
    }
    queue();
  }
  // in-page links glide too, and land where their scene is showing something
  var LAND = { solitaire: 0.16, atelier: 0.22, collection: 0.1 };
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute("href").slice(1), el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    var y = el.getBoundingClientRect().top + window.scrollY;
    if (!reduced && LAND[id]) y += (el.offsetHeight - H) * LAND[id];
    if (reduced) window.scrollTo(0, y); else glideTo(y);
    if (id === "visit") setTimeout(function () { var c = $('.choice[data-group="where"] .chip'); if (c) c.focus({ preventScroll: true }); }, 1000);
  });

  if (!reduced) {
    film.play().catch(function () {});
    loadFrames();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", measure);
    measure();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    setTimeout(measure, 1700);   // after the letters settle
  } else {
    film.removeAttribute("src");
    film.setAttribute("poster", "assets/pour-last.webp");
    film.load();
    window.addEventListener("scroll", updateTone, { passive: true });
    updateTone();
  }

  /* ---------- booking ---------- */
  var form = $(".book"), daysEl = $(".days", form), timesEl = $(".times", form);
  var errorEl = $(".form-error", form), booked = $(".booked");
  var TIMES = {
    boutique: ["10:00", "11:30", "13:00", "14:30", "16:00", "17:30"],
    video: ["10:00", "12:00", "15:00", "18:00", "19:30"]
  };
  function chip(label, value, small) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "chip";
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("data-value", value);
    b.textContent = label;
    if (small) { var s = document.createElement("small"); s.textContent = small; b.appendChild(s); }
    return b;
  }
  function pressOnly(group, btn) {
    $$(".chip", group).forEach(function (c) { c.setAttribute("aria-pressed", c === btn ? "true" : "false"); });
  }
  function picked(name) { return form.querySelector('.choice[data-group="' + name + '"] [aria-pressed="true"]'); }

  // the next six days the boutique is open (Tuesday to Saturday)
  var day = new Date();
  day.setHours(12, 0, 0, 0);
  for (var added = 0; added < 6;) {
    day.setDate(day.getDate() + 1);
    var wd = day.getDay();
    if (wd === 0 || wd === 1) continue;
    var b = chip(day.toLocaleDateString("en-GB", { weekday: "short" }), day.toISOString().slice(0, 10),
      day.toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
    b.setAttribute("aria-label", day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));
    b._date = new Date(day);
    daysEl.appendChild(b);
    added++;
  }
  pressOnly(daysEl, daysEl.firstElementChild);

  function renderTimes() {
    var where = picked("where").getAttribute("data-value");
    var keep = picked("time");
    keep = keep ? keep.getAttribute("data-value") : null;
    timesEl.innerHTML = "";
    TIMES[where].forEach(function (t) { timesEl.appendChild(chip(t, t)); });
    var again = keep && timesEl.querySelector('[data-value="' + keep + '"]');
    pressOnly(timesEl, again || timesEl.children[1] || timesEl.firstElementChild);
  }
  renderTimes();

  form.addEventListener("click", function (e) {
    var btn = e.target.closest(".chip");
    if (!btn) return;
    var group = btn.closest(".choice");
    pressOnly(group, btn);
    if (group.getAttribute("data-group") === "where") renderTimes();
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = form.elements.name, contact = form.elements.contact, missing = [];
    [name, contact].forEach(function (input) {
      var empty = !input.value.trim();
      input.setAttribute("aria-invalid", empty ? "true" : "false");
      if (empty) missing.push(input);
    });
    if (missing.length) {
      errorEl.textContent = missing.length === 2
        ? "Add your name and a phone number or email so we can confirm the viewing."
        : (missing[0] === name ? "Add your name so we know who to expect." : "Add a phone number or email so we can confirm the viewing.");
      errorEl.hidden = false;
      missing[0].focus();
      return;
    }
    errorEl.hidden = true;
    var where = picked("where").getAttribute("data-value");
    var pieceName = picked("piece").getAttribute("data-value");
    var when = picked("day")._date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) +
      " at " + picked("time").getAttribute("data-value");
    $(".booked-line", booked).textContent =
      (pieceName === "the whole collection" ? "The whole collection" : pieceName) +
      (where === "video" ? ", on a video call, " : ", at the boutique, ") + when +
      ". We'll send a confirmation to " + contact.value.trim() + ".";
    form.hidden = true;
    booked.hidden = false;
    var h = $("h3", booked);
    h.setAttribute("tabindex", "-1");
    h.focus();
  });

  $(".again", booked).addEventListener("click", function () {
    form.reset();
    booked.hidden = true;
    form.hidden = false;
    $(".chip", form).focus();
  });
})();
