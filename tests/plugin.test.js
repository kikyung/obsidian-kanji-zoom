/*
 * Engine-agnostic test suite for the built main.js.
 * Runs under Node (CI) or macOS JavaScriptCore (osascript -l JavaScript).
 * tools/test.py prepends: __SRC__ (built main.js), __SAMPLES__ ({ko, en}).
 * Keep to plain ES2017 and no Node/DOM APIs so both engines can run it.
 */

var __results = { pass: 0, fail: 0, lines: [] };

function out(line) {
  __results.lines.push(line);
}

function test(name, fn) {
  try {
    fn();
    __results.pass++;
    out("  ok   " + name);
  } catch (e) {
    __results.fail++;
    out("  FAIL " + name + "\n       " + (e && e.message ? e.message : String(e)));
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || "assertion failed");
}

function eq(actual, expected, msg) {
  var a = JSON.stringify(actual);
  var b = JSON.stringify(expected);
  if (a !== b) throw new Error((msg ? msg + ": " : "") + "expected " + b + ", got " + a);
}

/* ---------------- minimal fakes ---------------- */

/**
 * Synchronous Promise stand-in. JavaScriptCore via osascript never drains the
 * microtask queue before the script ends, so main.js gets this instead.
 */
function SyncPromise(executor) {
  var self = this;
  self.state = "pending";
  self.waiting = [];
  function settle(state, v) {
    if (self.state !== "pending") return;
    self.state = state;
    self.value = v;
    self.waiting.forEach(function (f) { f(); });
  }
  function reject(e) { settle("rejected", e); }
  function resolve(v) {
    if (v && typeof v.then === "function") v.then(resolve, reject);
    else settle("fulfilled", v);
  }
  try { executor(resolve, reject); } catch (e) { reject(e); }
}
SyncPromise.prototype.then = function (ok, bad) {
  var self = this;
  return new SyncPromise(function (resolve, reject) {
    function go() {
      var f = self.state === "fulfilled" ? ok : bad;
      if (typeof f !== "function") return self.state === "fulfilled" ? resolve(self.value) : reject(self.value);
      try { resolve(f(self.value)); } catch (e) { reject(e); }
    }
    if (self.state === "pending") self.waiting.push(go);
    else go();
  });
};
SyncPromise.prototype.catch = function (bad) { return this.then(undefined, bad); };
SyncPromise.resolve = function (v) { return new SyncPromise(function (res) { res(v); }); };
SyncPromise.reject = function (e) { return new SyncPromise(function (_, rej) { rej(e); }); };

function FakeEl(name) {
  this.name = name;
  this.parentElement = null;
  this.children = [];
  this.classes = [];
}
FakeEl.prototype._detach = function () {
  if (!this.parentElement) return;
  var sib = this.parentElement.children;
  sib.splice(sib.indexOf(this), 1);
  this.parentElement = null;
};
FakeEl.prototype.appendChild = function (c) {
  c._detach();
  c.parentElement = this;
  this.children.push(c);
  return c;
};
FakeEl.prototype.prepend = function (c) {
  c._detach();
  c.parentElement = this;
  this.children.unshift(c);
};
FakeEl.prototype.insertBefore = function (c, ref) {
  c._detach();
  c.parentElement = this;
  var i = this.children.indexOf(ref);
  if (i < 0) this.children.push(c);
  else this.children.splice(i, 0, c);
  return c;
};
FakeEl.prototype.addClass = function (c) {
  this.classes.push(c);
};
FakeEl.prototype.remove = function () {
  this._detach();
};
Object.defineProperty(FakeEl.prototype, "nextElementSibling", {
  get: function () {
    if (!this.parentElement) return null;
    var sib = this.parentElement.children;
    return sib[sib.indexOf(this) + 1] || null;
  },
});
Object.defineProperty(FakeEl.prototype, "isConnected", {
  get: function () {
    return !!this.parentElement;
  },
});

function names(el) {
  return el.children.map(function (c) {
    return c.name;
  });
}

/** A header action bar like Obsidian's: [other plugin, mode toggle, more options] */
function makeView(MarkdownView, withModeRef) {
  var view = new MarkdownView();
  view.file = { path: "note.md", basename: "note" };
  view.actionsEl = new FakeEl("actions");
  view.actionsEl.appendChild(new FakeEl("other"));
  var mode = view.actionsEl.appendChild(new FakeEl("mode"));
  view.actionsEl.appendChild(new FakeEl("more"));
  if (withModeRef) view.modeButtonEl = mode;
  return view;
}

function makeObsidian(opts) {
  var calls = { ribbon: [], commands: [], postProcessors: 0, settingTabs: 0, events: 0, saved: [] };
  function Base(app) {
    this.app = app;
  }
  class Plugin extends Base {
    loadData() {
      return SyncPromise.resolve(opts.saved || null);
    }
    saveData(d) {
      calls.saved.push(JSON.parse(JSON.stringify(d)));
      return SyncPromise.resolve();
    }
    addRibbonIcon(icon, title) {
      calls.ribbon.push(title);
    }
    addCommand(c) {
      calls.commands.push(c);
    }
    registerEvent() {
      calls.events++;
    }
    registerMarkdownPostProcessor() {
      calls.postProcessors++;
    }
    addSettingTab() {
      calls.settingTabs++;
    }
    registerView(type) {
      calls.views = (calls.views || []).concat(type);
    }
  }
  class MarkdownView {
    addAction(icon, title) {
      var el = new FakeEl("jpv:" + title);
      this.actionsEl.prepend(el); // Obsidian inserts new actions at the front
      return el;
    }
  }
  class Modal extends Base {
    close() {
      if (this.onDetach) this.onDetach(); // Obsidian removes the element before onClose
    }
  }
  class Scope {
    constructor(parent) {
      this.parent = parent;
      this.keys = [];
    }
    register(mods, key, func) {
      this.keys.push({ mods: mods, key: key, func: func });
    }
  }
  var mod = {
    Scope: Scope,
    Plugin: Plugin,
    Modal: Modal,
    ItemView: Base,
    MarkdownView: MarkdownView,
    MarkdownRenderer: {},
    Component: Base,
    PluginSettingTab: Base,
    Setting: Base,
    Notice: Base,
    moment: { locale: function () { return opts.momentLocale || "en"; } },
  };
  if (opts.language !== undefined) mod.getLanguage = function () { return opts.language; };
  return { mod: mod, calls: calls };
}

function load(opts) {
  opts = opts || {};
  var ob = makeObsidian(opts);
  var module = { exports: {} };
  var requireFn = function (name) {
    // Plugins that run on mobile must not pull in Node/Electron modules.
    if (name !== "obsidian") throw new Error("unexpected require('" + name + "')");
    return ob.mod;
  };
  var win = {
    innerWidth: opts.width || 1280,
    innerHeight: 800,
    localStorage: {
      getItem: function (k) {
        if (opts.onStorage) opts.onStorage(k);
        return null;
      },
    },
    setTimeout: function (f) { if (opts.onTimer) opts.onTimer(f); return 1; },
    clearTimeout: function () {},
    open: function () {},
  };
  // Expected failures are logged with console.error; keep the test output clean.
  var quiet = { log: function () {}, warn: function () {}, error: function () {} };
  new Function("module", "exports", "require", "window", "Promise", "clearTimeout", "console", __SRC__)(
    module, module.exports, requireFn, win, SyncPromise, function () {}, quiet
  );
  return { Plugin: module.exports, t: module.exports.__test, ob: ob };
}

/* ---------------- tests ---------------- */

out("Module");
var base = load({ language: "ko" });
var t = base.t;

test("exports a plugin class with test hooks", function () {
  assert(typeof base.Plugin === "function", "module.exports is not a class");
  assert(t && typeof t.buildNoteDictionary === "function", "__test exports missing");
});

test("embedded kanji dictionary is present", function () {
  var K = t.EMBEDDED_KANJI;
  assert(K && typeof K === "object", "EMBEDDED_KANJI not embedded (run tools/build.py)");
  var n = Object.keys(K).length;
  assert(n > 2500, "only " + n + " kanji");
  var e = K["参"];
  assert(e.on.indexOf("サン") >= 0 && e.ko.indexOf("참") >= 0 && e.m.length > 0, "参 entry incomplete");
});

test("ko and en UI strings have the same keys", function () {
  var ko = Object.keys(t.STRINGS.ko).sort();
  var en = Object.keys(t.STRINGS.en).sort();
  eq(ko, en);
});

out("Furigana tokenizer");

test("half-width parens", function () {
  eq(t.tokenizeReadings("参加(さんか)します"), [
    { type: "ruby", base: "参加", rt: "さんか" },
    { type: "text", value: "します" },
  ]);
});

test("full-width parens and okurigana after the reading", function () {
  eq(t.tokenizeReadings("申込（もうしこ）み"), [
    { type: "ruby", base: "申込", rt: "もうしこ" },
    { type: "text", value: "み" },
  ]);
});

test("English text in parens is left alone", function () {
  eq(t.tokenizeReadings("無料(free)"), [{ type: "text", value: "無料(free)" }]);
});

test("several readings in one sentence", function () {
  var segs = t.tokenizeReadings("年齢(ねんれい)を問(と)わず、誰(だれ)でも");
  eq(
    segs.map(function (s) { return s.type === "ruby" ? s.base + "=" + s.rt : s.value; }),
    ["年齢=ねんれい", "を", "問=と", "わず、", "誰=だれ", "でも"]
  );
});

out("Note dictionary");

function find(dict, word) {
  return dict.entries.filter(function (e) { return e.word === word; })[0];
}

test("Korean note: vocabulary table", function () {
  var d = t.buildNoteDictionary(__SAMPLES__.ko);
  var e = find(d, "参加");
  assert(e, "参加 missing");
  eq([e.reading, e.pos, e.meaning, e.source], ["さんか", "명사·동사", "참가(하다)", "table"]);
  assert(find(d, "申込み"), "申込み (okurigana in table cell) missing");
});

