/* Euchre rules and computer players. No page code in this file. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Euchre = factory();
})(this, function () {
  "use strict";

  var SUITS = ["S", "H", "C", "D"];
  var RANKS = ["9", "T", "J", "Q", "K", "A"];
  var SAME_COLOR = { S: "C", C: "S", H: "D", D: "H" };

  function rank(card) { return card[0]; }
  function suit(card) { return card[1]; }
  function isRight(card, trump) { return card === "J" + trump; }
  function isLeft(card, trump) { return !!trump && card === "J" + SAME_COLOR[trump]; }
  // The left bower belongs to the trump suit, not to the suit printed on it
  function effSuit(card, trump) { return isLeft(card, trump) ? trump : suit(card); }
  function trumpPower(card, trump) {
    if (isRight(card, trump)) return 8;
    if (isLeft(card, trump)) return 7;
    return { A: 6, K: 5, Q: 4, T: 2, "9": 1 }[rank(card)];
  }
  function power(card, trump, led) {
    var s = effSuit(card, trump);
    if (s === trump) return 100 + trumpPower(card, trump);
    if (s === led) return 10 + RANKS.indexOf(rank(card));
    return 0;
  }
  function team(p) { return p % 2; }
  function next(p) { return (p + 1) % 4; }
  function partner(p) { return (p + 2) % 4; }

  function newDeck() {
    var d = [];
    SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push(r + s); }); });
    return d;
  }
  function shuffle(a, rng) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- Game state ---------- */
  function newGame(opts, rng) {
    rng = rng || Math.random;
    var g = {
      stick: !opts || opts.stick !== false,
      target: 10,
      scores: [0, 0],
      dealer: Math.floor(rng() * 4),
      handNo: 0
    };
    deal(g, rng);
    return g;
  }

  function deal(g, rng) {
    var d = shuffle(newDeck(), rng || Math.random);
    g.hands = [d.slice(0, 5), d.slice(5, 10), d.slice(10, 15), d.slice(15, 20)];
    g.up = d[20];
    g.kitty = d.slice(21);
    g.handNo += 1;
    g.phase = "order";       // order | name | discard | play | trickdone | handdone | gameover
    g.turn = next(g.dealer);
    g.trump = null;
    g.maker = null;
    g.alone = false;
    g.sitOut = null;
    g.tricks = [0, 0];
    g.trick = [];
    g.lastTrick = null;
    g.leader = null;
    g.seen = [];
    g.calls = [];
    g.result = null;
    g.redeal = false;
  }

  function nextHand(g, rng) {
    g.dealer = next(g.dealer);
    deal(g, rng);
  }

  function callOptions(g) {
    if (g.phase === "order") return { suits: [suit(g.up)], canPass: true };
    if (g.phase === "name") {
      return {
        suits: SUITS.filter(function (s) { return s !== suit(g.up); }),
        canPass: !(g.stick && g.turn === g.dealer)
      };
    }
    return { suits: [], canPass: false };
  }

  function pass(g) {
    if (!callOptions(g).canPass) throw new Error("cannot pass");
    g.calls.push({ p: g.turn, pass: true, round: g.phase });
    if (g.turn === g.dealer) {
      if (g.phase === "order") {
        g.phase = "name";
        g.turn = next(g.dealer);
      } else {
        g.phase = "handdone";
        g.redeal = true;
        g.result = { redeal: true };
      }
    } else {
      g.turn = next(g.turn);
    }
  }

  function call(g, s, alone) {
    if (callOptions(g).suits.indexOf(s) < 0) throw new Error("illegal suit");
    g.calls.push({ p: g.turn, suit: s, alone: !!alone, round: g.phase });
    g.trump = s;
    g.maker = g.turn;
    g.alone = !!alone;
    g.sitOut = alone ? partner(g.turn) : null;
    if (g.phase === "order" && g.sitOut !== g.dealer) {
      g.hands[g.dealer].push(g.up);
      g.phase = "discard";
      g.turn = g.dealer;
    } else {
      startPlay(g);
    }
  }

  function discard(g, card) {
    if (g.phase !== "discard") throw new Error("not discarding");
    remove(g.hands[g.dealer], card);
    g.buried = card;
    startPlay(g);
  }

  function startPlay(g) {
    g.phase = "play";
    g.leader = next(g.dealer);
    if (g.leader === g.sitOut) g.leader = next(g.leader);
    g.turn = g.leader;
  }

  function remove(hand, card) {
    var i = hand.indexOf(card);
    if (i < 0) throw new Error("card not in hand");
    hand.splice(i, 1);
  }

  function ledSuit(g) { return g.trick.length ? effSuit(g.trick[0].c, g.trump) : null; }

  function legalCards(g, p) {
    var led = ledSuit(g), hand = g.hands[p];
    if (!led) return hand.slice();
    var follow = hand.filter(function (c) { return effSuit(c, g.trump) === led; });
    return follow.length ? follow : hand.slice();
  }

  function winning(g) {
    var led = ledSuit(g), best = null;
    g.trick.forEach(function (t) {
      if (!best || power(t.c, g.trump, led) > power(best.c, g.trump, led)) best = t;
    });
    return best;
  }

  function play(g, card) {
    if (g.phase !== "play") throw new Error("not playing");
    if (legalCards(g, g.turn).indexOf(card) < 0) throw new Error("illegal card");
    remove(g.hands[g.turn], card);
    g.trick.push({ p: g.turn, c: card });
    g.seen.push(card);
    if (g.trick.length === (g.alone ? 3 : 4)) {
      g.phase = "trickdone";
    } else {
      g.turn = next(g.turn);
      if (g.turn === g.sitOut) g.turn = next(g.turn);
    }
  }

  function endTrick(g) {
    if (g.phase !== "trickdone") throw new Error("trick not finished");
    var w = winning(g).p;
    g.tricks[team(w)] += 1;
    g.lastTrick = { cards: g.trick, winner: w };
    g.trick = [];
    g.leader = g.turn = w;
    if (g.tricks[0] + g.tricks[1] === 5) scoreHand(g);
    else g.phase = "play";
    return w;
  }

  function scoreHand(g) {
    var m = team(g.maker), won = g.tricks[m], pts, winner = m, kind;
    if (won < 3) { winner = 1 - m; pts = 2; kind = "euchre"; }
    else if (won === 5) { pts = g.alone ? 4 : 2; kind = g.alone ? "loner" : "march"; }
    else { pts = 1; kind = "made"; }
    g.scores[winner] += pts;
    g.result = { team: winner, points: pts, kind: kind, makerTricks: won };
    g.phase = g.scores[winner] >= g.target ? "gameover" : "handdone";
  }

  /* ---------- Computer players ---------- */
  var TRUMP_VALUE = { 8: 3.1, 7: 2.5, 6: 1.9, 5: 1.5, 4: 1.2, 2: 1, 1: 0.9 };

  function handValue(hand, trump) {
    var v = 0, n = 0, suits = {};
    hand.forEach(function (c) {
      var s = effSuit(c, trump);
      suits[s] = (suits[s] || 0) + 1;
      if (s === trump) { v += TRUMP_VALUE[trumpPower(c, trump)]; n++; }
    });
    hand.forEach(function (c) {
      var s = effSuit(c, trump);
      if (s === trump) return;
      if (rank(c) === "A") v += suits[s] === 1 ? 1.2 : 1;
      else if (rank(c) === "K") v += 0.25;
    });
    if (n >= 2) v += 0.45 * (4 - Object.keys(suits).length);
    return n === 0 ? 0 : v;
  }

  function chooseDiscard(hand, trump) {
    var counts = {};
    hand.forEach(function (c) { var s = effSuit(c, trump); counts[s] = (counts[s] || 0) + 1; });
    return hand.slice().sort(function (a, b) { return keep(a) - keep(b); })[0];
    function keep(c) {
      var s = effSuit(c, trump);
      if (s === trump) return 50 + trumpPower(c, trump);
      var v = RANKS.indexOf(rank(c));
      if (rank(c) === "A") v += 12;
      if (counts[s] === 1) v -= 4;     // throwing a single card empties a suit
      return v;
    }
  }

  var CALL_AT = 5.2, ALONE_AT = 8.6;

  function aiCall(g, level, rng) {
    var p = g.turn, o = callOptions(g), best = null;
    o.suits.forEach(function (s) {
      var hand = g.hands[p].slice(), bonus = 0;
      if (g.phase === "order") {
        if (p === g.dealer) {
          hand.push(g.up);
          remove(hand, chooseDiscard(hand, s));
        } else {
          var gift = TRUMP_VALUE[trumpPower(g.up, s)];
          bonus = partner(p) === g.dealer ? gift * 0.6 : -gift * 0.45;
        }
      } else {
        // Nobody wanted the first suit: its color is often weak for the dealer's side
        var sameColor = SAME_COLOR[suit(g.up)] === s;
        if (team(p) !== team(g.dealer)) bonus = sameColor ? 0.5 : -0.2;
        else bonus = sameColor ? -0.3 : 0.3;
      }
      var own = handValue(hand, s), v = own + bonus;
      if (!best || v > best.v) best = { s: s, v: v, own: own };
    });
    var need = CALL_AT;
    if (level === "easy") need += (rng || Math.random)() * 1.6 - 0.2;
    if (best.v >= need || !o.canPass) {
      return { suit: best.s, alone: level !== "easy" && best.own >= ALONE_AT, value: best.v };
    }
    return { pass: true, value: best.v, suit: best.s };
  }

  // True when no unseen card can beat this one if its suit is led
  function isBoss(g, p, card) {
    var s = effSuit(card, g.trump), mine = power(card, g.trump, s);
    return newDeck().every(function (c) {
      if (c === card || effSuit(c, g.trump) !== s) return true;
      if (g.seen.indexOf(c) >= 0 || g.hands[p].indexOf(c) >= 0) return true;
      if (p === g.dealer && c === g.buried) return true;
      return power(c, g.trump, s) < mine;
    });
  }

  function low(cards, trump) {
    return cards.slice().sort(function (a, b) { return worth(a) - worth(b); })[0];
    function worth(c) { return effSuit(c, trump) === trump ? 50 + trumpPower(c, trump) : RANKS.indexOf(rank(c)); }
  }

  function aiCard(g, level, rng) {
    var p = g.turn, t = g.trump, legal = legalCards(g, p);
    if (legal.length === 1) return legal[0];
    if (level === "easy" && (rng || Math.random)() < 0.3) {
      return legal[Math.floor((rng || Math.random)() * legal.length)];
    }
    var trumps = legal.filter(function (c) { return effSuit(c, t) === t; })
      .sort(function (a, b) { return trumpPower(b, t) - trumpPower(a, t); });
    var side = legal.filter(function (c) { return effSuit(c, t) !== t; });

    if (!g.trick.length) {
      var ours = team(g.maker) === team(p);
      if (ours && trumps.length) {
        if (g.maker !== p && g.hands[p].length === 5) return trumps[0];
        if (isBoss(g, p, trumps[0]) && (trumps.length > 1 || !side.length)) return trumps[0];
        if (g.maker === p && trumps.length >= 3) return trumps[0];
      }
      var bosses = side.filter(function (c) { return isBoss(g, p, c); });
      if (bosses.length) {
        // The shorter the suit, the smaller the chance that somebody trumps it
        return bosses.sort(function (a, b) { return count(a) - count(b); })[0];
      }
      if (!side.length) return trumps[0];
      var singles = side.filter(function (c) { return count(c) === 1; });
      return low(singles.length && trumps.length ? singles : side, t);
    }

    var led = ledSuit(g), best = winning(g), bestPower = power(best.c, t, led);
    var last = g.trick.length === (g.alone ? 2 : 3);
    var winners = legal.filter(function (c) { return power(c, t, led) > bestPower; })
      .sort(function (a, b) { return power(a, t, led) - power(b, t, led); });

    if (best.p === partner(p)) {
      if (last || !winners.length) return dump();
      var strong = isBoss(g, p, best.c) || effSuit(best.c, t) === t;
      if (strong || rank(best.c) === "A") return dump();
    }
    if (!winners.length) return dump();
    if (last) return winners[0];
    var top = winners[winners.length - 1];
    if (effSuit(top, t) === led) return isBoss(g, p, top) || effSuit(top, t) !== t ? top : winners[0];
    return winners[0];

    function count(c) {
      var s = effSuit(c, t);
      return g.hands[p].filter(function (x) { return effSuit(x, t) === s; }).length;
    }
    function dump() {
      if (!side.length) return low(legal, t);
      var small = side.filter(function (c) { return count(c) === 1 && rank(c) !== "A"; });
      return low(small.length && trumpsInHand() ? small : side, t);
    }
    function trumpsInHand() {
      return g.hands[p].some(function (c) { return effSuit(c, t) === t; });
    }
  }

  return {
    SUITS: SUITS, RANKS: RANKS, SAME_COLOR: SAME_COLOR,
    rank: rank, suit: suit, effSuit: effSuit, isRight: isRight, isLeft: isLeft,
    trumpPower: trumpPower, power: power, team: team, next: next, partner: partner,
    newDeck: newDeck, shuffle: shuffle, newGame: newGame, nextHand: nextHand,
    callOptions: callOptions, pass: pass, call: call, discard: discard,
    legalCards: legalCards, winning: winning, play: play, endTrick: endTrick,
    handValue: handValue, chooseDiscard: chooseDiscard, aiCall: aiCall, aiCard: aiCard
  };
});
