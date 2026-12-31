/* Euchre table: drawing, input, saving. The rules are in euchre-engine.js. */
(function () {
  "use strict";
  var E = window.Euchre, box = document.getElementById("euchre");
  if (!E || !box) return;
  var $ = function (id) { return document.getElementById(id); };

  var NAMES = ["You", "Nora", "Walt", "June"];
  var SUIT = { S: "spades", H: "hearts", C: "clubs", D: "diamonds" };
  var RANK = { "9": "9", T: "10", J: "jack", Q: "queen", K: "king", A: "ace" };
  var KEY = "euchre_v1_";

  var opts = Object.assign({ stick: true, level: "normal", speed: "normal", colors: false, sound: true, felt: "green" }, load("opts"));
  var stats = Object.assign({ games: 0, won: 0, hands: 0, handsWon: 0, called: 0, made: 0, loners: 0, euchres: 0 }, load("stats"));
  var g = validSave(load("game"));
  var started = false, timer = null, alone = false, hinted = null, freshPlay = -1, dealing = false, flipped = false, audio = null, noise = null;

  function load(k) { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
  function validSave(s) {
    return s && s.hands && s.hands.length === 4 && s.scores && s.phase && s.phase !== "gameover" ? s : null;
  }

  /* ---------- Cards ---------- */
  function svg(s, cls) { return '<svg class="' + (cls || "") + '" aria-hidden="true"><use href="#s-' + s + '"></use></svg>'; }
  function cardName(c) { return RANK[E.rank(c)] + " of " + SUIT[E.suit(c)]; }
  function cls(c) { return "card r" + E.rank(c) + " s" + E.suit(c); }
  function tint(s) { return (s === "H" || s === "D" ? "red " : "") + "suit" + s; }
  function bower(c) {
    if (!g || !g.trump) return "";
    if (E.isRight(c, g.trump)) return '<span class="bower">Right</span>';
    if (E.isLeft(c, g.trump)) return '<span class="bower">Left</span>';
    return "";
  }
  function cardHTML(c, tag) { return '<span class="' + cls(c) + '" role="img" aria-label="' + cardName(c) + '">' + (tag || "") + "</span>"; }
  // A small, steady tilt so that played cards don't look machine-placed
  function tilt(c, p) { return ((c.charCodeAt(0) * 7 + c.charCodeAt(1) * 13 + p * 5) % 13) - 6; }

  function sorted(hand) {
    var t = g.trump, order = t ? [t].concat(E.SUITS.filter(function (s) { return s !== t; })) : E.SUITS;
    if (t) order.sort(function (a, b) { return (b === t) - (a === t) || E.SUITS.indexOf(a) - E.SUITS.indexOf(b); });
    return hand.slice().sort(function (a, b) {
      var sa = E.effSuit(a, t), sb = E.effSuit(b, t);
      return order.indexOf(sa) - order.indexOf(sb) || E.power(b, t, sb) - E.power(a, t, sa);
    });
  }

  /* ---------- Drawing ---------- */
  function callText(p) {
    if (g.maker === p) return (g.alone ? "Alone: " : "Trump: ") + SUIT[g.trump];
    if (g.phase !== "order" && g.phase !== "name") return g.sitOut === p ? "Sitting out" : "";
    var c = g.calls.filter(function (x) { return x.p === p && x.round === g.phase; }).pop();
    return c && c.pass ? "Pass" : "";
  }
  function drawSeats() {
    for (var p = 0; p < 4; p++) {
      var n = started ? g.hands[p].length : 0, backs = "";
      if (p !== 0) for (var i = 0; i < n; i++) backs += '<i class="card back" style="--n:' + (i * 2 + p / 2) + '"></i>';
      var active = started && g.turn === p && /order|name|discard|play/.test(g.phase);
      var text = started ? callText(p) : "";
      if (!text) text = p === 0 ? "Your seat" : p === 2 ? "Your partner" : "Opponent";
      $("seat" + p).className = "seat " + ["south", "west", "north", "east"][p] + (active ? " active" : "") + (started && g.sitOut === p ? " out" : "");
      $("seat" + p).innerHTML = '<div class="plate"><span class="face f' + p + '"></span>' +
        (started && g.dealer === p ? '<span class="dealer" title="Dealer">D</span>' : "") +
        '<span class="who">' + NAMES[p] + "<small>" + text + "</small></span></div>" +
        (backs ? '<div class="backs' + (dealing ? " deal" : "") + '" aria-hidden="true">' + backs + "</div>" : "");
    }
  }
  function drawFelt() {
    var h = "", el = $("euFelt");
    if (!started) {
      h = '<div class="start">' + cardHTML("KS") + cardHTML("JS") + cardHTML("JC") + cardHTML("QS") + "</div>";
    } else if (g.phase === "order" || g.phase === "name") {
      var down = g.phase === "name", back = '<i class="card back"></i>';
      h = '<div class="kitty"><div class="pile" aria-hidden="true">' + back + back + back + '</div><div class="' + (flipped !== g.phase + g.handNo ? "flip" : "") + '">' +
        (down ? '<span class="card back" role="img" aria-label="Up-card turned down"></span>' : cardHTML(g.up)) + "</div></div>";
      flipped = g.phase + g.handNo;
    } else {
      var w = g.phase === "trickdone" ? E.winning(g).p : -1;
      g.trick.forEach(function (t, i) {
        h += '<div class="played p' + t.p + (i === freshPlay ? " fresh" : "") + (w === t.p ? " wins" : "") + '" style="--r:' + tilt(t.c, t.p) + 'deg">' + cardHTML(t.c, bower(t.c)) + "</div>";
      });
    }
    el.className = "felt";
    el.innerHTML = h;
  }
  function drawInfo() {
    $("euUs").textContent = g ? g.scores[0] : 0;
    $("euThem").textContent = g ? g.scores[1] : 0;
    var t = "", k = "";
    if (started && g.trump) {
      t = '<div class="trump"><span class="suit-chip ' + tint(g.trump) + '">' + svg(g.trump) + "</span><span>Trump<span class=\"long\">: " + SUIT[g.trump] + "</span>" + "<small>" +
        (g.maker === 0 ? "You called it" : "Called by " + NAMES[g.maker]) + "</small></span></div>";
      k = '<div class="tricks" role="img" aria-label="Tricks: your team ' + g.tricks[0] + ", their team " + g.tricks[1] + '">' + [0, 1].map(function (x) {
        var d = "";
        for (var i = 0; i < 5; i++) d += '<i class="' + (i < g.tricks[x] ? "on" : "") + '"></i>';
        return "<div><span>" + (x ? "Them" : "Us") + "</span><span>" + d + "</span></div>";
      }).join("") + "</div>";
    }
    if ($("euTrump").innerHTML !== t && $("euTrump").dataset.t !== t) { $("euTrump").innerHTML = t; $("euTrump").dataset.t = t; }
    $("euTricks").innerHTML = k;
  }
  function drawHand() {
    var el = $("euHand"), had = document.activeElement && el.contains(document.activeElement);
    if (!started) { el.innerHTML = ""; return; }
    var mine = g.turn === 0 && (g.phase === "play" || g.phase === "discard");
    var ok = g.phase === "play" && mine ? E.legalCards(g, 0) : g.hands[0];
    el.innerHTML = "";
    el.className = "eu-hand" + (dealing ? " deal" : "");
    var hand = sorted(g.hands[0]);
    hand.forEach(function (c, i) {
      var b = document.createElement("button"), legal = ok.indexOf(c) >= 0;
      b.type = "button";
      b.style.cssText = "--k:" + (i - (hand.length - 1) / 2) + ";--n:" + i * 2;
      b.className = cls(c) + (mine && legal ? " can" : "") + (mine && !legal ? " no" : "") + (hinted === c ? " hint" : "");
      b.setAttribute("aria-label", cardName(c) + (E.isLeft(c, g.trump) ? ", left bower, counts as trump" : E.isRight(c, g.trump) ? ", right bower" : ""));
      if (!mine || !legal) b.setAttribute("aria-disabled", "true");
      b.innerHTML = bower(c);
      b.addEventListener("click", function () { tapCard(c, legal); });
      el.appendChild(b);
    });
    el.classList.toggle("dim", g.sitOut === 0);
    if (had && mine) { var f = el.querySelector(".can"); if (f) f.focus({ preventScroll: true }); }
  }
  function ask(text, buttons) {
    $("euAsk").className = "eu-ask" + (buttons && buttons.length ? " panel" : "");
    if ($("euPrompt").textContent !== text) $("euPrompt").textContent = text;
    var el = $("euActions");
    el.innerHTML = "";
    (buttons || []).forEach(function (b) {
      var n = document.createElement("button");
      n.type = "button";
      n.innerHTML = b.html;
      n.className = b.cls || "";
      if (b.pressed !== undefined) n.setAttribute("aria-pressed", String(b.pressed));
      n.addEventListener("click", b.go);
      el.appendChild(n);
    });
  }
  function draw() { drawInfo(); drawSeats(); drawFelt(); drawHand(); }

  /* ---------- Prompts for the player ---------- */
  function aloneButton() {
    return { html: "Go alone", cls: "toggle", pressed: alone, go: function () { alone = !alone; promptPlayer(); } };
  }
  function promptPlayer() {
    var o = E.callOptions(g), s = E.suit(g.up), list = [];
    if (g.phase === "order") {
      var who = g.dealer === 0 ? "Pick up the " + cardName(g.up) + "?" :
        "Should " + NAMES[g.dealer] + (g.dealer === 2 ? ", your partner," : "") + " pick up the " + cardName(g.up) + "?";
      list.push({ html: "Pass", cls: hinted === "pass" ? "hint" : "", go: doPass });
      list.push({ html: (g.dealer === 0 ? "Pick it up" : "Order it up") + " " + svg(s), cls: "primary" + (hinted === s ? " hint" : ""), go: function () { doCall(s); } });
      list.push(aloneButton());
      ask(who + " That makes " + SUIT[s] + " trump.", list);
    } else if (g.phase === "name") {
      if (o.canPass) list.push({ html: "Pass", cls: hinted === "pass" ? "hint" : "", go: doPass });
      o.suits.forEach(function (x) {
        list.push({ html: svg(x) + "<span>" + SUIT[x] + "</span>", cls: "pick " + tint(x) + (hinted === x ? " hint" : ""), go: function () { doCall(x); } });
      });
      list.push(aloneButton());
      ask(o.canPass ? "Name a trump suit or pass." : "Everyone passed. You are the dealer, so you must name trump.", list);
    } else if (g.phase === "discard") {
      ask("You picked up the " + cardName(g.up) + ". Choose one card to throw away.");
    } else if (g.phase === "play") {
      if (!g.trick.length) ask("Your lead. Play any card.");
      else {
        var led = E.effSuit(g.trick[0].c, g.trump), can = E.legalCards(g, 0);
        var follows = can.every(function (c) { return E.effSuit(c, g.trump) === led; });
        ask(follows ? "Your turn. Follow " + SUIT[led] + "." : "You have no " + SUIT[led] + ". Play any card.");
      }
    }
  }
  function doPass() { hinted = null; alone = false; E.pass(g); tick(); step(); }
  function doCall(s) { hinted = null; E.call(g, s, alone); alone = false; chime(true); step(); }
  function tapCard(c, legal) {
    if (g.turn !== 0 || (g.phase !== "play" && g.phase !== "discard")) return;
    if (!legal) {
      $("euPrompt").textContent = "You must follow " + SUIT[E.effSuit(g.trick[0].c, g.trump)] + (E.isLeft(c, g.trump) ? ". The left bower counts as trump." : ".");
      return;
    }
    clearTimeout(timer);
    hinted = null;
    if (g.phase === "discard") E.discard(g, c);
    else { E.play(g, c); freshPlay = g.trick.length - 1; }
    snap();
    step();
  }

  /* ---------- Game flow ---------- */
  var PACE = { slow: 1250, normal: 750, fast: 330 };
  function wait(ms, fn) { clearTimeout(timer); timer = setTimeout(fn, ms); }
  function step() {
    clearTimeout(timer);
    save("game", g);
    draw();
    freshPlay = -1;
    if (dealing) { for (var d = 0; d < 5; d++) snap(d * 0.13); dealing = false; }
    var pace = PACE[opts.speed] || 750;

    if (g.phase === "trickdone") {
      var w = E.winning(g).p;
      ask((w === 0 ? "You take" : NAMES[w] + " takes") + " the trick.");
      return wait(pace * 1.5, function () {
        $("euFelt").className = "felt take to" + w;
        chime(E.team(w) === 0);
        wait(Math.min(300, pace * 0.45), function () {
          E.endTrick(g);
          if (g.phase !== "play") recordHand();
          step();
        });
      });
    }
    if (g.phase === "handdone" || g.phase === "gameover") return showResult();

    if (g.turn === 0) {
      if (g.phase === "play" && g.hands[0].length === 1) {
        ask("Playing your last card.");
        return wait(pace, function () { E.play(g, g.hands[0][0]); freshPlay = g.trick.length - 1; snap(); step(); });
      }
      return promptPlayer();
    }
    var p = g.turn;
    ask(g.phase === "play" ? NAMES[p] + " is playing…" : g.phase === "discard" ? NAMES[p] + " picks up the " + cardName(g.up) + "." : NAMES[p] + " is thinking…");
    wait(g.phase === "discard" ? pace * 1.4 : pace, function () {
      var level = E.team(p) === 0 ? "normal" : opts.level;
      if (g.phase === "order" || g.phase === "name") {
        var a = E.aiCall(g, level);
        if (a.pass) { E.pass(g); tick(); } else { E.call(g, a.suit, a.alone); chime(true); }
      } else if (g.phase === "discard") {
        E.discard(g, E.chooseDiscard(g.hands[p], g.trump));
      } else {
        E.play(g, E.aiCard(g, level));
        freshPlay = g.trick.length - 1;
        snap();
      }
      step();
    });
  }

  function recordHand() {
    var r = g.result;
    if (!r || r.redeal) return;
    stats.hands++;
    if (r.team === 0) stats.handsWon++;
    if (E.team(g.maker) === 0) { stats.called++; if (r.kind !== "euchre") stats.made++; }
    if (r.kind === "loner" && g.maker === 0) stats.loners++;
    if (r.kind === "euchre" && r.team === 0) stats.euchres++;
    if (g.phase === "gameover") { stats.games++; if (r.team === 0) stats.won++; }
    save("stats", stats);
  }
  function showResult() {
    var r = g.result, us = r.team === 0, text;
    if (g.phase === "gameover") {
      ask((us ? "You and Walt win the game" : "Nora and June win the game") + ", " + g.scores[r.team] + " to " + g.scores[1 - r.team] + ".",
        [{ html: "Play again", cls: "primary", go: newGame }]);
      banner(us ? "You win the game!" : "They win this time", g.scores[0] + " to " + g.scores[1], us);
      if (us) rain();
      return;
    }
    if (r.redeal) text = "Everyone passed twice. The cards are dealt again.";
    else {
      var maker = g.maker === 0 ? "You" : NAMES[g.maker], pts = r.points + (r.points === 1 ? " point" : " points");
      text = {
        made: maker + " made it with " + r.makerTricks + " tricks.",
        march: (E.team(g.maker) === 0 ? "Your team" : "Their team") + " took all 5 tricks.",
        loner: maker + " went alone and took all 5 tricks!",
        euchre: E.team(g.maker) === 0 ? "Your team was euchred with only " + r.makerTricks + (r.makerTricks === 1 ? " trick." : " tricks.") : "You euchred them!"
      }[r.kind] + " " + (us ? "Your team gets " : "They get ") + pts + ".";
    }
    ask(text, [{ html: "Next hand", cls: "primary", go: function () { g.stick = opts.stick; E.nextHand(g); dealing = true; step(); } }]);
    if (r.redeal) return;
    var head = r.kind === "euchre" ? "Euchre!" : r.kind === "loner" ? "Perfect loner!" : r.kind === "march" ? "All five tricks" : (us ? "Hand won" : "Hand lost");
    banner(head, (us ? "+" + r.points + " for you" : "+" + r.points + " for them"), us);
  }
  function banner(head, pts, good) {
    $("euFelt").innerHTML = '<div class="banner" aria-hidden="true"><b>' + head + '</b><span class="pts' + (good ? "" : " bad") + '">' + pts + "</span></div>";
  }
  function rain() {
    var d = document.createElement("div"), h = "";
    d.className = "suit-rain";
    for (var i = 0; i < 26; i++) h += '<svg style="left:' + (i * 37 % 100) + "%;animation-delay:" + (i * 83 % 900) + 'ms"><use href="#s-' + E.SUITS[i % 4] + '"></use></svg>';
    d.innerHTML = h;
    $("euTable").appendChild(d);
    setTimeout(function () { d.remove(); }, 3800);
  }
  function showTable() {
    // Bring your cards on screen when you start playing
    setTimeout(function () {
      var b = $("euTable").parentNode.getBoundingClientRect(), low = b.bottom + 10 - window.innerHeight;
      if (low > 0) window.scrollBy({ top: low, behavior: "instant" });
      else if (b.top < 0 && b.height <= window.innerHeight) window.scrollBy({ top: b.top - 8, behavior: "instant" });
    }, 80);
  }
  function newGame() {
    alone = false; hinted = null; started = true; dealing = true;
    g = E.newGame({ stick: opts.stick });
    step();
    showTable();
  }
  function welcome() {
    draw();
    if (g) {
      ask("Welcome back. Your game is at " + g.scores[0] + " to " + g.scores[1] + ".", [
        { html: "Continue", cls: "primary", go: function () { started = true; step(); showTable(); } },
        { html: "New game", go: newGame }
      ]);
    } else {
      ask("You and Walt play against Nora and June.", [{ html: "Deal the cards", cls: "primary", go: newGame }]);
    }
  }

  /* ---------- Buttons ---------- */
  $("euHint").addEventListener("click", function () {
    if (!started || g.turn !== 0 || !/order|name|discard|play/.test(g.phase)) return;
    if (g.phase === "play") hinted = E.aiCard(g, "normal");
    else if (g.phase === "discard") hinted = E.chooseDiscard(g.hands[0], g.trump);
    else {
      var a = E.aiCall(g, "normal");
      hinted = a.pass ? "pass" : a.suit;
      if (a.alone) alone = true;
    }
    drawHand();
    promptPlayer();
  });
  var confirming = null;
  $("euNew").addEventListener("click", function () {
    var b = this;
    if (!started || g.phase === "gameover" || confirming) {
      clearTimeout(confirming); confirming = null; b.lastElementChild.textContent = "New game"; b.classList.remove("sure");
      return newGame();
    }
    b.lastElementChild.textContent = "Sure?"; b.classList.add("sure");
    confirming = setTimeout(function () { confirming = null; b.lastElementChild.textContent = "New game"; b.classList.remove("sure"); }, 3000);
  });
  $("euFull").addEventListener("click", function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.requestFullscreen) box.requestFullscreen().catch(function () {});
  });
  if (!box.requestFullscreen) $("euFull").hidden = true;
  document.addEventListener("fullscreenchange", function () {
    var t = document.fullscreenElement ? "Exit fullscreen" : "Fullscreen";
    $("euFull").title = t;
    $("euFull").setAttribute("aria-label", t);
  });

  var dlg = $("euDialog"), info = $("euInfo");
  function open(d) { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
  box.querySelectorAll("[data-close]").forEach(function (b) {
    b.addEventListener("click", function () { var d = b.closest("dialog"); if (d.close) d.close(); else d.removeAttribute("open"); });
  });
  function look() {
    box.classList.toggle("four", opts.colors);
    box.dataset.felt = opts.felt;
  }
  function showStats() {
    var pc = function (a, b) { return b ? Math.round(100 * a / b) + "%" : "–"; };
    $("euInfoTitle").textContent = "Your statistics";
    $("euReset").hidden = false;
    $("euInfoBody").innerHTML = "<dl>" + [
      ["Games won", stats.won + " of " + stats.games + " (" + pc(stats.won, stats.games) + ")"],
      ["Hands won", stats.handsWon + " of " + stats.hands + " (" + pc(stats.handsWon, stats.hands) + ")"],
      ["Trump calls made", stats.made + " of " + stats.called + " (" + pc(stats.made, stats.called) + ")"],
      ["Times you euchred them", stats.euchres],
      ["Your 4-point loners", stats.loners]
    ].map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + "</dl>";
  }
  $("euStatsBtn").addEventListener("click", function () { showStats(); open(info); });
  $("euLast").addEventListener("click", function () {
    var t = started && g.lastTrick;
    $("euInfoTitle").textContent = "Last trick";
    $("euReset").hidden = true;
    $("euInfoBody").innerHTML = t ? '<div class="last-cards">' + t.cards.map(function (x) {
      return '<div class="' + (x.p === t.winner ? "won" : "") + '">' + cardHTML(x.c) + NAMES[x.p] + "</div>";
    }).join("") + "</div><p>" + (t.winner === 0 ? "You" : NAMES[t.winner]) + " won this trick.</p>" : "<p>No trick has been played in this hand yet.</p>";
    open(info);
  });
  $("euOptions").addEventListener("click", function () {
    $("optStick").checked = opts.stick;
    $("optLevel").value = opts.level;
    $("optSpeed").value = opts.speed;
    $("optFelt").value = opts.felt;
    $("optColors").checked = opts.colors;
    $("optSound").checked = opts.sound;
    open(dlg);
  });
  dlg.addEventListener("change", function () {
    opts = {
      stick: $("optStick").checked, level: $("optLevel").value, speed: $("optSpeed").value, felt: $("optFelt").value,
      colors: $("optColors").checked, sound: $("optSound").checked
    };
    save("opts", opts);
    look();
  });
  $("euReset").addEventListener("click", function () {
    Object.keys(stats).forEach(function (k) { stats[k] = 0; });
    save("stats", stats);
    showStats();
  });

  function sound(play) {
    if (!opts.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      play(audio, audio.currentTime);
    } catch (e) {}
  }
  // A card landing on felt: a very short burst of filtered noise
  function snap(delay) {
    sound(function (a, t) {
      if (!noise) {
        noise = a.createBuffer(1, a.sampleRate * 0.07, a.sampleRate);
        var d = noise.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 5);
      }
      var src = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain();
      src.buffer = noise;
      src.playbackRate.value = 0.85 + Math.random() * 0.3;
      f.type = "bandpass"; f.frequency.value = 1900; f.Q.value = 0.7;
      v.gain.value = 0.35;
      src.connect(f); f.connect(v); v.connect(a.destination);
      src.start(t + (delay || 0));
    });
  }
  function note(a, t, freq, len, vol) {
    var o = a.createOscillator(), v = a.createGain();
    o.type = "sine"; o.frequency.value = freq;
    v.gain.setValueAtTime(vol, t);
    v.gain.exponentialRampToValueAtTime(0.0004, t + len);
    o.connect(v); v.connect(a.destination);
    o.start(t); o.stop(t + len);
  }
  function tick() { sound(function (a, t) { note(a, t, 210, 0.09, 0.06); }); }
  function chime(good) { sound(function (a, t) { note(a, t, good ? 523 : 262, 0.22, 0.05); note(a, t + 0.07, good ? 784 : 220, 0.28, 0.045); }); }

  /* ---------- Keyboard ---------- */
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector("dialog[open]")) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    var r = $("euTable").getBoundingClientRect();
    if (!document.fullscreenElement && (r.bottom < 120 || r.top > window.innerHeight - 120)) return;
    var k = e.key.toLowerCase(), b = null;
    if (/^[1-5]$/.test(k)) b = $("euHand").children[k - 1];
    else if (k === "h") b = $("euHint");
    else if (k === "m") { opts.sound = !opts.sound; save("opts", opts); chime(true); return; }
    else if (k === "p" || k === "o" || k === "a" || k === "n") {
      var want = { p: /^pass/i, o: /^(order it up|pick it up)/i, a: /^go alone/i, n: /^(next hand|play again|deal the cards|continue)/i }[k];
      b = [].slice.call($("euActions").children).filter(function (x) { return want.test(x.textContent.trim()); })[0];
    }
    if (b) { b.click(); e.preventDefault(); }
  });

  look();
  welcome();
})();