test("Korean note: grammar heading", function () {
  var e = find(t.buildNoteDictionary(__SAMPLES__.ko), "を問わず");
  assert(e, "grammar entry missing");
  eq([e.reading, e.source], ["をとわず", "grammar"]);
  assert(e.meaning.indexOf("따지지") >= 0, "meaning: " + e.meaning);
});

test("English note: vocabulary table", function () {
  var e = find(t.buildNoteDictionary(__SAMPLES__.en), "交渉");
  assert(e, "交渉 missing");
  eq([e.reading, e.pos, e.meaning], ["こうしょう", "noun / suru-verb", "negotiation"]);
});

test("English note: grammar heading", function () {
  var e = find(t.buildNoteDictionary(__SAMPLES__.en), "ざるを得ない");
  assert(e, "grammar entry missing");
  eq(e.reading, "ざるをえない");
  assert(e.meaning.indexOf("cannot help but") === 0, "meaning: " + e.meaning);
});

test("frontmatter tags are not parsed as words", function () {
  var d = t.buildNoteDictionary(__SAMPLES__.ko);
  assert(!d.entries.some(function (e) { return /Learning|Resource/.test(e.word); }));
});

test("sliceSection stops at the next heading of the same level", function () {
  var md = "# T\n## A\na\n### A1\nx\n## B\nb";
  eq(t.sliceSection(md, 1), "## A\na\n### A1\nx");
  eq(t.sliceSection(md, 5), "## B\nb");
});

out("Language");

test("Korean Obsidian: Korean UI, Korean reading on, English meanings", function () {
  var k = load({ language: "ko" }).t;
  eq(k.UI_LANG, "ko");
  eq(k.showKoreanOf(k.DEFAULT_SETTINGS), true);
  eq(k.meaningLangOf(k.DEFAULT_SETTINGS), "en");
});

test("English Obsidian: English UI, Korean reading off", function () {
  var e = load({ language: "en" }).t;
  eq(e.UI_LANG, "en");
  eq(e.showKoreanOf(e.DEFAULT_SETTINGS), false);
});

test("getLanguage() wins over a stale moment locale", function () {
  eq(load({ language: "ko", momentLocale: "en" }).t.UI_LANG, "ko");
});

test("falls back to the moment locale when getLanguage() is missing", function () {
  eq(load({ momentLocale: "ko" }).t.UI_LANG, "ko");
});

test("never reads localStorage (community directory flags it)", function () {
  var touched = [];
  load({ language: "ko", onStorage: function (k) { touched.push(k); } });
  load({ momentLocale: "ko", onStorage: function (k) { touched.push(k); } }); // no getLanguage()
  eq(touched, []);
});

test("French Obsidian: French meanings automatically", function () {
  var f = load({ language: "fr" }).t;
  var m = f.meaningsOf(f.EMBEDDED_KANJI["参"], f.meaningLangOf(f.DEFAULT_SETTINGS));
  eq(m.lang, "fr");
  assert(m.list.length > 0);
});

test("missing translation falls back to English", function () {
  var K = t.EMBEDDED_KANJI;
  var k = Object.keys(K).filter(function (c) { return !K[c].m_pt && K[c].m.length; })[0];
  assert(k, "no kanji without Portuguese meaning");
  eq(t.meaningsOf(K[k], "pt").lang, "en");
});

test("explicit Korean-reading setting overrides the default", function () {
  var s = { showKorean: false };
  eq(t.showKoreanOf(s), false);
  var e = load({ language: "en" }).t;
  eq(e.showKoreanOf({ showKorean: true }), true);
});

out("Plugin lifecycle");

function boot(opts, withModeRef) {
  var L = load(opts);
  var view = makeView(L.ob.mod.MarkdownView, withModeRef);
  var app = {
    workspace: {
      onLayoutReady: function (f) { f(); },
      on: function () { return {}; },
      iterateAllLeaves: function (f) { f({ view: view }); f({ view: {} }); },
      getActiveFile: function () { return null; },
    },
    vault: {
      adapter: {
        exists: function () { return SyncPromise.resolve(opts.dataText !== undefined); },
        read: function () { return SyncPromise.resolve(opts.dataText); },
      },
    },
  };
  var plugin = new L.Plugin(app, { id: "kanji-zoom", dir: ".obsidian/plugins/kanji-zoom" });
  plugin.manifest = { dir: ".obsidian/plugins/kanji-zoom" };
  var ret = plugin.onload();
  return { plugin: plugin, view: view, calls: L.ob.calls, ret: ret };
}

test("onload registers ribbon, command, post-processor and settings tab synchronously", function () {
  var b = boot({ language: "ko" });
  eq(b.calls.ribbon.length, 1);
  eq(b.calls.commands[0].id, "open-viewer");
  assert(!b.calls.commands[0].hotkeys, "plugins must not ship default hotkeys");
  eq(b.calls.postProcessors, 1);
  eq(b.calls.settingTabs, 1);
  assert(b.plugin.settings.fontSize === 32, "defaults not applied");
});

test("header button sits directly left of the reading/edit toggle", function () {
  var b = boot({ language: "ko" });
  eq(names(b.view.actionsEl), ["other", "jpv:한자 확대 보기 (Kanji Zoom)", "mode", "more"]);
});

test("uses modeButtonEl when Obsidian exposes it", function () {
  var b = boot({ language: "en" }, true);
  eq(names(b.view.actionsEl), ["other", "jpv:Open Kanji Zoom", "mode", "more"]);
});

test("adding actions again does not duplicate the button", function () {
  var b = boot({ language: "en" });
  b.plugin.addActions();
  b.plugin.addActions();
  eq(b.view.actionsEl.children.length, 4);
});

test("onunload removes the header button", function () {
  var b = boot({ language: "en" });
  b.plugin.onunload();
  eq(names(b.view.actionsEl), ["other", "mode", "more"]);
});

out("Kanji popup");

/** Obsidian-style element helpers (createDiv/createSpan/empty) that record text. */
function PopEl(cls, text) {
  this.cls = cls || "";
  this.text = text || "";
  this.kids = [];
}
PopEl.prototype._make = function (o) {
  var c = new PopEl(o && o.cls, o && o.text);
  c.attr = (o && o.attr) || {};
  this.kids.push(c);
  return c;
};
PopEl.prototype.createEl = function (tag, o) {
  var c = this._make(o);
  c.tag = tag;
  c.attr = (o && o.attr) || {};
  c.addEventListener = function (type, f) { c["on" + type] = f; };
  return c;
};
PopEl.prototype.createDiv = PopEl.prototype._make;
PopEl.prototype.createSpan = PopEl.prototype._make;
PopEl.prototype.empty = function () {
  this.kids = [];
};
PopEl.prototype.all = function () {
  var acc = [this];
  this.kids.forEach(function (k) { acc = acc.concat(k.all()); });
  return acc;
};
PopEl.prototype.byCls = function (cls) {
  return this.all().filter(function (e) { return e.cls.split(" ").indexOf(cls) >= 0; });
};
PopEl.prototype.texts = function () {
  return this.all().map(function (e) { return e.text; }).filter(Boolean);
};

function popup(language, kanji, sample) {
  var L = load({ language: language });
  var K = L.t.EMBEDDED_KANJI;
  var plugin = { app: {}, kanjiData: K, settings: Object.assign({}, L.t.DEFAULT_SETTINGS) };
  var modal = new L.t.JpViewerModal(plugin, null, sample, sample);
  var el = new PopEl("jpv-popup");
  modal.fillPopup(el, kanji, { closest: function () { return null; } });
  return el;
}

test("English popup: headline meanings, no duplicate meaning row for short lists", function () {
  var el = popup("en", "幅", __SAMPLES__.en);
  eq(el.byCls("jpv-pop-headline").map(function (e) { return e.text; }), ["hanging scroll, width"]);
  eq(el.byCls("jpv-pop-ko").length, 0, "Korean reading shown to English user");
  assert(el.texts().indexOf("Meaning (EN)") < 0, "duplicate Meaning row");
});

test("English popup: full meaning row when there are more than the headline shows", function () {
  var el = popup("en", "参", __SAMPLES__.en);
  assert(el.texts().indexOf("Meaning (EN)") >= 0, "missing Meaning row");
});

test("Korean popup: Korean reading on top and the note's words listed", function () {
  var el = popup("ko", "参", __SAMPLES__.ko);
  assert(el.byCls("jpv-pop-ko")[0].text.indexOf("참") >= 0, "Korean reading missing");
  var words = el.byCls("jpv-word-jp").map(function (e) { return e.text; });
  eq(words[0], "参加", "first note word");
  assert(el.texts().indexOf("참가(하다)") >= 0, "table meaning missing");
});

test("popup for a kanji outside the dictionary says so", function () {
  var el = popup("en", "𠮷", "");
  assert(el.texts().indexOf("Not in the kanji dictionary.") >= 0);
});

test("popup marks its Japanese as Japanese, so kanji get Japanese letterforms", function () {
  var el = popup("ko", "参", __SAMPLES__.ko);
  ["jpv-pop-char", "jpv-word-jp", "jpv-word-reading"].forEach(function (cls) {
    eq(el.byCls(cls)[0].attr.lang, "ja", cls);
  });
  var on = el.all().filter(function (e) { return e.text === "サン、シン"; })[0];
  eq(on.attr.lang, "ja", "on reading");
  eq(el.byCls("jpv-pop-ko")[0].attr.lang, undefined, "Korean reading");
});

out("The word being read");

