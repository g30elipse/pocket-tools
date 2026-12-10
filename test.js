const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

function makeEnv({ hash = "", store = {}, confirmRes = true, promptRes = "50", wakeLock = false } = {}) {
  const els = new Map();
  function makeEl(id, tag = "div") {
    const classes = new Set();
    const el = {
      id,
      tagName: tag.toUpperCase(),
      value: "",
      innerHTML: "",
      textContent: "",
      hidden: false,
      disabled: false,
      selectedIndex: 0,
      max: 160,
      style: {},
      dataset: {},
      children: [],
      firstElementChild: null,
      clientHeight: 200,
      offsetWidth: 100,
      offsetHeight: 30,
      scrollWidth: 400,
      scrollHeight: 300,
      scrollTop: 0,
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)) : (f ? (classes.add(c), true) : (classes.delete(c), false))),
        contains: (c) => classes.has(c),
      },
      querySelectorAll: () => [],
      querySelector: () => null,
      closest: () => null,
      setAttribute: () => {},
      insertAdjacentHTML: () => {},
      scrollIntoView: () => {},
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 30, width: 100, height: 30 }),
      appendChild: (c) => { el.children.push(c); return c; },
      remove: () => {},
      click: () => { if (el.onclick) el.onclick({ target: el }); },
      addEventListener: () => {},
      animate: () => {},
    };
    if (id) els.set(id, el);
    return el;
  }

  let currentHash = hash;
  const history = {
    replaceState: (_s, _t, url) => { currentHash = url.includes("#") ? url.slice(url.indexOf("#")) : ""; },
  };
  const location = {
    get hash() { return currentHash; },
    set hash(v) { currentHash = v; },
    pathname: "/test.html",
    search: "",
    protocol: "file:",
    href: "",
  };
  const localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  };
  const document = {
    documentElement: { dataset: {}, style: {} },
    head: makeEl("head"),
    body: makeEl("body"),
    activeElement: null,
    getElementById: (id) => els.get(id) || makeEl(id),
    querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? makeEl("themeColor", "meta") : null),
    querySelectorAll: () => [],
    createElement: (tag) => makeEl(null, tag),
    addEventListener: () => {},
  };
  const windowObj = { addEventListener: () => {}, innerHeight: 800, scrollBy: () => {} };
  const cryptoObj = {
    getRandomValues: (arr) => {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 0xffffffff);
      return arr;
    },
  };
  const wakeStats = { requests: 0, releases: 0 };
  const navigatorObj = { vibrate: () => false };
  if (wakeLock) {
    navigatorObj.wakeLock = {
      request: async (kind) => {
        assert.strictEqual(kind, "screen");
        wakeStats.requests++;
        return { addEventListener: () => {}, release: async () => { wakeStats.releases++; } };
      },
    };
  }

  return {
    els,
    el: (id) => els.get(id) || makeEl(id),
    store,
    location,
    wakeStats,
    evalHtml(file, extraReturn = "") {
      const html = read(file);
      const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
      const ret = extraReturn ? `\nreturn (${extraReturn});` : "";
      const fn = new Function(
        "window", "document", "localStorage", "location", "history", "navigator", "crypto", "confirm", "prompt", "alert",
        script + ret
      );
      return fn(
        windowObj, document, localStorage, location, history, navigatorObj, cryptoObj,
        () => confirmRes, () => promptRes, () => {}
      );
    },
  };
}

