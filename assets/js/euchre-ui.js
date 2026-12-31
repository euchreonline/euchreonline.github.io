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

  var opts = Object.assign({ stick: true, level: "normal", speed: "normal", colors: false, sound: true }, load("opts"));
  var stats = Object.assign({ games: 0, won: 0, hands: 0, handsWon: 0, called: 0, made: 0, loners: 0, euchres: 0 }, load("stats"));
  var g = validSave(load("game"));
  var started = false, timer = null, alone = false, hinted = null, freshPlay = -1, audio = null;

  function load(k) { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
  function validSave(s) {
    return s && s.hands && s.hands.length === 4 && s.scores && s.phase && s.phase !== "gameover" ? s : null;
  }

  /* ---------- Cards ---------- */
  function svg(s, cls) { return '<svg class="' + (cls || "") + '" aria-hidden="true"><use href="#s-' + s + '"></use></svg>'; }
  function label(r) { return r === "T" ? "10" : r; }
  function cardName(c) { return RANK[E.rank(c)] + " of " + SUIT[E.suit(c)]; }
  var PIPS = {
    "9": [[27, 14], [73, 14], [27, 38], [73, 38], [50, 50], [27, 62], [73, 62], [27, 86], [73, 86]],
    T: [[27, 14], [73, 14], [50, 26], [27, 38], [73, 38], [27, 62], [73, 62], [50, 74], [27, 86], [73, 86]]
  };
  function face(c) {
    var r = E.rank(c), s = E.suit(c), idx = "<b>" + label(r) + "</b>" + svg(s), mid;
    if (PIPS[r]) {
      mid = '<span class="pips">' + PIPS[r].map(function (p) {
        return '<i style="left:' + p[0] + "%;top:" + p[1] + "%" + (p[1] > 50 ? ";rotate:180deg" : "") + '">' + svg(s) + "</i>";
      }).join("") + "</span>";
    } else if (r === "A") {
      mid = '<span class="ace">' + svg(s) + "</span>";
    } else {
      mid = '<span class="court">' + (r === "J" ? svg(s) : svg("crown")) + "<em>" + r + "</em>" + svg(s) + "</span>";
    }
    return '<span class="idx">' + idx + "</span>" + mid + '<span class="idx end">' + idx + "</span>";
  }
  function bower(c) {
    if (!g || !g.trump) return "";
    if (E.isRight(c, g.trump)) return '<span class="bower">Right</span>';
    if (E.isLeft(c, g.trump)) return '<span class="bower">Left</span>';
    return "";
  }
  function cardHTML(c, extra, tag) {
    return '<span class="card s' + E.suit(c) + " " + (extra || "") + '" role="img" aria-label="' + cardName(c) + '">' + face(c) + (tag || "") + "</span>";
  }
  window.EuchreCards = { html: cardHTML, svg: svg };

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
      if (p !== 0) for (var i = 0; i < n; i++) backs += '<i class="back"></i>';
      var active = started && g.turn === p && /order|name|discard|play/.test(g.phase);
      var text = started ? callText(p) : "";
      $("seat" + p).className = "seat " + ["south", "west", "north", "east"][p] + (active ? " active" : "") + (started && g.sitOut === p ? " out" : "");
      $("seat" + p).innerHTML = '<span class="who"><span class="name">' + NAMES[p] + "</span>" +
        (started && g.dealer === p ? '<span class="dealer" title="Dealer">D</span>' : "") + "</span>" +
        (p !== 0 ? '<span class="backs">' + backs + "</span>" : "") +
        '<span class="says' + (text ? "" : " none") + '">' + (text || "&nbsp;") + "</span>";
    }
  }
  function drawFelt() {
    var h = "";
    if (!started) {
      h = '<div class="welcome">' + cardHTML("JS") + cardHTML("JC") + "</div>";
    } else if (g.phase === "order") {
      h = '<div class="upcard">' + cardHTML(g.up) + "<small>Up-card</small></div>";
    } else if (g.phase === "name") {
      h = '<div class="upcard"><span class="card back"></span><small>' + SUIT[E.suit(g.up)] + " turned down</small></div>";
    } else {
      var w = g.phase === "trickdone" ? E.winning(g).p : -1;
      g.trick.forEach(function (t, i) {
        h += '<div class="played p' + t.p + (i === freshPlay ? " fresh" : "") + (w === t.p ? " wins" : "") + '">' + cardHTML(t.c, "", bower(t.c)) + "</div>";
      });
    }
    $("euFelt").innerHTML = h;
  }
  function drawInfo() {
    $("euUs").textContent = g ? g.scores[0] : 0;
    $("euThem").textContent = g ? g.scores[1] : 0;
    var h = "";
    if (started && g.trump) {
      h = '<span class="chip s' + g.trump + '">Trump ' + svg(g.trump) + " " + SUIT[g.trump] + "</span>" +
        '<span class="chip">Tricks: you ' + g.tricks[0] + ", them " + g.tricks[1] + "</span>";
    } else {
      h = '<span class="chip">First to 10 points</span>';
    }
    $("euInfo").innerHTML = h;
  }
  function drawHand() {
    var el = $("euHand"), had = document.activeElement && el.contains(document.activeElement);
    if (!started) { el.innerHTML = ""; return; }
    var mine = g.turn === 0 && (g.phase === "play" || g.phase === "discard");
    var ok = g.phase === "play" && mine ? E.legalCards(g, 0) : g.hands[0];
    el.innerHTML = "";
    sorted(g.hands[0]).forEach(function (c) {
      var b = document.createElement("button"), legal = ok.indexOf(c) >= 0;
      b.type = "button";
      b.className = "card s" + E.suit(c) + (mine && legal ? " can" : "") + (mine && !legal ? " no" : "") + (hinted === c ? " hint" : "");
      b.setAttribute("aria-label", cardName(c) + (E.isLeft(c, g.trump) ? ", left bower, counts as trump" : E.isRight(c, g.trump) ? ", right bower" : ""));
      if (!mine || !legal) b.setAttribute("aria-disabled", "true");
      b.innerHTML = face(c) + bower(c);
      b.addEventListener("click", function () { tapCard(c, legal); });
      el.appendChild(b);
    });
    el.classList.toggle("dim", g.sitOut === 0);
    if (had && mine) { var f = el.querySelector(".can"); if (f) f.focus({ preventScroll: true }); }
  }
  function ask(text, buttons) {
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
    return { html: "Go alone: " + (alone ? "on" : "off"), cls: "toggle", pressed: alone, go: function () { alone = !alone; promptPlayer(); } };
  }
  function promptPlayer() {
    var o = E.callOptions(g), s = E.suit(g.up), list = [];
    if (g.phase === "order") {
      var who = g.dealer === 0 ? "Pick up the " + cardName(g.up) + "?" :
        "Should " + NAMES[g.dealer] + (g.dealer === 2 ? ", your partner," : "") + " pick up the " + cardName(g.up) + "?";
      list.push({ html: "Pass", cls: hinted === "pass" ? "hint" : "", go: doPass });
      list.push({ html: (g.dealer === 0 ? "Pick it up" : "Order it up") + " " + svg(s), cls: "primary s" + s + (hinted === s ? " hint" : ""), go: function () { doCall(s); } });
      list.push(aloneButton());
      ask(who + " That makes " + SUIT[s] + " trump.", list);
    } else if (g.phase === "name") {
      if (o.canPass) list.push({ html: "Pass", cls: hinted === "pass" ? "hint" : "", go: doPass });
      o.suits.forEach(function (x) {
        list.push({ html: svg(x) + " " + SUIT[x], cls: "suit s" + x + (hinted === x ? " hint" : ""), go: function () { doCall(x); } });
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
  function doPass() { hinted = null; alone = false; E.pass(g); beep(240); step(); }
  function doCall(s) { hinted = null; E.call(g, s, alone); alone = false; beep(520); step(); }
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
    beep(380);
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
    var pace = PACE[opts.speed] || 750;

    if (g.phase === "trickdone") {
      var w = E.winning(g).p;
      ask((w === 0 ? "You take" : NAMES[w] + " takes") + " the trick.");
      return wait(pace * 1.9, function () {
        E.endTrick(g);
        beep(E.team(w) === 0 ? 620 : 200);
        if (g.phase !== "play") recordHand();
        step();
      });
    }
    if (g.phase === "handdone" || g.phase === "gameover") return showResult();

    if (g.turn === 0) {
      if (g.phase === "play" && g.hands[0].length === 1) {
        ask("Playing your last card.");
        return wait(pace, function () { E.play(g, g.hands[0][0]); freshPlay = g.trick.length - 1; beep(380); step(); });
      }
      return promptPlayer();
    }
    var p = g.turn;
    ask(g.phase === "play" ? NAMES[p] + " is playing…" : g.phase === "discard" ? NAMES[p] + " picks up the " + cardName(g.up) + "." : NAMES[p] + " is thinking…");
    wait(g.phase === "discard" ? pace * 1.4 : pace, function () {
      var level = E.team(p) === 0 ? "normal" : opts.level;
      if (g.phase === "order" || g.phase === "name") {
        var a = E.aiCall(g, level);
        if (a.pass) { E.pass(g); beep(240); } else { E.call(g, a.suit, a.alone); beep(520); }
      } else if (g.phase === "discard") {
        E.discard(g, E.chooseDiscard(g.hands[p], g.trump));
      } else {
        E.play(g, E.aiCard(g, level));
        freshPlay = g.trick.length - 1;
        beep(330);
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
    ask(text, [{ html: "Next hand", cls: "primary", go: function () { g.stick = opts.stick; E.nextHand(g); step(); } }]);
  }
  function showTable() {
    // Bring your cards on screen when you start playing
    setTimeout(function () {
      var b = box.getBoundingClientRect(), low = b.bottom + 8 - window.innerHeight;
      if (low > 0) window.scrollBy({ top: low, behavior: "instant" });
      else if (b.top < 0 && b.height <= window.innerHeight) window.scrollBy({ top: b.top - 8, behavior: "instant" });
    }, 80);
  }
  function newGame() {
    alone = false; hinted = null; started = true;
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
      clearTimeout(confirming); confirming = null; b.textContent = "New game";
      return newGame();
    }
    b.textContent = "Tap again to restart";
    confirming = setTimeout(function () { confirming = null; b.textContent = "New game"; }, 3000);
  });
  $("euFull").addEventListener("click", function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.requestFullscreen) box.requestFullscreen().catch(function () {});
  });
  if (!box.requestFullscreen) $("euFull").hidden = true;
  document.addEventListener("fullscreenchange", function () {
    $("euFull").textContent = document.fullscreenElement ? "Exit fullscreen" : "Fullscreen";
  });

  var dlg = $("euDialog");
  function showStats() {
    var pc = function (a, b) { return b ? Math.round(100 * a / b) + "%" : "–"; };
    $("euStats").innerHTML = [
      ["Games won", stats.won + " of " + stats.games + " (" + pc(stats.won, stats.games) + ")"],
      ["Hands won", stats.handsWon + " of " + stats.hands + " (" + pc(stats.handsWon, stats.hands) + ")"],
      ["Trump calls made", stats.made + " of " + stats.called + " (" + pc(stats.made, stats.called) + ")"],
      ["Times you euchred them", stats.euchres],
      ["Your 4-point loners", stats.loners]
    ].map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("");
  }
  $("euOptions").addEventListener("click", function () {
    $("optStick").checked = opts.stick;
    $("optLevel").value = opts.level;
    $("optSpeed").value = opts.speed;
    $("optColors").checked = opts.colors;
    $("optSound").checked = opts.sound;
    showStats();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  });
  $("euClose").addEventListener("click", function () { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); });
  dlg.addEventListener("change", function () {
    opts = {
      stick: $("optStick").checked, level: $("optLevel").value, speed: $("optSpeed").value,
      colors: $("optColors").checked, sound: $("optSound").checked
    };
    save("opts", opts);
    box.classList.toggle("four", opts.colors);
  });
  $("euReset").addEventListener("click", function () {
    Object.keys(stats).forEach(function (k) { stats[k] = 0; });
    save("stats", stats);
    showStats();
  });

  function beep(f) {
    if (!opts.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      var o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
      o.type = "triangle"; o.frequency.value = f;
      v.gain.setValueAtTime(0.04, t);
      v.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
      o.connect(v); v.connect(audio.destination);
      o.start(t); o.stop(t + 0.1);
    } catch (e) {}
  }

  box.classList.toggle("four", opts.colors);
  welcome();
})();