/** Rendered-note stand-in: dom("p", "を", ruby("問", "と"), "わず") */
function dom(name) {
  var n = { nodeType: 1, nodeName: name.toUpperCase(), childNodes: [], parentElement: null };
  Object.defineProperty(n, "textContent", {
    get: function () { return n.childNodes.map(function (c) { return c.nodeType === 3 ? c.nodeValue : c.textContent; }).join(""); },
  });
  n.closest = function (sel) {
    var names = sel.toUpperCase().split(/,\s*/);
    for (var e = n; e; e = e.parentElement) if (names.indexOf(e.nodeName) >= 0) return e;
    return null;
  };
  Array.prototype.slice.call(arguments, 1).forEach(function (c) {
    if (typeof c === "string") c = { nodeType: 3, nodeName: "#text", nodeValue: c };
    else c.parentElement = n;
    n.childNodes.push(c);
  });
  return n;
}
/** The structure transformTextNode builds */
function ruby(base, rt) {
  return dom("ruby", dom("span", base), dom("rp", "("), dom("rt", rt), dom("rp", ")"));
}
function wordAt(md, target) {
  var w = t.wordAt(t.buildNoteDictionary(md).entries, target);
  return [w.word, w.reading, w.meaning || ""];
}
var VOCAB = "| 단어 | 읽기 | 뜻 |\n|---|---|---|\n";

test("the longest note word around the tapped kanji wins, okurigana included", function () {
  var r = ruby("申込", "もうしこ");
  dom("p", r, "みは", ruby("今日", "きょう"), "までです。");
  eq(wordAt(VOCAB + "| 申込み | もうしこみ | 신청 |\n| 申込 | もうしこ | 짧은 것 |", r), ["申込み", "もうしこみ", "신청"]);
  var q = ruby("問", "と");
  dom("li", ruby("年齢", "ねんれい"), "を", q, "わず、");
  eq(wordAt("## 문법: ～を問(と)わず — ~을 따지지 않고", q), ["を問わず", "をとわず", "~을 따지지 않고"]);
});

test("a word written the same but read differently does not lend its meaning", function () {
  var r = ruby("辛", "から");
  dom("p", r, "い料理");
  var md = VOCAB + "| 辛い | つらい | 괴롭다 |";
  eq(wordAt(md, r), ["辛", "から", ""]);
  eq(wordAt(md + "\n| 辛い | からい | 맵다 |", r), ["辛い", "からい", "맵다"]);
});

test("readings that are missing or not kana are matched by spelling, shown as in the text", function () {
  var r = ruby("参加", "さんか");
  dom("td", r, "します");
  ["sanka", "さんか / サンカ", ""].forEach(function (reading) {
    eq(wordAt(VOCAB + "| 参加 | " + reading + " | 참가 |", r), ["参加", "さんか", "참가"], reading);
  });
});

test("a kanji whose reading is unknown blocks a match by reading", function () {
  var r = ruby("参加", "さんか");
  dom("p", r, "者");
  eq(wordAt(VOCAB + "| 参加者 | さんかしゃ | 참가자 |", r), ["参加", "さんか", ""]);
});

test("the match must cover the tapped word, not another place in the block", function () {
  var second = ruby("加", "か");
  dom("p", ruby("参加", "さんか"), "と", second);
  eq(wordAt(VOCAB + "| 参加 | さんか | 참가 |", second), ["加", "か", ""]);
});

test("words do not join across line breaks or list items", function () {
  var r = ruby("申込", "もうしこ");
  dom("p", r, dom("br"), "み");
  var md = VOCAB + "| 申込み | もうしこみ | 신청 |";
  eq(wordAt(md, r)[2], "");
  var r2 = ruby("申込", "もうしこ");
  dom("li", r2, dom("ul", dom("li", "み")));
  eq(wordAt(md, r2)[2], "");
});

test("hand-written <ruby>, also outside a paragraph", function () {
  var r = dom("ruby", "取", dom("rt", "と"), "消", dom("rt", "けし"));
  dom("div", r);
  eq(wordAt(VOCAB + "| 取消 | とけし | 취소 |", r), ["取消", "とけし", "취소"]);
});

test("a kanji without a reading has no word line", function () {
  eq(t.wordAt([], null), null);
});

function popupFor(target, k, md, d) {
  var L = load({ language: "ko" });
  var plugin = { app: {}, kanjiData: L.t.EMBEDDED_KANJI, store: d && d.store, settings: Object.assign({}, L.t.DEFAULT_SETTINGS) };
  var modal = new L.t.JpViewerModal(plugin, null, md, md);
  var el = new PopEl("jpv-popup");
  modal.fillPopup(el, k, { closest: function () { return target; } });
  return el;
}

test("popup order: word and its meaning, kanji, other words, then the study buttons", function () {
  var r = ruby("申込", "もうしこ");
  dom("p", r, "みは");
  var el = popupFor(r, "申", __SAMPLES__.ko, study(null));
  var order = ["jpv-pop-word", "jpv-pop-head", "jpv-pop-section", "jpv-pop-study"];
  eq(el.all().map(function (e) { return e.cls; }).filter(function (c) { return order.indexOf(c) >= 0; }), order);
  var top = el.byCls("jpv-pop-word")[0];
  eq([top.byCls("jpv-word-jp")[0].text, top.byCls("jpv-word-reading")[0].text, top.byCls("jpv-word-mean")[0].text],
    ["申込み", "もうしこみ", "신청"]);
});

test("the bracketed part of the word on top is not listed as another word", function () {
  var r = ruby("申込", "もうしこ");
  dom("p", r, "みは");
  var el = popupFor(r, "申", VOCAB + "| 申込(もうしこ)み | もうしこみ | 신청 |\n| 申請 | しんせい | 신청서 |");
  eq(el.byCls("jpv-pop-section")[0].byCls("jpv-word-jp").map(function (e) { return e.text; }), ["申請"]);
});

test("grammar from headings is labelled in the interface language", function () {
  var r = ruby("問", "と");
  dom("p", "を", r, "わず");
  eq(popupFor(r, "問", __SAMPLES__.ko).byCls("jpv-word-pos")[0].text, "문법");
});

test("popup lists at most three other words, never the one on top", function () {
  var r = ruby("参加", "さんか");
  dom("p", r, "します");
  var md = VOCAB + ["参加|さんか|참가", "参考|さんこう|참고", "持参|じさん|지참", "参上|さんじょう|찾아뵘", "古参|こさん|고참"]
    .map(function (x) { return "|" + x + "|"; }).join("\n");
  var el = popupFor(r, "参", md);
  eq(el.byCls("jpv-pop-section")[0].byCls("jpv-word-jp").map(function (e) { return e.text; }), ["参考", "持参", "参上"]);
});

test("a word without a meaning in the note shows no meaning line, and is not repeated below", function () {
  var r = ruby("昼夜", "ちゅうや");
  dom("p", r, "を");
  var el = popupFor(r, "昼", "昼夜(ちゅうや)を");
  eq(el.byCls("jpv-word-jp").length, 1);
  eq(el.byCls("jpv-word-mean").length, 0);
  eq(el.byCls("jpv-pop-section").length, 0);
});

out("Popup pointer handling");

/** Kanji span inside a ruby (or alone), with the calls the viewer makes. */
function pointer(width) {
  var timers = [], log = [];
  var L = load({ width: width, onTimer: function (f) { timers.push(f); } });
  var modal = new L.t.JpViewerModal({ app: {}, settings: {} }, null, "", "");
  modal.showPopup = function (s) { log.push("show"); modal.activeSpan = s; };
  modal.hidePopup = function () { log.push("hide"); };
  modal.cancelHide = function () { log.push("keep"); };
  var parts = [];
  var rubyEl = { contains: function (x) { return parts.indexOf(x) >= 0; } };
  function part(isKanji) {
    var p = { closest: function (sel) { return sel === "ruby" ? rubyEl : isKanji ? p : null; } };
    parts.push(p);
    return p;
  }
  var outside = { closest: function () { return null; } };
  return {
    modal: modal, kanji: part(true), furigana: part(false), outside: outside,
    /** what happened, with any timers run */
    did: function () { timers.splice(0).forEach(function (f) { f(); }); return log.splice(0); },
  };
}

test("moving from the kanji over its furigana to the popup keeps the popup open", function () {
  var p = pointer(1280);
  p.modal.onOver(p.kanji);
  eq(p.did(), ["keep", "show"]);
  p.modal.onOut(p.kanji, p.furigana);
  eq(p.did(), [], "still inside the word");
  p.modal.onOver(p.furigana);
  eq(p.did(), ["keep"], "coming back from the popup");
  p.modal.onOut(p.furigana, p.outside);
  eq(p.did(), ["hide"]);
  p.modal.onOut(p.kanji, null);
  eq(p.did(), ["hide"], "pointer left the window");
});

test("furigana of another word neither opens nor keeps a popup", function () {
  var p = pointer(1280);
  p.modal.onOver(p.furigana);
  eq(p.did(), []);
});

test("scrolling closes the popup, but not the sheet on a narrow screen", function () {
  var wide = pointer(601), narrow = pointer(600);
  wide.modal.onScroll();
  narrow.modal.onScroll();
  eq([wide.did(), narrow.did()], [["hide"], []]);
});

test("a scroll event that leaves the word in place does not close the popup", function () {
  var p = pointer(1280), top = 300;
  p.modal.activeSpan = { getBoundingClientRect: function () { return { top: top }; } };
  p.modal.placedTop = 300;
  p.modal.onScroll(); // the browser corrected the scroll position after a layout change
  eq(p.did(), []);
  top = 295;
  p.modal.onScroll();
  eq(p.did(), ["hide"]);
});

test("the sheet opens by tap only and does not close when the pointer leaves", function () {
  var p = pointer(600);
  p.modal.onOver(p.kanji);
  p.modal.onOut(p.kanji, p.outside);
  p.modal.scheduleHide();
  eq(p.did(), []);
});

out("Popup position");

function place(over) {
  return t.popupPlace(Object.assign({ mid: 640, top: 500, bottom: 540, min: 44, vw: 1280, vh: 820, pw: 340, ph: 300 }, over));
}