async function main() {
  // 1. Validate manifest, service worker, and all HTML script syntax
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.strictEqual(manifest.name, "Pocket tools");
  assert.strictEqual(manifest.icons.length, 4);
  new Function(read("sw.js"));

  for (const f of ["index.html", "scoreboard.html", "snooker.html", "matchmaker.html", "groups.html", "menu-poster.html"]) {
    const html = read(f);
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert(scripts.length >= 1, `${f} should contain script`);
    scripts.forEach((s) => new Function(s));
    assert(html.includes("manifest.webmanifest"), `${f} should link manifest.webmanifest`);
  }
  console.log("Syntax & PWA assets OK");

  // 2. Matchmaker tests
  const envMM = makeEnv();
  envMM.el("teams").value = "3";
  envMM.el("legs").value = "1";
  envMM.el("pWin").value = "3";
  envMM.el("pDraw").value = "1";
  const mm = envMM.evalHtml(
    "matchmaker.html",
    "{ match, setMode, setSpeed, createLeague, createKO, createSeededKO, seededDraw, entryNames, names, rawNames, offSet, standings, tapKO, koText, leagueText, colOf, initials, openMatchSheet, buildPages, koCards, leagueCards, state: () => ({ mode, last, league, ko }) }"
  );

  mm.setSpeed("instant");
  envMM.el("names").value = "alex\npriya\nsam\nrahul\nbob";
  mm.setMode("pairs");
  await mm.match();
  assert.strictEqual(mm.state().last.filter((g) => !g.bye).length, 2);
  assert.strictEqual(envMM.el("nextAct").hidden, false);

  // Check-in toggle out
  mm.offSet.add("bob");
  assert.deepStrictEqual(mm.names(), ["alex", "priya", "sam", "rahul"]);
  await mm.match();
  const pairsRound1 = mm.entryNames();
  assert.strictEqual(pairsRound1.length, 2);

  // Repeat-partner avoidance across back-to-back 4-player draws
  await mm.match();
  const pairsRound2 = mm.entryNames();
  const norm = (s) => s.split(" & ").sort().join("|");
  const overlap = pairsRound2.map(norm).filter((p) => pairsRound1.map(norm).includes(p));
  assert.strictEqual(overlap.length, 0, "4-player pair draw should avoid repeating round 1 pairs");

  // Pairs -> League
  await mm.createLeague(pairsRound2);
  assert.strictEqual(mm.state().mode, "league");
  assert.deepStrictEqual(mm.state().league.entries, pairsRound2);
  {
    const lg = mm.state().league, m0 = lg.rounds.flat().find((m) => !m.bye);
    assert.strictEqual(mm.buildPages({ table: true, fixtures: true, grid: true, cards: true }, "results").length, 4, "table, fixtures, grid and one page of cards");
    m0.sh = "5"; m0.sa = "2";
    const pages = mm.buildPages({ table: true, fixtures: true, grid: true, cards: true }, "results");
    assert.strictEqual(pages.length, 3, "no cards page once every match is played");
    assert(pages[1].includes(">5</span>") && pages[2].includes("5–2") && pages[2].includes("2–5"), "results show in fixtures and mirrored in the grid");
    assert.strictEqual(mm.leagueCards(false).length, lg.rounds.flat().filter((m) => !m.bye).length - 1);
    assert(!mm.buildPages({ fixtures: true }, "blank")[0].includes(">5</span>"), "blank fixtures have empty boxes");
    m0.sh = ""; m0.sa = "";
  }

  // Teams with Extras join
  mm.offSet.clear();
  envMM.el("names").value = "p1\np2\np3\np4\np5\np6\np7";
  envMM.el("teams").value = "3";
  envMM.el("teamExtra").value = "join";
  mm.setMode("teams");
  await mm.match();
  const teamsLast = mm.state().last;
  assert.strictEqual(teamsLast.length, 3);
  assert.deepStrictEqual(teamsLast.map((g) => g.members.length), [3, 2, 2]);
  assert.strictEqual(teamsLast.some((g) => g.bye), false);

  // Seeded KO order for 4 seeds: 1v4, 2v3
  const seeded = mm.seededDraw(["Seed1", "Seed2", "Seed3", "Seed4"]);
  assert.deepStrictEqual(seeded.r1, ["Seed1", "Seed4", "Seed2", "Seed3"]);
  mm.createSeededKO(["Seed1", "Seed2", "Seed3", "Seed4"]);
  assert.strictEqual(mm.state().mode, "knockout");

  // Knockout score entry & export
  mm.openMatchSheet({ type: "ko", r: 0, m: 0, a: "Seed1", b: "Seed4" });
  envMM.el("msScA").value = "3";
  envMM.el("msScB").value = "1";
  envMM.el("msSave").onclick();
  assert.strictEqual(mm.state().ko.win["0-0"], 0);
  assert(mm.koText().includes("Seed1 vs Seed4 (3–1) → Seed1"));

  // Print pages: bracket shows the score, blank mode hides it; match cards only for matches still to play
  const koPages = mm.buildPages({ bracket: true, cards: true }, "results");
  assert(koPages[0].includes("<svg") && koPages[0].includes("Seed1") && koPages[0].includes(">3</text>"), "bracket page should show names and scores");
  assert(!mm.buildPages({ bracket: true }, "blank")[0].includes(">3</text>"), "blank bracket should not show scores");
  assert.strictEqual(mm.koCards(false).length, 1, "only Seed2 vs Seed3 is still to play");
  assert.strictEqual(mm.koCards(true).length, 2, "blank cards cover every first-round match");

  // Import from Group Builder
  const impStore = { "mm-speed": "instant", "mm-import": JSON.stringify({ mode: "knockout", entries: ["Red (A, B)", "Blue (C, D)", "Green (E, F)"] }) };
  const impEnv = makeEnv({ hash: "#import=knockout", store: impStore });
  impEnv.evalHtml("matchmaker.html");
  const importedKO = JSON.parse(impStore["mm-ko"]);
  assert.deepStrictEqual(importedKO.entries, ["Red (A, B)", "Blue (C, D)", "Green (E, F)"]);
  assert.strictEqual(impEnv.location.hash, "");
  console.log("Matchmaker tests OK");

  // 3. Group Builder tests
  const koWinner = { size: 2, r1: ["Red (Alex, Bea)", "Blue (Chris, Dev)"], win: { "0-0": 0 } };
  const envG = makeEnv({ store: { "mm-ko": JSON.stringify(koWinner) } });
  const g = envG.evalHtml("groups.html", "{ balance, ruleViolations, addFromText, build, sendToMatchmaker, S, detectMatchmakerWinners }");
  envG.els.get("add").value = "Alex 8, Bea 4, Chris 6, Dev 6";
  g.addFromText();
  assert.strictEqual(g.S.people.length, 4);

  g.S.rules = [{ a: "Alex", b: "Bea", type: "same" }];
  const opts = g.balance(g.S.people, [2, 2]);
  assert(opts.length >= 1);
  assert.strictEqual(opts[0][2], 0, "Together rule should be satisfied with 0 violations");
  const grp0 = opts[0][1][0].map((p) => p.n);
  assert.strictEqual(grp0.includes("Alex"), grp0.includes("Bea"));

  const optsApart = g.balance(g.S.people, [2, 2], [{ a: "Alex", b: "Bea", type: "apart" }]);
  assert.strictEqual(optsApart[0][2], 0);
  const g0 = optsApart[0][1][0].map((p) => p.n);
  assert.notStrictEqual(g0.includes("Alex"), g0.includes("Bea"));

  g.S.speed = "instant";
  g.build();
  g.sendToMatchmaker("league");
  const exported = JSON.parse(envG.store["mm-import"]);
  assert.strictEqual(exported.mode, "league");
  assert.strictEqual(exported.entries.length, 2);

  const winInfo = g.detectMatchmakerWinners();
  assert(winInfo && winInfo.winners.map((p) => p.n).sort().join(",") === "Alex,Bea");
  console.log("Group Builder tests OK");

  // 4. Scoreboard tests
  const envSB = makeEnv({ hash: "#p1=Sam&p2=Priya&max=21&theme=midnight", wakeLock: true });
  const sb = envSB.evalHtml("scoreboard.html", "{ S, applyMax, applyStep }");
  assert.deepStrictEqual(sb.S.names, ["Sam", "Priya"]);
  assert.strictEqual(sb.S.max, 21);
  assert.strictEqual(sb.S.theme, "midnight");
  assert.strictEqual(envSB.location.hash, "");
  sb.S.score = [19, 15];
  sb.applyMax(11);
  assert.deepStrictEqual(sb.S.score, [11, 11]);
  sb.applyStep(5);
  assert.strictEqual(sb.S.step, 5);
  await Promise.resolve();
  assert.strictEqual(envSB.wakeStats.requests, 1);
  assert.strictEqual(envSB.el("wakeBtn").classList.contains("on"), true);
  envSB.el("wakeBtn").onclick();
  await Promise.resolve();
  assert.strictEqual(envSB.wakeStats.releases, 1);
  assert.strictEqual(envSB.store["board-wake"], "0");
  assert.strictEqual(envSB.el("wakeBtn").classList.contains("on"), false);
  console.log("Scoreboard tests OK");

  // 5. Snooker tests
  const envSnk = makeEnv({ hash: "#p1=Ronnie&p2=Judd", wakeLock: true });
  const snk = envSnk.evalHtml("snooker.html", "{ pot, foul, finishFrame, getS: () => S }");
  assert.deepStrictEqual(snk.getS().names, ["Ronnie", "Judd"]);
  assert.strictEqual(envSnk.location.hash, "");
  snk.pot(1);
  snk.pot(7);
  assert.strictEqual(snk.getS().score[0], 8);
  assert.strictEqual(snk.getS().brk, 8);
  assert.strictEqual(snk.getS().reds, 14);

  snk.getS().score = [50, 50];
  snk.finishFrame();
  assert.strictEqual(snk.getS().respot, true);
  assert.strictEqual(snk.getS().next, 7);

  snk.pot(7);
  assert.strictEqual(snk.getS().over, true);
  assert.strictEqual(snk.getS().frames[0], 1);
  assert.deepStrictEqual(snk.getS().fhist, [{ s0: 57, s1: 50, w: 0 }]);

  envSnk.els.get("undo").onclick();
  assert.strictEqual(snk.getS().over, false);
  assert.strictEqual(snk.getS().fhist.length, 0);
  await Promise.resolve();
  assert.strictEqual(envSnk.wakeStats.requests, 1);
  envSnk.el("wakeBtn").onclick();
  await Promise.resolve();
  assert.strictEqual(envSnk.wakeStats.releases, 1);
  assert.strictEqual(envSnk.store["snk-wake"], "0");
  console.log("Snooker tests OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