test("above the word when there is room for 200px, clear of the toolbar", function () {
  eq(place({}), { x: 470, y: 192, max: 440 });
  eq(place({ top: 260, bottom: 300 }), { x: 470, y: 52, max: 200 }, "exactly 200px: shorter, scrolls inside");
});

test("below the word when there is less room above", function () {
  eq(place({ top: 259, bottom: 300 }), { x: 470, y: 308, max: 504 });
});

test("no 200px on either side: the larger one", function () {
  eq(place({ vh: 400, top: 200, bottom: 240 }), { x: 470, y: 248, max: 144 }, "below");
  eq(place({ vh: 400, top: 220, bottom: 300 }), { x: 470, y: 52, max: 160 }, "above");
});

test("stays inside the window at both edges", function () {
  eq([place({ mid: 10 }).x, place({ mid: 1275 }).x], [8, 932]);
});

out("Viewer font");

test("gothic by default and for data saved by 0.2.2; unknown values fall back to gothic", function () {
  eq(t.DEFAULT_SETTINGS.viewerFont, "gothic");
  eq([undefined, null, "gothic", "brush", "mincho"].map(function (v) { return t.viewerFontOf({ viewerFont: v }); }),
    ["gothic", "gothic", "gothic", "gothic", "mincho"]);
});

test("the font applies to the text and to an open popup, both ways", function () {
  var L = load({ language: "ko" });
  var plugin = { app: {}, settings: Object.assign({}, L.t.DEFAULT_SETTINGS, { viewerFont: "mincho" }) };
  var modal = new L.t.JpViewerModal(plugin, null, "", "");
  function el() {
    var on = {};
    return { on: on, toggleClass: function (c, v) { on[c] = v; } };
  }
  modal.bodyEl = el();
  modal.applyFont(); // no popup yet
  modal.popup = el();
  modal.applyFont();
  eq([modal.bodyEl.on["jpv-mincho"], modal.popup.on["jpv-mincho"]], [true, true]);
  plugin.settings.viewerFont = "gothic";
  modal.applyFont();
  eq([modal.bodyEl.on["jpv-mincho"], modal.popup.on["jpv-mincho"]], [false, false]);
});

out("Wheel zoom");

function wheel(events) {
  var acc = 0, total = 0;
  events.forEach(function (ev) {
    var r = t.wheelZoomStep(acc, ev[0], ev[1] || 0);
    acc = r.acc; total += r.steps;
  });
  return total;
}

test("mouse wheel up one notch zooms in, down zooms out", function () {
  eq(wheel([[-100]]), 2, "wheel up");
  eq(wheel([[100]]), -2, "wheel down");
});

test("small trackpad deltas add up instead of being lost", function () {
  eq(wheel([[-10], [-10], [-10], [-10]]), 0, "40px is under one step");
  eq(wheel([[-10], [-10], [-10], [-10], [-10]]), 1, "50px is one step");
});

test("reversing direction responds immediately", function () {
  eq(wheel([[-40], [60]]), -1, "leftover zoom-in does not cancel the zoom-out");
});

test("line-mode wheel deltas are scaled to pixels", function () {
  eq(wheel([[-3, 1]]), 0 + Math.floor(48 / 50), "3 lines = 48px");
  eq(wheel([[-4, 1]]), 1, "4 lines = 64px");
});

out("Study store");

/** A SettingsStore over a fake data.json. `disk.data` is the file, `disk.fail` breaks reading. */
function study(data, opts) {
  opts = opts || {};
  var disk = { data: data, writes: 0, notices: [], fail: !!opts.fail, time: 1000 };
  disk.store = new t.SettingsStore({
    settings: Object.assign({}, t.DEFAULT_SETTINGS),
    load: function () {
      if (opts.gate) return opts.gate;
      if (disk.fail) return SyncPromise.reject(new Error("bad json"));
      return SyncPromise.resolve(disk.data === null ? null : JSON.parse(JSON.stringify(disk.data)));
    },
    save: function (d) {
      if (disk.failWrite) return SyncPromise.reject(new Error("disk full"));
      disk.writes++;
      disk.data = JSON.parse(JSON.stringify(d));
      return SyncPromise.resolve();
    },
    notify: function (kind) { disk.notices.push(kind); },
    now: function () { return disk.time; },
  });
  disk.store.init();
  return disk;
}

function entry(status, updated) { return { status: status, added: 1, updated: updated }; }

test("first run (no file): starring a kanji is written at once", function () {
  var d = study(null);
  d.store.setStatus("料", "new");
  eq(d.data.study, { v: 1, kanji: { "料": { status: "new", added: 1000, updated: 1000 } } });
  eq(d.store.statusOf("料"), "new");
});

test("without any star, data.json gets no study key", function () {
  var d = study(null);
  d.store.save();
  assert(!("study" in d.data));
});

test("saved settings and stars are loaded", function () {
  var d = study({ fontSize: 40, study: { v: 1, kanji: { "料": entry("known", 5) } } });
  eq(d.store.settings.fontSize, 40);
  eq(d.store.statusOf("料"), "known");
  assert(!("study" in d.store.settings), "study leaked into settings");
});

test("unstarring keeps a tombstone and the first-added time", function () {
  var d = study({ study: { v: 1, kanji: { "料": entry("learning", 5) } } });
  d.store.setStatus("料", "removed");
  eq(d.store.statusOf("料"), null);
  eq(d.data.study.kanji["料"], { status: "removed", added: 1, updated: 1000 });
});

test("a change always beats the previous one, even with the clock behind", function () {
  var d = study({ study: { v: 1, kanji: { "料": entry("new", 9999) } } });
  d.store.setStatus("料", "known");
  eq(d.data.study.kanji["料"].updated, 10000);
});

test("unreadable data.json is never overwritten", function () {
  var d = study({ fontSize: 40 }, { fail: true });
  d.store.save();
  d.store.setStatus("料", "new");
  eq(d.writes, 0);
  eq(d.store.statusOf("料"), null);
  assert(d.notices.indexOf("loadFailed") >= 0, "user not told");
});

test("saving resumes once the file can be read again", function () {
  var d = study({ fontSize: 40 }, { fail: true });
  d.fail = false;
  d.store.reload();
  eq(d.store.settings.fontSize, 40);
  d.store.setStatus("料", "new");
  eq(d.data.study.kanji["料"].status, "new");
  eq(d.data.fontSize, 40);
});

test("saves and stars made while loading wait for the load", function () {
  var open;
  var gate = new SyncPromise(function (res) { open = res; });
  var opts = { gate: gate };
  var file = { fontSize: 40, study: { v: 1, kanji: { "理": entry("known", 5) } } };
  var d = study(file, opts);
  d.store.save();
  d.store.setStatus("料", "new");
  eq(d.writes, 0, "wrote before loading");
  opts.gate = null;
  open(file);
  eq(Object.keys(d.data.study.kanji).sort(), ["料", "理"].sort());
  eq(d.data.fontSize, 40);
});

[["newer version", { v: 2, kanji: {}, extra: 1 }],
 ["not an object", "oops"],
 ["array", []],
 ["bad status", { v: 1, kanji: { "料": { status: "hmm", added: 1, updated: 1 } } }],
 ["bad entry", { v: 1, kanji: { "料": null } }]].forEach(function (c) {
  test("unrecognized study data is preserved untouched: " + c[0], function () {
    var d = study({ fontSize: 40, study: c[1] });
    d.store.setStatus("料", "new");
    d.store.settings.fontSize = 44;
    d.store.save();
    eq(d.data.study, c[1]);
    eq(d.data.fontSize, 44, "normal settings should still save");
    assert(d.notices.indexOf("studyLocked") >= 0, "user not told");
  });
});

test("stars another device wrote are merged before saving", function () {
  var d = study({ study: { v: 1, kanji: { "料": entry("new", 5) } } });
  d.data.study.kanji["理"] = entry("known", 7);
  d.data.study.kanji["料"] = entry("known", 8);
  d.store.save();
  eq(d.store.statusOf("理"), "known");
  eq(d.store.statusOf("料"), "known");
  eq(Object.keys(d.data.study.kanji).length, 2);
});

test("merge keeps the newer change, and the file on a tie", function () {
  var m = t.mergeStudy({ a: entry("known", 9), b: entry("new", 5) }, { a: entry("new", 3), b: entry("learning", 5) });
  eq([m.a.status, m.b.status], ["known", "learning"]);
});

test("if the file cannot be read right before saving, nothing is written", function () {
  var d = study({ fontSize: 40 });
  d.fail = true;
  d.store.setStatus("料", "new");
  eq(d.writes, 0);
  eq(d.store.statusOf("料"), "new", "kept in memory");
  assert(d.notices.indexOf("saveFailed") >= 0, "user not told");
  d.fail = false;
  d.store.save();
  eq(d.data.study.kanji["料"].status, "new", "next save picks it up");
});

test("a failed write is reported and does not stop later saves", function () {
  var d = study({ fontSize: 40 });
  d.failWrite = true;
  d.store.setStatus("料", "new");
  assert(d.notices.indexOf("saveFailed") >= 0);
  d.failWrite = false;
  d.store.save();
  eq(d.data.study.kanji["料"].status, "new");
});

test("external change: file settings apply, stars merge, file rewritten only if different", function () {
  var d = study({ fontSize: 40, study: { v: 1, kanji: { "料": entry("known", 9) } } });
  d.data = { fontSize: 50, study: { v: 1, kanji: { "料": entry("known", 9), "理": entry("new", 3) } } };
  d.store.reload();
  eq(d.store.settings.fontSize, 50);
  eq(d.store.statusOf("理"), "new");
  eq(d.writes, 0, "rewrote an identical file");
  d.data = { fontSize: 50, study: { v: 1, kanji: { "料": entry("new", 2) } } };
  d.store.reload();
  eq(d.writes, 1);
  eq(d.data.study.kanji["料"].status, "known");
});

test("external change does not undo a setting that is waiting to be saved", function () {
  var d = study({ fontSize: 40 });
  d.store.settings.fontSize = 60;
  d.store.reload(true);
  eq(d.store.settings.fontSize, 60);
});

test("listeners hear about star changes", function () {
  var d = study(null), heard = 0;
  var off = d.store.onChange(function () { heard++; });
  d.store.setStatus("料", "new");
  assert(heard > 0);
  off();
  var n = heard;
  d.store.setStatus("料", "known");
  eq(heard, n);
});

test("plugin: a pending debounced save is flushed on unload", function () {
  var b = boot({ language: "en" });
  b.plugin.settings.fontSize = 44;
  b.plugin.saveSettingsDebounced();
  eq(b.calls.saved.length, 0);
  b.plugin.onunload();
  eq(b.calls.saved.length, 1);
  eq(b.calls.saved[0].fontSize, 44);
});

test("plugin: unload writes nothing when nothing is pending", function () {
  var b = boot({ language: "en" });
  b.plugin.onunload();
  eq(b.calls.saved.length, 0);
});

test("plugin: null from loadData with a non-empty data.json counts as unreadable", function () {
  var b = boot({ language: "en", dataText: "{broken" });
  b.plugin.settings.fontSize = 44;
  b.plugin.store.save();
  eq(b.calls.saved.length, 0);
});

test("plugin reacts to synced settings", function () {
  var b = boot({ language: "en" });
  assert(typeof b.plugin.onExternalSettingsChange === "function");
});

test("after an unreadable start, the synced file's settings are taken, not defaults", function () {
  var d = study({ fontSize: 50, study: { v: 1, kanji: { "料": entry("new", 5) } } }, { fail: true });
  d.store.settings.lineHeight = 3; // changed while blocked, save pending
  d.fail = false;
  d.store.reload(true);
  d.store.save();
  eq(d.data.fontSize, 50);
});

test("keys written by a newer version are kept on save", function () {
  var d = study({ fontSize: 40, futureOption: { a: 1 } });
  d.store.setStatus("料", "new");
  eq(d.data.futureOption, { a: 1 });
  eq(d.data.fontSize, 40);
});

test("unknown keys never become settings", function () {
  var d = study(JSON.parse('{"__proto__": {"polluted": 1}, "fontSize": 30}'));
  eq(d.store.settings.fontSize, 30);
  assert(d.store.settings.polluted === undefined, "prototype changed");
});

test("a kanji list with keys that are not single kanji is kept untouched", function () {
  var bad = JSON.parse('{"v":1,"kanji":{"__proto__":{"status":"new","added":1,"updated":1}}}');
  eq(t.parseStudy(bad).ok, false);
  eq(t.parseStudy({ v: 1, kanji: { "ab": entry("new", 1) } }).ok, false);
  eq(t.parseStudy({ v: 1, kanji: { "料": entry("new", 1) } }).ok, true);
});

out("Export and import");

test("export writes a readable table and data that reads back the same", function () {
  var k = { "料": entry("known", 5), "煮": entry("new", 7), "外": entry("removed", 9) };
  var md = t.exportStudy(k, "ko");
  assert(md.indexOf("| 料 |") >= 0 && md.indexOf("외움") >= 0, "table missing");
  assert(md.indexOf("| 外 |") < 0, "removed kanji shown in the table");
  var back = t.parseExport(md);
  eq(back.ok, true);
  eq(back.kanji, k);
});

test("text without an export block is not accepted", function () {
  eq(t.parseExport("# 그냥 노트\n料理").ok, false);
  eq(t.parseExport("```kanji-zoom\n{broken\n```").ok, false);
  eq(t.parseExport('```kanji-zoom\n{"v":1,"kanji":{"ab":{"status":"new","added":1,"updated":1}}}\n```').ok, false);
});

test("import merges: the newer record of each kanji wins, nothing is wiped", function () {
  var d = study({ study: { v: 1, kanji: { "料": entry("known", 50), "理": entry("new", 5) } } });
  var r;
  d.store.importStudy({ "料": entry("new", 10), "理": entry("learning", 20), "煮": entry("new", 3) }).then(function (x) { r = x; });
  eq(d.store.statusOf("料"), "known");
  eq(d.store.statusOf("理"), "learning");
  eq(d.store.statusOf("煮"), "new");
  eq(r, { added: 1, updated: 1 });
  eq(d.data.study.kanji["煮"].status, "new");
});

test("import is refused while the list cannot be read", function () {
  var d = study({ study: { v: 9 } });
  var r;
  d.store.importStudy({ "煮": entry("new", 3) }).then(function (x) { r = x; });
  eq(r, null);
  eq(d.store.statusOf("煮"), null);
});

out("Star button");

function starPopup(k, d, language) {
  var L = load({ language: language || "en" });
  var plugin = { app: {}, kanjiData: L.t.EMBEDDED_KANJI, settings: d.store.settings, store: d.store };
  var modal = new L.t.JpViewerModal(plugin, null, "", "");
  var el = new PopEl("jpv-popup");
  modal.fillPopup(el, k, { closest: function () { return null; } });
  return el;
}

test("an unstarred kanji shows only the add button", function () {
  var el = starPopup("料", study(null));
  eq(el.byCls("jpv-star").map(function (e) { return [e.text, e.attr["aria-pressed"]]; }), [["☆ Add", "false"]]);
  eq(el.byCls("jpv-status").length, 0);
});

test("clicking the star adds the kanji and reveals the status buttons", function () {
  var d = study(null);
  var el = starPopup("料", d);
  el.byCls("jpv-star")[0].onclick();
  eq(d.store.statusOf("料"), "new");
  eq(el.byCls("jpv-star")[0].text, "★ Added");
  eq(el.byCls("jpv-status").map(function (e) { return [e.text, e.attr["aria-pressed"]]; }),
    [["New", "true"], ["Learning", "false"], ["Known", "false"]]);
});

test("status buttons change the status; the star removes the kanji", function () {
  var d = study(null);
  var el = starPopup("料", d);
  el.byCls("jpv-star")[0].onclick();
  el.byCls("jpv-status")[2].onclick();
  eq(d.store.statusOf("料"), "known");
  eq(el.byCls("jpv-status")[2].attr["aria-pressed"], "true");
  el.byCls("jpv-star")[0].onclick();
  eq(d.store.statusOf("料"), null);
  eq(el.byCls("jpv-status").length, 0);
});

test("Korean labels", function () {
  var el = starPopup("料", study({ study: { v: 1, kanji: { "料": entry("learning", 5) } } }), "ko");
  eq(el.byCls("jpv-star")[0].text, "★ 담음");
  eq(el.byCls("jpv-status").map(function (e) { return e.text; }), ["새로 담음", "익히는 중", "외움"]);
});

test("iteration marks cannot be starred; kanji outside the dictionary can", function () {
  ["々", "〆", "ヶ"].forEach(function (k) { eq(starPopup(k, study(null)).byCls("jpv-star").length, 0, k); });
  eq(starPopup("咳", study(null)).byCls("jpv-star").length, 1);
});

out("Vault words");

test("same word with different readings stays separate", function () {
  var d = t.buildNoteDictionary("辛(から)い料理。人生は辛(つら)い。");
  eq(d.entries.filter(function (e) { return e.word === "辛"; }).map(function (e) { return e.reading; }).sort(), ["から", "つら"]);
});

test("a reading-less row joins the only reading of the same word", function () {
  var md = "| 단어 | 뜻 |\n|---|---|\n| 参加 | 참가 |\n\n参加(さんか)します。";
  var e = t.buildNoteDictionary(md).entries.filter(function (x) { return x.word === "参加"; });
  eq(e.map(function (x) { return [x.reading, x.meaning]; }), [["さんか", "참가"]]);
});

test("vault mode keeps only words with a kana reading", function () {
  var md = [
    "## 会议 - notes",
    "",
    "| 词语 | Reading | Meaning |",
    "|---|---|---|",
    "| 会议 | huìyì | meeting |",
    "",
    "| Word | Meaning |",
    "|---|---|",
    "| 料理 | cooking |",
    "",
    "材料(ざいりょう)を買う。",
  ].join("\n");
  var words = t.buildNoteDictionary(md, { requireReading: true }).entries.map(function (e) { return e.word; });
  eq(words, ["材料"]);
});

test("a word cell with the reading after okurigana is cleaned", function () {
  var md = "| 단어 | 읽기 | 뜻 |\n|---|---|---|\n| 煮る(にる) | にる | 삶다 |";
  eq(t.buildNoteDictionary(md).entries.map(function (e) { return [e.word, e.reading]; }), [["煮る", "にる"]]);
  var md2 = "| 단어 | 뜻 |\n|---|---|\n| 煮る（にる） | 삶다 |";
  eq(t.buildNoteDictionary(md2).entries.map(function (e) { return [e.word, e.reading]; }), [["煮る", "にる"]]);
});

test("a table without a reading column takes the whole word's reading from the brackets", function () {
  var md = "| 단어 | 뜻 |\n|---|---|\n" + [
    "申込(もうしこ)み", "取(と)り消(け)し", "～を問(と)わず", "煮る(にる)",
    // Not all kana once replaced: keep the first bracket, or the kanji list would lose the word
    "参加(さんか)者", "参加(さんか) [명사]",
  ].map(function (w) { return "| " + w + " | 뜻 |\n"; }).join("");
  var words = t.buildNoteDictionary(md, { requireReading: true }).entries
    .filter(function (e) { return e.source === "table"; })
    .map(function (e) { return [e.word, e.reading]; });
  eq(words, [
    ["申込み", "もうしこみ"], ["取り消し", "とりけし"], ["～を問わず", "をとわず"], ["煮る", "にる"],
    ["参加者", "さんか"], ["参加[명사]", "さんか"],
  ]);
});

out("Example sentences");

function ex(md, k) {
  return t.extractSentences(md, k, 5).map(function (s) { return s.text; });
}

test("splits lines first, then on 。！？", function () {
  eq(ex("料理を作る。おいしい料理です！\n料理が好き", "料"), ["料理を作る。", "おいしい料理です！", "料理が好き"]);
});

test("Chinese lines are not examples, even next to Japanese ones", function () {
  eq(ex("我喜欢做料理\n料理を作ります。", "料"), ["料理を作ります。"]);
});

test("readings do not count as kana", function () {
  eq(ex("料理(りょうり)\n料理(りょうり)を作る。", "料"), ["料理(りょうり)を作る。"]);
});

test("headings, code, frontmatter and callout titles are skipped", function () {
  var md = "---\ntitle: 料理です\n---\n## 料理です\n```\n料理です\n```\n> [!note] 料理です\n> 料理を作る。";
  eq(ex(md, "料"), ["料理を作る。"]);
});

test("table cells count only when they are sentences", function () {
  var md = "| 単語 | 例文 |\n|---|---|\n| 料理(りょうり)する | 料理(りょうり)を作(つく)ります。(요리를 만들어요.) |";
  eq(ex(md, "料"), ["料理(りょうり)を作(つく)ります。"]);
});

test("list markers and markdown are removed", function () {
  eq(ex("1. **料理**を[[作る]]。\n- [x] [料理](http://x)が好き。", "料"), ["料理を作る。", "料理が好き。"]);
});

test("long sentences are cut around the kanji", function () {
  var long = new Array(80).join("あ") + "料理です" + new Array(80).join("い") + "。";
  var s = ex(long, "料")[0];
  assert(s.indexOf("料") >= 0, "kanji cut off");
  assert(s.length <= 122, "too long: " + s.length);
});

test("stops at the limit", function () {
  eq(t.extractSentences("料理です。料理です。料理です。", "料", 2).length, 2);
});

test("example pieces keep readings and mark the studied kanji", function () {
  eq(t.exampleSegments("料理(りょうり)を作る。", "料"), [
    { ruby: [{ text: "料", hit: true }, { text: "理", hit: false }], rt: "りょうり" },
    { text: "を作る。", hit: false },
  ]);
  eq(t.exampleSegments("材料を買う", "料"), [
    { text: "材", hit: false },
    { text: "料", hit: true },
    { text: "を買う", hit: false },
  ]);
});

test("Korean or English text around a Japanese word is not an example", function () {
  eq(ex("암기 꿀팁: 炒める/煮る 순서로 외운다.\n豆を煮ます。", "煮"), ["豆を煮ます。"]);
  eq(ex("Tip: remember 煮る as boiling things.\n野菜を煮た。", "煮"), ["野菜を煮た。"]);
});

test("a translation right after the sentence is kept with it", function () {
  var s = t.extractSentences("豆(まめ)を煮(に)ます。(콩을 삶아요.)", "煮", 5);
  eq([s[0].text, s[0].translation], ["豆(まめ)を煮(に)ます。", "콩을 삶아요."]);
});

out("Part of speech");

function pos(s) { return t.posGroups(s).sort(); }

test("note labels in several languages", function () {
  eq(pos("명사·동사"), ["noun", "verb"]);
  eq(pos("noun / suru-verb"), ["noun", "verb"]);
  eq(pos("動詞"), ["verb"]);
  eq(pos("な형용사"), ["adj"]);
  eq(pos("Noun (n.)"), ["noun"]);
  eq(pos("adjetivo"), ["adj"]);
});

test("words are matched whole, not inside other words", function () {
  eq(pos("助動詞"), ["other"]);
  eq(pos("adverb"), ["other"]);
  eq(pos("대명사"), ["other"]);
  eq(pos(""), ["other"]);
  eq(pos("grammar"), ["other"]);
});

out("Vault index");

function vault(files) {
  var reads = [];
  return {
    reads: reads,
    getMarkdownFiles: function () {
      return Object.keys(files).map(function (p) { return { path: p, basename: p.replace(/.*\//, "").replace(/\.md$/, ""), stat: { mtime: files[p].mtime } }; });
    },
    cachedRead: function (f) { reads.push(f.path); return SyncPromise.resolve(files[f.path].text); },
  };
}

function index(files, folder) {
  var v = vault(files);
  var idx = new t.VaultIndex({ vault: v }, function () { return folder || ""; }, function () { return SyncPromise.resolve(); });
  return { v: v, idx: idx };
}

var NOTES = {
  "jp/a.md": { mtime: 1, text: "| 단어 | 읽기 | 품사 | 뜻 |\n|---|---|---|---|\n| 料理 | りょうり | 명사 | 요리 |\n\n料理(りょうり)を作る。" },
  "jp/b.md": { mtime: 2, text: "材料(ざいりょう)を買う。料理(りょうり)も好き。" },
  "cn/c.md": { mtime: 3, text: "我喜欢做料理" },
};

test("counts notes where the kanji is on a Japanese line", function () {
  var i = index(NOTES);
  i.idx.refresh();
  eq(i.idx.count("料"), 2);
  eq(i.idx.count("材"), 1);
});

test("words from all notes, merged by word and reading", function () {
  var i = index(NOTES);
  i.idx.refresh();
  var w = i.idx.words("料");
  eq(w.map(function (e) { return e.word; }), ["料理", "材料"]);
  eq([w[0].reading, w[0].meaning, w[0].pos], ["りょうり", "요리", "명사"]);
});

test("only changed notes are read again; deleted ones are dropped", function () {
  var files = JSON.parse(JSON.stringify(NOTES));
  var i = index(files);
  i.idx.refresh();
  i.v.reads.length = 0;
  files["jp/b.md"].mtime = 9;
  delete files["jp/a.md"];
  i.idx.refresh();
  eq(i.v.reads, ["jp/b.md"]);
  eq(i.idx.count("料"), 1);
});

test("a note whose size changed is read again even with the same mtime", function () {
  var files = JSON.parse(JSON.stringify(NOTES));
  var v = vault(files);
  var base = v.getMarkdownFiles;
  v.getMarkdownFiles = function () {
    return base().map(function (f) { f.stat.size = files[f.path].text.length; return f; });
  };
  var idx = new t.VaultIndex({ vault: v }, function () { return ""; }, function () { return SyncPromise.resolve(); });
  idx.refresh();
  files["cn/c.md"].text = "料理を作ります。";
  idx.refresh();
  eq(idx.count("料"), 3);
});

test("search folder limits the notes", function () {
  var i = index(NOTES, "cn/");
  i.idx.refresh();
  eq(i.idx.count("料"), 0);
  var j = index(NOTES, "jp");
  j.idx.refresh();
  eq(j.idx.count("料"), 2);
});

test("examples come from the newest notes first", function () {
  var i = index(NOTES);
  i.idx.refresh();
  var got;
  i.idx.examples("料", 5).then(function (x) { got = x; });
  eq(got.map(function (e) { return [e.path, e.text]; }), [
    ["jp/b.md", "材料(ざいりょう)を買う。"],
    ["jp/b.md", "料理(りょうり)も好き。"],
    ["jp/a.md", "料理(りょうり)を作る。"],
  ]);
});

test("inline readings that are only the start of a fuller word are dropped", function () {
  var files = {
    "a.md": { mtime: 1, text: "| 단어 | 읽기 | 품사 | 뜻 |\n|---|---|---|---|\n| 煮る | にる | 동사 | 삶다 |" },
    "b.md": { mtime: 2, text: "豆(まめ)を煮(に)ます。野菜(やさい)を煮(に)た。" },
  };
  var i = index(files);
  i.idx.refresh();
  eq(i.idx.words("煮").map(function (w) { return w.word; }), ["煮る"]);
});

test("a refresh asked for while one runs starts again afterwards", function () {
  var files = JSON.parse(JSON.stringify(NOTES));
  var v = vault(files);
  var pending = [];
  v.cachedRead = function (f) {
    return new SyncPromise(function (res) { pending.push(function () { res(files[f.path].text); }); });
  };
  var idx = new t.VaultIndex({ vault: v }, function () { return ""; }, function () { return SyncPromise.resolve(); });
  idx.refresh();
  files["jp/new.md"] = { mtime: 5, text: "料理(りょうり)を作る。" };
  idx.refresh();
  while (pending.length) pending.shift()();
  eq(idx.count("料"), 3);
  assert(!idx.running, "still running");
});

test("counts are cached until the index changes", function () {
  var files = JSON.parse(JSON.stringify(NOTES));
  var i = index(files);
  i.idx.refresh();
  eq(i.idx.count("料"), 2);
  files["jp/c.md"] = { mtime: 7, text: "料理です。" };
  i.idx.refresh();
  eq(i.idx.count("料"), 3);
});

test("examples from the index keep their translation", function () {
  var i = index({ "a.md": { mtime: 1, text: "豆(まめ)を煮(に)ます。(콩을 삶아요.)" } });
  i.idx.refresh();
  var got;
  i.idx.examples("煮", 5).then(function (x) { got = x; });
  eq(got[0].translation, "콩을 삶아요.");
});

out("Kanji list");

function entries(o) {
  var k = {};
  Object.keys(o).forEach(function (c) { k[c] = { status: o[c][0], added: o[c][1], updated: o[c][2] }; });
  return k;
}

var LIST = entries({ "料": ["learning", 1, 5], "理": ["new", 3, 3], "材": ["known", 2, 9], "外": ["removed", 4, 4] });

test("group by status: new, learning, known; removed kanji left out", function () {
  var g = t.groupKanji(LIST, "status", { count: function () { return 0; } });
  eq(g.map(function (x) { return [x.key, x.items]; }), [["new", ["理"]], ["learning", ["料"]], ["known", ["材"]]]);
});

test("recently added first", function () {
  eq(t.groupKanji(LIST, "recent", { count: function () { return 0; } })[0].items, ["理", "材", "料"]);
});

test("most seen first", function () {
  var c = { "料": 5, "理": 1, "材": 9 };
  eq(t.groupKanji(LIST, "frequent", { count: function (k) { return c[k]; } })[0].items, ["材", "料", "理"]);
});

test("JLPT levels are N5 to N1 from the level list, not KANJIDIC2's old four levels", function () {
  var d = t.EMBEDDED_KANJI;
  eq([t.levelOf(d, "休"), t.levelOf(d, "料"), t.levelOf(d, "亜")], [5, 4, 1]);
  eq(t.levelOf(d, "々"), 0, "not in the data");
  var tagged = Object.keys(d).filter(function (k) { return d[k].n; });
  eq(tagged.length, 2211);
  assert(!Object.keys(d).some(function (k) { return "jlpt" in d[k]; }), "old jlpt field left in the data");
  eq([t.STRINGS.en.jlpt(3), t.STRINGS.ko.jlpt(3)], ["N3", "N3"]);
});

var LEVEL = { "料": 4, "理": 4, "材": 3, "外": 5, "鬱": 0 };
function levelFn(k) { return LEVEL[k] || 0; }

test("group by JLPT level: N5 first, kanji with no level last", function () {
  var list = entries({ "料": ["learning", 1, 5], "理": ["new", 3, 3], "材": ["known", 2, 9], "鬱": ["new", 5, 5], "外": ["removed", 4, 4] });
  var g = t.groupKanji(list, "level", { count: function () { return 0; }, level: levelFn });
  eq(g.map(function (x) { return [x.key, x.items]; }), [[4, ["理", "料"]], [3, ["材"]], [0, ["鬱"]]]);
});

test("level filter keeps only that level; all and unknown values keep everything", function () {
  var list = entries({ "料": ["learning", 1, 5], "材": ["known", 2, 9], "鬱": ["new", 5, 5] });
  eq(Object.keys(t.filterLevel(list, "4", levelFn)), ["料"]);
  eq(Object.keys(t.filterLevel(list, "none", levelFn)), ["鬱"]);
  eq(Object.keys(t.filterLevel(list, "1", levelFn)), []);
  assert(t.filterLevel(list, "all", levelFn) === list);
  assert(t.filterLevel(list, "N9", levelFn) === list);
});

/** The kanji list view drawn into PopEl, with a store and an empty note index. */
function renderList(kanji, settings) {
  var L = load({ language: "ko" });
  var store = {
    kanji: kanji,
    statusOf: function (k) { return kanji[k] && kanji[k].status !== "removed" ? kanji[k].status : null; },
  };
  var plugin = {
    settings: Object.assign({}, L.t.DEFAULT_SETTINGS, settings),
    store: store,
    kanjiData: L.t.EMBEDDED_KANJI,
    getVaultIndex: function () { return { count: function () { return 0; }, notes: { size: 1 } }; },
    saveSettingsDebounced: function () {},
  };
  var view = Object.create(L.t.KanjiListView.prototype);
  view.plugin = plugin;
  view.contentEl = new PopEl("jpv-list");
  view.ready = true;
  view.render();
  return view.contentEl;
}
PopEl.prototype.setText = function (s) { this.text = s; };

test("kanji list grouped by level shows N5 … N1 headings", function () {
  var root = renderList(entries({ "休": ["new", 1, 1], "料": ["learning", 2, 2], "亜": ["known", 3, 3] }), { listGroup: "level" });
  eq(root.byCls("jpv-list-group").map(function (e) { return e.text; }), ["N5 · 1", "N4 · 1", "N1 · 1"]);
});

test("kanji list level filter shows one level, and says so when it is empty", function () {
  var list = entries({ "休": ["new", 1, 1], "料": ["learning", 2, 2] });
  var root = renderList(list, { listLevel: "4" });
  eq(root.byCls("jpv-card-char").map(function (e) { return e.text; }), ["料"]);
  root = renderList(list, { listLevel: "2" });
  eq(root.byCls("jpv-list-empty").map(function (e) { return e.text; }), ["담은 한자 중에 이 급수인 글자가 없어요."]);
  root = renderList({}, { listLevel: "2" });
  assert(root.byCls("jpv-list-empty")[0].text.indexOf("한자장이 비어 있어요") === 0, "empty list message");
});

test("popup shows the N level with an unofficial-list hint", function () {
  var el = popup("ko", "休", "");
  var badge = el.byCls("jpv-badge")[0];
  eq(badge.text, "N5");
  eq(badge.attr.title, "JLPT 급수 (비공식 목록)");
});

test("plugin registers the kanji list view and its command", function () {
  var b = boot({ language: "en" });
  eq(b.calls.views, ["kanji-zoom-list"]);
  eq(b.calls.commands.map(function (c) { return c.id; }), ["open-viewer", "open-kanji-list", "export-kanji-list", "import-kanji-list"]);
});

out("Usability");

test("example sentences remember the line they came from", function () {
  var md = "---\ntitle: x\n---\n# 見出し\n料理を作る。\n```\n料理\n```\n| a | b |\n|---|---|\n| x | 料理が好きです。 |";
  eq(t.extractSentences(md, "料", 5).map(function (s) { return s.line; }), [4, 10]);
});

function viewerWithKeymap(language) {
  var L = load({ language: language || "en" });
  var stack = [];
  var keymap = {
    pushScope: function (sc) { stack.push(sc); },
    popScope: function (sc) { stack = stack.filter(function (x) { return x !== sc; }); },
  };
  var plugin = { app: { keymap: keymap }, settings: Object.assign({}, L.t.DEFAULT_SETTINGS) };
  var modal = new L.t.JpViewerModal(plugin, null, "", "");
  modal.app = plugin.app;
  modal.scope = { name: "modal" };
  return { modal: modal, stack: function () { return stack; } };
}

test("Esc with the popup open closes only the popup", function () {
  var v = viewerWithKeymap();
  v.modal.holdEscape();
  v.modal.holdEscape(); // hovering again must not stack scopes
  eq(v.stack().length, 1, "popup scope pushed once");
  var sc = v.stack()[0];
  assert(sc.parent === v.modal.scope, "other keys must fall through to the viewer");
  var esc = sc.keys.filter(function (k) { return k.key === "Escape"; })[0];
  assert(esc, "Escape not registered");
  eq(esc.func(), false, "Esc must be consumed");
  eq(v.stack().length, 0, "scope popped once the popup is hidden");
});

/** PopEl plus what the toolbar and the text panel use */
function UiEl(cls, text) { PopEl.call(this, cls, text); this.attr = {}; this.vars = {}; this.on = {}; var v = this.vars; this.style = { setProperty: function (k, x) { v[k] = x; } }; }
UiEl.prototype = Object.create(PopEl.prototype);
UiEl.prototype._make = function (o) {
  var c = new UiEl(o && o.cls, o && o.text);
  c.attr = Object.assign({}, o && o.attr);
  this.kids.push(c);
  return c;
};
UiEl.prototype.createDiv = UiEl.prototype.createSpan = UiEl.prototype._make;
UiEl.prototype.createEl = function (tag, o) { var c = this._make(o); c.tag = tag; return c; };
UiEl.prototype.addEventListener = function (type, f) { this.on[type] = f; };
UiEl.prototype.setAttribute = function (k, v) { this.attr[k] = v; };
UiEl.prototype.setText = function (x) { this.text = x; };
UiEl.prototype.has = function (c) { return this.cls.split(" ").indexOf(c) >= 0; };
UiEl.prototype.toggleClass = function (c, on) {
  this.cls = this.cls.split(" ").filter(function (x) { return x && x !== c; }).concat(on ? [c] : []).join(" ");
};
UiEl.prototype.addClass = function (c) { this.toggleClass(c, true); };
UiEl.prototype.removeClass = function (c) { this.toggleClass(c, false); };
UiEl.prototype.contains = function (x) { return this.all().indexOf(x) >= 0; };
UiEl.prototype.focus = function () { this.focused = true; };
UiEl.prototype.tagged = function (tag) { return this.all().filter(function (e) { return e.tag === tag; }); };

function viewerWithToolbar() {
  var v = viewerWithKeymap("ko");
  var m = v.modal, root = new UiEl("modal-content");
  v.saves = 0;
  m.plugin.saveSettingsDebounced = function () { v.saves++; };
  m.bodyEl = new UiEl("jpv-body");
  m.scrollEl = { scrollTop: 0 };
  m.buildToolbar(root);
  m.applySettings();
  v.root = root;
  v.bar = root.byCls("jpv-toolbar")[0];
  v.panel = root.byCls("jpv-panel")[0];
  v.buttons = v.bar.tagged("button");
  v.furigana = v.buttons[0];
  v.aa = v.buttons[1];
  v.esc = function () { return v.stack()[0].keys.filter(function (k) { return k.key === "Escape"; })[0].func(); };
  return v;
}

test("toolbar: title, font size, furigana, Aa, list, close; the rest is in the panel", function () {
  var v = viewerWithToolbar();
  eq(v.bar.kids.map(function (e) { return e.text; }), ["Kanji Zoom", "", "후리가나", "Aa", "★", "✕"]);
  eq(v.bar.tagged("input")[0].attr["aria-label"], "글자 크기");
  eq(v.buttons.map(function (b) { return b.attr["aria-label"]; }), [undefined, "글자 설정", "한자장", "닫기 (Esc)"]);
  eq([v.bar.tagged("input").length, v.panel.tagged("input").length], [1, 1]);
  assert(!v.bar.contains(v.panel), "the panel must stay outside the window drag region");
  assert(v.panel.has("jpv-hidden"), "panel open at start");
});

test("furigana button shows and changes the setting", function () {
  var v = viewerWithToolbar(), m = v.modal;
  eq([v.furigana.attr["aria-pressed"], m.bodyEl.has("jpv-hide-furigana")], ["true", false]);
  v.furigana.on.click();
  eq([m.plugin.settings.showFurigana, v.furigana.attr["aria-pressed"], m.bodyEl.has("jpv-hide-furigana"), v.saves],
    [false, "false", true, 1]);
});

test("size slider and panel controls change the text and are saved", function () {
  var v = viewerWithToolbar(), m = v.modal, s = m.plugin.settings;
  var size = v.bar.tagged("input")[0], line = v.panel.tagged("input")[0], fonts = v.panel.tagged("button");
  size.value = "40"; size.on.input();
  line.value = "1.8"; line.on.input();
  eq(fonts.map(function (b) { return [b.text, b.attr["aria-pressed"]]; }), [["고딕", "true"], ["명조", "false"]]);
  fonts[1].on.click();
  eq([s.fontSize, s.lineHeight, s.viewerFont, v.saves], [40, 1.8, "mincho", 3]);
  eq([m.bodyEl.vars["--jpv-size"], m.bodyEl.vars["--jpv-line"], m.bodyEl.has("jpv-mincho")], ["40px", "1.8", true]);
  eq(fonts.map(function (b) { return b.attr["aria-pressed"]; }), ["false", "true"]);
  m.setSize(500); // keys, wheel and pinch go through setSize too
  eq([size.value, v.bar.byCls("jpv-size-value")[0].text], ["72", "72px"]);
});

test("Aa opens the panel and closes the popup; no popup on hover meanwhile", function () {
  var v = viewerWithToolbar(), m = v.modal;
  var kanji = { removeClass: function () {}, closest: function () { return kanji; } };
  m.popup = new UiEl("jpv-popup");
  m.activeSpan = kanji;
  m.holdEscape();
  v.aa.on.click();
  eq([v.panel.has("jpv-hidden"), v.aa.attr["aria-expanded"], m.popup.has("jpv-hidden"), v.stack().length], [false, "true", true, 1]);
  m.showTimer = null;
  m.onOver(kanji);
  eq(m.showTimer, null, "hover started a popup");
  v.aa.on.click();
  eq([v.panel.has("jpv-hidden"), v.aa.attr["aria-expanded"], v.stack().length], [true, "false", 0]);
});

test("Esc with the panel open closes only the panel, also after scrolling", function () {
  var v = viewerWithToolbar();
  v.aa.on.click();
  v.modal.onScroll();
  eq(v.stack().length, 1, "Esc would close the viewer");
  eq(v.esc(), false);
  eq([v.panel.has("jpv-hidden"), v.stack().length, v.aa.focused], [true, 0, true]);
});

test("a press outside the panel closes it, one inside does not", function () {
  var v = viewerWithToolbar(), m = v.modal;
  v.aa.on.click();
  m.onPress(v.panel.tagged("input")[0]);
  m.onPress(v.aa); // its own click handler decides
  eq(v.panel.has("jpv-hidden"), false);
  m.onPress(m.bodyEl);
  eq(v.panel.has("jpv-hidden"), true);
});

test("tapping a kanji with the panel open swaps the panel for the popup, Esc still held", function () {
  var v = viewerWithToolbar(), m = v.modal;
  m.popup = new UiEl("jpv-popup jpv-hidden");
  m.fillPopup = function () {};
  m.placePopup = function () { m.popup.removeClass("jpv-hidden"); };
  v.aa.on.click();
  var kanji = new UiEl("jpv-kanji");
  kanji.dataset = { k: "参" };
  m.showPopup(kanji);
  m.onPress(kanji);
  eq([v.panel.has("jpv-hidden"), m.popup.has("jpv-hidden"), v.stack().length], [true, false, 1]);
  v.esc();
  eq([m.popup.has("jpv-hidden"), v.stack().length], [true, 0]);
});

test("closing the viewer releases the popup scope", function () {
  var v = viewerWithKeymap();
  v.modal.holdEscape();
  v.modal.releaseEscape();
  v.modal.releaseEscape();
  eq(v.stack().length, 0);
});

test("reading position: ratio of the scrollable height", function () {
  eq(t.scrollRatioOf({ scrollTop: 250, scrollHeight: 1500, clientHeight: 1000 }), 0.5);
  eq(t.scrollRatioOf({ scrollTop: 0, scrollHeight: 800, clientHeight: 1000 }), 0);
});

test("reading positions: newest kept, top of note forgotten, size capped", function () {
  var m = new Map();
  t.rememberScroll(m, "a.md", 0.3);
  t.rememberScroll(m, "a.md", 0);
  assert(!m.has("a.md"), "position at the top should be forgotten");
  for (var i = 0; i < 60; i++) t.rememberScroll(m, "n" + i, 0.5);
  eq(m.size, 50);
  assert(m.has("n59") && !m.has("n0"), "oldest entries should go first");
  t.rememberScroll(m, "", 0.5);
  assert(!m.has(""), "untitled viewer has no key");
});

test("changing the text size keeps the line being read in place", function () {
  var v = viewerWithToolbar(), m = v.modal, px = 30, apply = m.applySettings;
  m.applySettings = function () { apply.call(m); px = m.plugin.settings.fontSize; };
  // Two paragraphs, 10 and 20 lines tall; the reader is halfway through the second one.
  var para = function (from, lines) {
    return { getBoundingClientRect: function () {
      var top = 44 + from * px - m.scrollEl.scrollTop;
      return { top: top, bottom: top + lines * px, height: lines * px };
    } };
  };
  m.scrollEl = { scrollTop: 600, getBoundingClientRect: function () { return { top: 44 }; } };
  m.bodyEl.querySelectorAll = function () { return [para(0, 10), para(10, 20)]; };
  m.setSize(60);
  eq(m.scrollEl.scrollTop, 1200);
  m.setSize(30);
  eq(m.scrollEl.scrollTop, 600);
  m.scrollEl.scrollTop = 0;
  m.setSize(60);
  eq(m.scrollEl.scrollTop, 0);
});

test("the text can be resized while the note is still rendering", function () {
  var v = viewerWithToolbar(), m = v.modal;
  m.scrollEl = undefined; // set once the note is rendered
  m.setSize(40);
  eq([m.bodyEl.vars["--jpv-size"], v.saves], ["40px", 1]);
});

test("the sheet brings its word into view when it opens, not when a kanji is saved later", function () {
  var L = load({ language: "ko", width: 390 });
  var m = new L.t.JpViewerModal({ app: {}, settings: {} }, null, "", "");
  var bottom = 700;
  var kanji = { dataset: { k: "参" }, addClass: function () {}, removeClass: function () {},
    getBoundingClientRect: function () { return { top: bottom - 40, bottom: bottom }; } };
  m.popup = { offsetHeight: 300, addClass: function () {}, removeClass: function () {} };
  m.scrollEl = { scrollTop: 1000 };
  m.fillPopup = m.renderStudy = function () {};
  m.studyBox = {};
  m.showPopup(kanji);
  eq(m.scrollEl.scrollTop, 1216, "16px above the sheet");
  bottom = 2500; // the reader scrolled back up
  m.scrollEl.scrollTop = 200;
  m.refreshStudy();
  eq(m.scrollEl.scrollTop, 200);
});

test("the reading position is saved before Obsidian detaches the viewer", function () {
  var L = load({ language: "en" });
  var plugin = { app: {}, settings: Object.assign({}, L.t.DEFAULT_SETTINGS), scrollMemory: new Map() };
  var modal = new L.t.JpViewerModal(plugin, { path: "n.md", basename: "n" }, "", "");
  modal.scrollEl = { scrollTop: 250, scrollHeight: 1500, clientHeight: 1000 };
  modal.onDetach = function () { modal.scrollEl = { scrollTop: 0, scrollHeight: 0, clientHeight: 0 }; };
  modal.close();
  eq(plugin.scrollMemory.get("n.md"), 0.5);
});

test("viewer keys a section separately from the whole note", function () {
  var L = load({ language: "en" });
  var plugin = { app: {}, settings: Object.assign({}, L.t.DEFAULT_SETTINGS) };
  var f = { path: "n.md", basename: "n" };
  var whole = new L.t.JpViewerModal(plugin, f, "", "");
  var sec = new L.t.JpViewerModal(plugin, f, "", "", "## 文法");
  assert(whole.scrollKey === "n.md" && sec.scrollKey !== whole.scrollKey);
});

function listWithWorkspace(leaves) {
  var log = [];
  var ws = {
    getLeavesOfType: function () { return leaves; },
    setActiveLeaf: function (l) { log.push(["activate", l.id]); },
    getLeaf: function (how) {
      var l = { id: "new" + log.length, openFile: function (f, st) { log.push(["open", l.id, f.path, st.eState]); } };
      leaves.push(l);
      log.push(["getLeaf", how]);
      return l;
    },
  };
  var view = Object.create(t.KanjiListView.prototype);
  view.app = { workspace: ws };
  return { view: view, log: log };
}

test("example link: a tab already showing the note is reused and scrolled", function () {
  var scrolled = null;
  var leaf = { id: "a", view: { file: { path: "n.md" }, setEphemeralState: function (e) { scrolled = e; } } };
  var L = listWithWorkspace([leaf]);
  L.view.openExample({ file: { path: "n.md" }, line: 7 });
  eq(L.log, [["activate", "a"]]);
  eq(scrolled, { line: 7 });
});

test("example links reuse one tab instead of piling up new ones", function () {
  var L = listWithWorkspace([]);
  L.view.openExample({ file: { path: "a.md" }, line: 1 });
  L.view.openExample({ file: { path: "b.md" }, line: 2 });
  eq(L.log.filter(function (e) { return e[0] === "getLeaf"; }).length, 1, "one new tab only");
  eq(L.log[L.log.length - 1].slice(2), ["b.md", { line: 2 }]);
});

out("RESULT pass=" + __results.pass + " fail=" + __results.fail);
__results.lines.join("\n");
