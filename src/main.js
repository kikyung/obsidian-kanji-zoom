/*
 * Kanji Zoom — Obsidian plugin (plain CommonJS, no bundler)
 *  - Open a note in a large-text full-screen reader
 *  - Convert 漢字(かな) inline readings into furigana (ruby)
 *  - Hover a kanji to see note vocabulary + KANJIDIC2 info
 *
 * Source file. `python3 tools/build.py` embeds data/kanji.json and writes ./main.js
 */
"use strict";

const obsidian = require("obsidian");
const {
  Plugin,
  Modal,
  ItemView,
  MarkdownView,
  MarkdownRenderer,
  Component,
  PluginSettingTab,
  Setting,
  Notice,
  Scope,
} = obsidian;

// Replaced by tools/build.py with the contents of data/kanji.json
const EMBEDDED_KANJI = /*@@KANJI_DATA@@*/ null;

const FUNDING_URL = "https://buymeacoffee.com/kikyung";

const DEFAULT_SETTINGS = {
  fontSize: 32,
  lineHeight: 2.2,
  showFurigana: true,
  sectionButtons: true,
  showMeanings: true,
  meaningLang: "auto", // auto | en | fr | es | pt
  showKorean: null, // null = auto (on only when Obsidian is in Korean)
  searchFolder: "", // kanji list: notes to search ("" = whole vault)
  listGroup: "status", // kanji list grouping: status | level | recent | frequent
  listLevel: "all", // kanji list filter: all | 5 … 1 (N5 … N1) | none
  viewerFont: "gothic", // gothic | mincho
};

const MEANING_LANGS = {
  en: "English",
  fr: "Français",
  es: "Español",
  pt: "Português",
};

const MIN_SIZE = 18;
const MAX_SIZE = 72;
const HEADLINE_MEANINGS = 3; // meanings shown large at the top of the kanji popup

/* ------------------------------------------------------------------ */
/* i18n (Korean / English)                                              */
/* ------------------------------------------------------------------ */

const STRINGS = {
  en: {
    open: "Open Kanji Zoom",
    cmdOpen: "Open current note",
    openSection: "Zoom this section",
    noNote: "No Markdown note is open.",
    viewer: "Kanji Zoom",
    fontSize: "Font size",
    lineHeight: "Line height",
    textSettings: "Text settings",
    furigana: "Furigana",
    close: "Close (Esc)",
    koReading: "Korean",
    on: "On",
    kun: "Kun",
    meaning: "Meaning",
    strokes: (n) => `${n} strokes`,
    jlpt: (n) => `N${n}`,
    jlptHint: "JLPT level (unofficial list)",
    gradeEdu: (g) => `Kyōiku grade ${g}`,
    gradeJoyo: "Jōyō",
    gradeJinmei: "Jinmeiyō",
    notInDict: "Not in the kanji dictionary.",
    noteWords: "Words in this note",
    otherWords: "Other words in this note",
    grammar: "grammar",
    sFontSize: "Default font size",
    sFontSizeDesc: `Body text size in the viewer (${MIN_SIZE}–${MAX_SIZE}px).`,
    sFont: "Japanese font",
    sFontDesc: "Font for Japanese in the viewer and the kanji popup. Uses the fonts on your device.",
    fonts: { gothic: "Gothic (sans-serif)", mincho: "Mincho (serif)" },
    sFurigana: "Show furigana",
    sFuriganaDesc: "Show readings written as 参加(さんか) above the kanji.",
    sSection: "Section buttons",
    sSectionDesc: "Show a 🔍 button next to headings in reading view to zoom one section. Reopen the note to apply.",
    sMeanings: "Show meanings",
    sMeaningsDesc: "Show KANJIDIC2 meanings in the kanji popup.",
    sMeaningLang: "Meaning language",
    sMeaningLangDesc: "Language for kanji meanings. Falls back to English when a kanji has no translation.",
    auto: "Auto (Obsidian language)",
    sKorean: "Show Korean reading",
    sKoreanDesc: "Show the Korean (hanja) reading of each kanji, e.g. 参 → 삼, 참.",
    sBackup: "Back up the kanji list",
    sBackupDesc: "Export writes your kanji list to a note in the vault, so it is backed up and synced with your notes. Import reads it back and merges it: for each kanji the newer record wins, nothing is deleted.",
    exportBtn: "Export",
    importBtn: "Import",
    cmdExport: "Export kanji list to a note",
    cmdImport: "Import kanji list from a note",
    exportFile: "Kanji list.md",
    exportTitle: "Kanji list",
    exportIntro: "Exported by Kanji Zoom. Export rewrites this note; import reads the data block at the bottom. Keep that block as it is.",
    exportHead: ["Kanji", "Status", "Added"],
    exported: (path, n) => `Exported ${n} kanji to “${path}”.`,
    imported: (a, u) => `Imported: ${a} added, ${u} updated.`,
    importNothing: "Nothing to import: no exported kanji list found. Open the exported note or export first.",
    importBad: "This note's kanji list data is damaged, so nothing was imported.",
    sSupport: "Support",
    sSupportDesc: "If this plugin helps your study, you can buy me a coffee ☕",
    listTitle: "Kanji list",
    cmdList: "Open kanji list",
    openList: "Kanji list",
    loading: "Loading…",
    groupBy: "Group by",
    modes: { status: "Status", level: "JLPT level", recent: "Recently added", frequent: "Most seen" },
    show: "Show",
    levelAll: "All levels",
    levelNone: "No JLPT level",
    levelEmpty: "No kanji in your list at this level.",
    remove: "Remove from list",
    legend: "Number on a card = notes it appears in",
    cardLabel: (k, st, n) => `${k}, ${st}, in ${n} note${n === 1 ? "" : "s"}`,
    showMeaning: "Show meaning",
    noFolder: (f) => `No notes found in “${f}”. Check “Notes to search” in the settings.`,
    openNote: "Open note",
    hideMeaning: "Hide meanings",
    refresh: "Refresh",
    indexing: (d, n) => `Reading notes… ${d}/${n}`,
    back: "Back to list",
    listEmpty: "Your kanji list is empty. Open a note in the Kanji Zoom viewer, hover a kanji and press ☆ Add.",
    pickOne: "Pick a kanji to see its words and example sentences.",
    seenIn: (n) => (n === 1 ? "In 1 note" : `In ${n} notes`),
    words: "Words in your notes",
    pos: { all: "All", noun: "Nouns", verb: "Verbs", adj: "Adjectives", other: "Other" },
    noWords: "No words with this kanji in your notes yet.",
    examples: "Example sentences",
    noExamples: "No example sentences in your notes yet.",
    sFolder: "Notes to search",
    sFolderDesc: "Folder the kanji list reads for words and example sentences. Leave empty for the whole vault.",
    starOff: "☆ Add",
    starOn: "★ Added",
    starTitle: "Add this kanji to your kanji list",
    statusGroup: "Study status",
    status: { new: "New", learning: "Learning", known: "Known" },
    notices: {
      loadFailed: "Kanji Zoom could not read its saved data, so it will not save any changes until it can. Nothing has been lost.",
      saveFailed: "Kanji Zoom could not save. Your change is kept for now and will be saved with the next change.",
      studyLocked: "Kanji Zoom cannot read your kanji list (it is damaged or from a newer version). It is kept unchanged; update the plugin to edit it.",
    },
  },
  ko: {
    open: "한자 확대 보기 (Kanji Zoom)",
    cmdOpen: "현재 노트 크게 보기",
    openSection: "이 섹션 크게 보기",
    noNote: "열려 있는 마크다운 노트가 없습니다.",
    viewer: "Kanji Zoom",
    fontSize: "글자 크기",
    lineHeight: "줄 간격",
    textSettings: "글자 설정",
    furigana: "후리가나",
    close: "닫기 (Esc)",
    koReading: "한국 한자음",
    on: "음독",
    kun: "훈독",
    meaning: "뜻",
    strokes: (n) => `${n}획`,
    jlpt: (n) => `N${n}`,
    jlptHint: "JLPT 급수 (비공식 목록)",
    gradeEdu: (g) => `교육한자 ${g}학년`,
    gradeJoyo: "상용한자",
    gradeJinmei: "인명용 한자",
    notInDict: "한자사전에 없는 글자입니다.",
    noteWords: "이 노트의 단어",
    otherWords: "이 노트의 다른 단어",
    grammar: "문법",
    sFontSize: "기본 글자 크기",
    sFontSizeDesc: `뷰어 본문 글자 크기 (${MIN_SIZE}–${MAX_SIZE}px)`,
    sFont: "일본어 글꼴",
    sFontDesc: "뷰어와 한자 팝업의 일본어 글꼴. 기기에 있는 글꼴을 사용",
    fonts: { gothic: "고딕", mincho: "명조" },
    sFurigana: "후리가나 표시",
    sFuriganaDesc: "参加(さんか) 형식의 읽기를 한자 위 작은 글씨로 표시",
    sSection: "섹션 제목 옆 버튼",
    sSectionDesc: "읽기 모드에서 제목 옆 🔍 버튼으로 해당 섹션만 크게 보기 (노트를 다시 열면 반영)",
    sMeanings: "뜻 표시",
    sMeaningsDesc: "한자 팝업에 KANJIDIC2 뜻 표시",
    sMeaningLang: "뜻 언어",
    sMeaningLangDesc: "한자 뜻을 보여줄 언어. 번역이 없는 한자는 영어로 표시 (한국어 뜻은 사전에 없음)",
    auto: "자동 (옵시디언 언어)",
    sKorean: "한국 한자음 표시",
    sKoreanDesc: "한자의 한국 한자음 표시 (예: 参 → 삼, 참)",
    sBackup: "한자장 백업",
    sBackupDesc: "내보내기는 한자장을 볼트 안 노트로 저장해 노트와 함께 백업·동기화되게 해요. 가져오기는 그 노트를 읽어 지금 한자장과 합쳐요. 한자마다 더 최근 기록이 남고, 지워지는 건 없어요.",
    exportBtn: "내보내기",
    importBtn: "가져오기",
    cmdExport: "한자장을 노트로 내보내기",
    cmdImport: "노트에서 한자장 가져오기",
    exportFile: "한자장.md",
    exportTitle: "한자장",
    exportIntro: "Kanji Zoom이 내보낸 노트예요. 내보낼 때마다 새로 써지고, 가져오기는 맨 아래 데이터 블록을 읽어요. 그 블록은 고치지 마세요.",
    exportHead: ["한자", "상태", "담은 날"],
    exported: (path, n) => `한자 ${n}개를 “${path}”에 내보냈어요.`,
    imported: (a, u) => `가져왔어요: 새로 ${a}개, 갱신 ${u}개.`,
    importNothing: "가져올 한자장이 없어요. 내보낸 노트를 열거나 먼저 내보내기를 하세요.",
    importBad: "이 노트의 한자장 데이터가 손상돼 가져오지 않았어요.",
    sSupport: "후원",
    sSupportDesc: "공부에 도움이 되셨다면 커피 한 잔 후원해 주세요 ☕",
    listTitle: "한자장",
    cmdList: "한자장 열기",
    openList: "한자장",
    loading: "불러오는 중…",
    groupBy: "묶기",
    modes: { status: "상태", level: "급수", recent: "최근 담음", frequent: "자주 나옴" },
    show: "보기",
    levelAll: "모든 급수",
    levelNone: "급수 없음",
    levelEmpty: "담은 한자 중에 이 급수인 글자가 없어요.",
    remove: "한자장에서 빼기",
    legend: "카드의 숫자 = 나온 노트 수",
    cardLabel: (k, st, n) => `${k}, ${st}, ${n}개 노트에 나옴`,
    showMeaning: "뜻 보기",
    noFolder: (f) => `“${f}” 폴더에서 노트를 찾지 못했어요. 설정의 ‘찾을 폴더’를 확인하세요.`,
    openNote: "노트 열기",
    hideMeaning: "뜻 가리기",
    refresh: "새로고침",
    indexing: (d, n) => `노트 읽는 중… ${d}/${n}`,
    back: "목록으로",
    listEmpty: "한자장이 비어 있어요. 노트를 확대 뷰어로 열고 한자에 커서를 올린 뒤 ☆ 담기를 누르세요.",
    pickOne: "한자를 고르면 단어와 예문이 보여요.",
    seenIn: (n) => `${n}개 노트에 나옴`,
    words: "내 노트의 단어",
    pos: { all: "전체", noun: "명사", verb: "동사", adj: "형용사", other: "기타" },
    noWords: "아직 이 한자가 들어간 단어가 노트에 없어요.",
    examples: "예문",
    noExamples: "아직 노트에 예문이 없어요.",
    sFolder: "찾을 폴더",
    sFolderDesc: "한자장이 단어와 예문을 찾을 폴더예요. 비워 두면 볼트 전체를 찾아요.",
    starOff: "☆ 담기",
    starOn: "★ 담음",
    starTitle: "이 한자를 한자장에 담기",
    statusGroup: "학습 상태",
    status: { new: "새로 담음", learning: "익히는 중", known: "외움" },
    notices: {
      loadFailed: "Kanji Zoom이 저장된 데이터를 읽지 못해, 읽을 수 있을 때까지 변경 내용을 저장하지 않아요. 잃어버린 데이터는 없어요.",
      saveFailed: "Kanji Zoom이 저장하지 못했어요. 변경 내용은 기억해 두었다가 다음 변경 때 함께 저장해요.",
      studyLocked: "한자장 데이터를 읽을 수 없어요(손상됐거나 더 새 버전에서 만들어짐). 그대로 보존하니, 수정하려면 플러그인을 업데이트하세요.",
    },
  },
};

function rawLocale() {
  let l = "en";
  try {
    // Obsidian's UI language via the official API (1.8.0+, our minAppVersion).
    // moment.locale() is only a fallback: it can stay "en" while the UI is Korean.
    // Never read localStorage — the community directory flags it.
    l =
      (typeof obsidian.getLanguage === "function" && obsidian.getLanguage()) ||
      (obsidian.moment && obsidian.moment.locale()) ||
      "en";
  } catch (e) {
    /* ignore */
  }
  return String(l).toLowerCase();
}
const LOCALE = rawLocale();
const UI_LANG = LOCALE.startsWith("ko") ? "ko" : "en";
const T = STRINGS[UI_LANG];

/** Effective meaning language: setting, or the Obsidian locale when it is fr/es/pt. */
function meaningLangOf(settings) {
  if (settings.meaningLang && settings.meaningLang !== "auto") return settings.meaningLang;
  const base = LOCALE.slice(0, 2);
  return MEANING_LANGS[base] ? base : "en";
}

/** Meanings in the chosen language, falling back to English. */
function meaningsOf(info, lang) {
  if (lang !== "en" && info["m_" + lang] && info["m_" + lang].length) {
    return { lang, list: info["m_" + lang] };
  }
  return { lang: "en", list: info.m || [] };
}

function viewerFontOf(settings) {
  return settings.viewerFont === "mincho" ? "mincho" : "gothic";
}

function showKoreanOf(settings) {
  return settings.showKorean === null || settings.showKorean === undefined
    ? UI_LANG === "ko"
    : settings.showKorean;
}

/* ------------------------------------------------------------------ */
/* Regexes                                                              */
/* ------------------------------------------------------------------ */

const KANJI_CLASS = "\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF々〆ヶ";
const KANA_CLASS = "\\u3040-\\u309F\\u30A0-\\u30FFー";
const IS_KANJI = new RegExp(`[${KANJI_CLASS}]`);
const KANJI_CHAR_G = new RegExp(`[${KANJI_CLASS}]`, "g");
// 参加(さんか) / 参加（さんか）
const READING_SRC = `([${KANJI_CLASS}]+)[（(]([${KANA_CLASS}]+)[)）]`;
const readingRe = () => new RegExp(READING_SRC, "g");
const KANA_ONLY = new RegExp(`^[${KANA_CLASS}]+$`);
const TAIL_READING = new RegExp(`[（(]([${KANA_CLASS}]+)[)）]\\s*$`);

/* ------------------------------------------------------------------ */
/* Saved data: settings + kanji list (data.json)                        */
/* ------------------------------------------------------------------ */

const STUDY_VERSION = 1;
const STUDY_STATUSES = ["new", "learning", "known"];
const ENTRY_STATUSES = STUDY_STATUSES.concat("removed");
const NOT_STUDYABLE = /[々〆ヶ]/;

/** One kanji character that can go in the kanji list (not 々〆ヶ). */
function isStudyKanji(k) {
  return typeof k === "string" && Array.from(k).length === 1 && IS_KANJI.test(k) && !NOT_STUDYABLE.test(k);
}

const isPlainObject = (o) => !!o && typeof o === "object" && !Array.isArray(o);
const isNum = (n) => typeof n === "number" && isFinite(n);

/**
 * data.json "study" value → { ok, kanji }. A missing value is an empty list.
 * Anything this version does not fully understand is { ok: false }: the caller
 * must keep it untouched instead of replacing it.
 */
function parseStudy(raw) {
  if (raw === undefined || raw === null) return { ok: true, kanji: {} };
  if (!isPlainObject(raw) || raw.v !== STUDY_VERSION || !isPlainObject(raw.kanji)) return { ok: false };
  const kanji = {};
  for (const k of Object.keys(raw.kanji)) {
    const e = raw.kanji[k];
    if (!isStudyKanji(k) || !isPlainObject(e) || ENTRY_STATUSES.indexOf(e.status) < 0 || !isNum(e.added) || !isNum(e.updated)) {
      return { ok: false };
    }
    kanji[k] = { status: e.status, added: e.added, updated: e.updated };
  }
  return { ok: true, kanji };
}

/** Per kanji, the newer change wins; on a tie the file wins. */
function mergeStudy(mem, file) {
  const out = {};
  for (const k of Object.keys(file)) out[k] = Object.assign({}, file[k]);
  for (const k of Object.keys(mem)) {
    if (!out[k] || mem[k].updated > out[k].updated) out[k] = Object.assign({}, mem[k]);
  }
  return out;
}

function sameStudy(a, b) {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every(
    (k) => b[k] && a[k].status === b[k].status && a[k].added === b[k].added && a[k].updated === b[k].updated
  );
}

const EXPORT_FENCE = "kanji-zoom";
const EXPORT_BLOCK = new RegExp("```" + EXPORT_FENCE + "\\s*\\n([\\s\\S]*?)\\n```");

/** Kanji list → a note: a table to read, and a data block import reads back. */
function exportStudy(kanji, lang) {
  const S = STRINGS[lang] || STRINGS.en;
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const shown = Object.keys(kanji)
    .filter((k) => kanji[k].status !== "removed")
    .sort((a, b) => STUDY_STATUSES.indexOf(kanji[a].status) - STUDY_STATUSES.indexOf(kanji[b].status) || kanji[a].added - kanji[b].added);
  const lines = [`# ${S.exportTitle}`, "", S.exportIntro, ""];
  lines.push(`| ${S.exportHead.join(" | ")} |`, "| --- | --- | --- |");
  for (const k of shown) lines.push(`| ${k} | ${S.status[kanji[k].status]} | ${day(kanji[k].added)} |`);
  lines.push("", "```" + EXPORT_FENCE, JSON.stringify({ v: STUDY_VERSION, kanji }), "```", "");
  return lines.join("\n");
}

/** An exported note → { ok, kanji }; ok: false when there is no block or it is damaged. */
function parseExport(text) {
  const m = EXPORT_BLOCK.exec(String(text || ""));
  if (!m) return { ok: false, missing: true };
  let raw;
  try {
    raw = JSON.parse(m[1]);
  } catch (e) {
    return { ok: false };
  }
  const parsed = parseStudy(raw);
  return parsed.ok && raw ? parsed : { ok: false };
}

/**
 * Owns data.json. Every read and write runs in one queue, so nothing is saved
 * before the first load, and every save re-reads the file and merges the kanji
 * list first (another device may have synced newer stars in).
 *  - The file cannot be read → nothing is written until it can (reload()).
 *  - The kanji list is not understood → it is written back exactly as found.
 */
class SettingsStore {
  constructor(opts) {
    this.settings = opts.settings;
    this.loadFn = opts.load;
    this.saveFn = opts.save;
    this.notify = opts.notify || (() => {});
    this.now = opts.now || (() => Date.now());
    this.kanji = {};
    this.blocked = false; // data.json could not be read
    this.locked = false; // kanji list present but not understood
    this.rawStudy = undefined;
    this.extra = {}; // keys this version does not know (a newer version wrote them)
    this.queue = Promise.resolve();
    this.listeners = new Set();
  }

  enqueue(fn) {
    const p = this.queue.then(fn);
    this.queue = p.then(
      () => {},
      () => {}
    );
    return p;
  }

  init() {
    return this.enqueue(() =>
      this.loadFn().then(
        (saved) => {
          this.apply(saved, false);
        },
        (e) => {
          console.error("[kanji-zoom] could not read data.json", e);
          this.blocked = true;
          this.notify("loadFailed");
        }
      )
    );
  }

  /** Take in file contents. Returns true when the merged kanji list differs from the file. */
  apply(saved, keepSettings) {
    const data = isPlainObject(saved) ? saved : {};
    // While blocked, memory holds only defaults: the file's settings must win.
    if (this.blocked) keepSettings = false;
    this.extra = {};
    for (const k of Object.keys(data)) {
      if (k === "study") continue;
      if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, k)) this.extra[k] = data[k];
      else if (!keepSettings) this.settings[k] = data[k];
    }
    this.blocked = false;
    const parsed = parseStudy(data.study);
    if (!parsed.ok) {
      if (!this.locked) this.notify("studyLocked");
      this.locked = true;
      this.rawStudy = data.study;
      return false;
    }
    this.locked = false;
    this.rawStudy = undefined;
    const merged = mergeStudy(this.kanji, parsed.kanji);
    const memChanged = !sameStudy(merged, this.kanji);
    this.kanji = merged;
    if (memChanged) this.emit();
    return !sameStudy(merged, parsed.kanji);
  }

  save() {
    return this.enqueue(() => this.writeNow());
  }

  /** Re-read, merge, write. Only call from inside the queue. */
  writeNow() {
    if (this.blocked) return Promise.resolve(false);
    const failed = (e) => {
      console.error("[kanji-zoom] could not save data.json", e);
      this.notify("saveFailed");
      return false;
    };
    return this.loadFn().then((fileData) => {
      this.apply(fileData, true); // settings in memory are the newest
      const out = Object.assign({}, this.extra);
      for (const k of Object.keys(DEFAULT_SETTINGS)) out[k] = this.settings[k];
      if (this.locked) out.study = this.rawStudy;
      else if (Object.keys(this.kanji).length) out.study = { v: STUDY_VERSION, kanji: this.kanji };
      return this.saveFn(out).then(() => true, failed);
    }, failed);
  }

  /** data.json changed outside the plugin (sync). */
  reload(keepSettings) {
    return this.enqueue(() =>
      this.loadFn().then(
        (saved) => (this.apply(saved, !!keepSettings) ? this.writeNow() : true),
        (e) => {
          console.error("[kanji-zoom] could not read synced data.json", e);
          return false;
        }
      )
    );
  }

  statusOf(k) {
    const e = this.kanji[k];
    return e && e.status !== "removed" ? e.status : null;
  }

  /** status: new | learning | known | removed. Applied in memory at once, then saved. */
  setStatus(k, status) {
    return this.enqueue(() => {
      if (this.blocked) {
        this.notify("loadFailed");
        return false;
      }
      if (this.locked) {
        this.notify("studyLocked");
        return false;
      }
      const prev = this.kanji[k];
      if (!prev && status === "removed") return false;
      const time = Math.max(this.now(), prev ? prev.updated + 1 : 0);
      const added = prev && prev.status !== "removed" ? prev.added : time;
      this.kanji[k] = { status, added, updated: time };
      this.emit();
      return this.writeNow();
    });
  }

  /** Merge an imported list (newer record per kanji wins). Resolves to counts, or null if refused. */
  importStudy(kanji) {
    return this.enqueue(() => {
      if (this.blocked || this.locked) {
        this.notify(this.blocked ? "loadFailed" : "studyLocked");
        return null;
      }
      const before = this.kanji;
      const merged = mergeStudy(kanji, before);
      let added = 0;
      let updated = 0;
      for (const k of Object.keys(merged)) {
        if (!before[k]) added++;
        else if (merged[k].updated !== before[k].updated) updated++;
      }
      if (!added && !updated) return { added, updated };
      this.kanji = merged;
      this.emit();
      return this.writeNow().then(() => ({ added, updated }));
    });
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of Array.from(this.listeners)) {
      try {
        fn();
      } catch (e) {
        console.error("[kanji-zoom] listener failed", e);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Note dictionary                                                      */
/* ------------------------------------------------------------------ */

function stripFrontmatter(md) {
  return md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
}

/** 参加(さんか) → 参加 */
function stripReadings(text) {
  return text.replace(readingRe(), "$1");
}

function cleanCell(text) {
  return text
    .replace(/\*\*|__|`/g, "")
    .replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a)
    .trim();
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map(cleanCell);
}

/**
 * Markdown → { entries: [{word, reading, pos, meaning, source}] }
 * Sources: vocabulary tables, grammar headings, inline 漢字(かな) readings.
 * Words are keyed by spelling + reading, so 辛(から)い and 辛(つら)い stay apart.
 * opts.requireReading (vault-wide use): keep only words with a kana reading,
 * which drops Chinese vocabulary tables and ordinary headings.
 */
function buildNoteDictionary(markdown, opts) {
  const requireReading = !!(opts && opts.requireReading);
  const md = stripFrontmatter(markdown);
  const lines = md.split(/\r?\n/);
  const byKey = new Map();

  const upsert = (word, data) => {
    if (!word || !IS_KANJI.test(word)) return;
    const reading = data.reading || "";
    const key = word + "\u0000" + reading;
    const prev = byKey.get(key) || { word, reading };
    for (const k of Object.keys(data)) {
      if (data[k] && !prev[k]) prev[k] = data[k];
    }
    byKey.set(key, prev);
  };

  // 1) Tables: detect reading / part-of-speech / meaning columns by header name
  for (let i = 0; i + 1 < lines.length; i++) {
    const head = lines[i];
    const sep = lines[i + 1];
    if (!/^\s*\|/.test(head) || !/^\s*\|?\s*:?-{2,}/.test(sep)) continue;
    const headers = splitRow(head);
    const find = (re) => headers.findIndex((h) => re.test(h));
    const wordCol = Math.max(0, find(/단어|語|word|표현|kanji|漢字/i));
    const readCol = find(/읽기|読み|reading|발음|yomi/i);
    const posCol = find(/품사|品詞|pos|part of speech/i);
    const meanCol = find(/뜻|의미|意味|meaning|translation/i);
    if (meanCol < 0 && readCol < 0) continue;

    let j = i + 2;
    for (; j < lines.length && /^\s*\|/.test(lines[j]); j++) {
      const cells = splitRow(lines[j]);
      let raw = cells[wordCol] || "";
      // 煮る(にる): a whole-word reading written after the okurigana
      let tailReading = "";
      const tail = TAIL_READING.exec(raw);
      if (tail && !readingRe().test(raw)) {
        tailReading = tail[1];
        raw = raw.slice(0, tail.index);
      }
      const word = stripReadings(raw).replace(/\s+/g, "");
      let reading = readCol >= 0 ? cells[readCol] : "";
      if (!reading) {
        const m = readingRe().exec(raw);
        const whole = raw.replace(readingRe(), "$2").replace(/[～~〜\s]/g, "");
        // 参加(さんか)者 stays さんか: without a kana reading the kanji list would drop the word
        reading = m ? (KANA_ONLY.test(whole) ? whole : m[2]) : tailReading;
      }
      upsert(word, {
        reading,
        pos: posCol >= 0 ? cells[posCol] : "",
        meaning: meanCol >= 0 ? stripReadings(cells[meanCol] || "") : "",
        source: "table",
      });
    }
    i = j - 1;
  }

  // 2) Grammar headings:  ## ① 문법: ～を問(と)わず — ~을 따지지 않고
  for (const line of lines) {
    const h = /^#{1,6}\s+(.*)$/.exec(line);
    if (!h) continue;
    const parts = h[1].split(/\s+[—–-]{1,2}\s+/);
    if (parts.length < 2) continue;
    const left = parts[0].replace(/^[^:：]*[:：]\s*/, "");
    const word = stripReadings(left).replace(/[～~〜\s]/g, "");
    if (!IS_KANJI.test(word)) continue;
    const kana = left.replace(readingRe(), "$2").replace(/[～~〜\s]/g, "");
    upsert(word, {
      reading: IS_KANJI.test(kana) ? "" : kana,
      meaning: parts.slice(1).join(" — ").trim(),
      pos: "grammar",
      source: "grammar",
    });
  }

  // 3) All inline readings
  const re = readingRe();
  let m;
  while ((m = re.exec(md))) {
    upsert(m[1], { reading: m[2], source: "inline" });
  }

  // A row without a reading joins the word's reading when there is exactly one
  const all = Array.from(byKey.values());
  const entries = [];
  for (const e of all) {
    if (e.reading) {
      entries.push(e);
      continue;
    }
    const same = all.filter((x) => x.word === e.word && x.reading);
    if (same.length === 1) {
      for (const k of Object.keys(e)) if (e[k] && !same[0][k]) same[0][k] = e[k];
    } else if (!requireReading) {
      entries.push(e);
    }
  }
  return { entries: requireReading ? entries.filter((e) => KANA_ONLY.test(e.reading)) : entries };
}

/* ------------------------------------------------------------------ */
/* Vault index: words, example sentences, part of speech               */
/* ------------------------------------------------------------------ */

// Real hiragana/katakana letters (not ー or ・, which Chinese text can contain too)
const HAS_KANA = /[\u3041-\u3096\u30A1-\u30FA]/;
const SENTENCE_END = /[。！？]/;
const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/;
const JA_CHARS_G = new RegExp(`[${KANJI_CLASS}${KANA_CLASS}]`, "g");
const LATIN_G = /[A-Za-z]/g;
const TRANSLATION = /^\s*[(（]([^()（）]+)[)）]\s*$/;

/** Japanese, not a note in another language that quotes a Japanese word. */
function looksJapanese(base) {
  if (!HAS_KANA.test(base) || HANGUL.test(base)) return false;
  const ja = (base.match(JA_CHARS_G) || []).length;
  return (base.match(LATIN_G) || []).length <= ja;
}
const MAX_EXAMPLE = 120;

/** Lines outside frontmatter and code blocks. */
function codeFreeLines(markdown) {
  return codeFreeEntries(markdown).map((e) => e.text);
}

/** Same lines with their 0-based line numbers, so an example can link back to its line. */
function codeFreeEntries(markdown) {
  const lines = markdown.split(/\r?\n/);
  const out = [];
  let i = 0;
  if (/^---\s*$/.test(lines[0] || "")) {
    for (let j = 1; j < lines.length; j++) {
      if (/^---\s*$/.test(lines[j])) {
        i = j + 1;
        break;
      }
    }
  }
  let fence = null;
  for (; i < lines.length; i++) {
    const f = /^\s*(```|~~~)/.exec(lines[i]);
    if (f) {
      if (!fence) fence = f[1];
      else if (f[1] === fence) fence = null;
      continue;
    }
    if (!fence) out.push({ text: lines[i], line: i });
  }
  return out;
}

/**
 * Text blocks that can hold example sentences: body lines, list items and
 * blockquotes, plus table cells (flagged). Headings and callout titles are skipped.
 */
function sentenceBlocks(markdown) {
  const out = [];
  for (const entry of codeFreeEntries(markdown)) {
    const line = entry.line;
    let s = entry.text.replace(/^(\s*>)+\s?/, "");
    if (/^\s*\[!/.test(s) || /^\s{0,3}#{1,6}\s/.test(s)) continue;
    if (/^\s*\|/.test(s)) {
      if (/^\s*\|?\s*:?-{2,}/.test(s)) continue;
      for (const c of splitRow(s)) out.push({ text: c, cell: true, line });
      continue;
    }
    s = s.replace(/^\s*([-*+]|\d+[.)])\s+(\[.\]\s+)?/, "");
    out.push({ text: s, cell: false, line });
  }
  return out;
}

function cleanMarkdown(s) {
  return s
    .replace(/!\[\[[^\]]*\]\]/g, "")
    .replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|==|~~|`/g, "")
    .trim();
}

/** Shorten a long sentence to a window around the kanji (readings dropped). */
function cutAround(s, k) {
  if (s.length <= MAX_EXAMPLE) return s;
  const base = stripReadings(s);
  if (base.length <= MAX_EXAMPLE) return base;
  const at = Math.max(0, base.indexOf(k));
  let start = Math.max(0, at - MAX_EXAMPLE / 2);
  const end = Math.min(base.length, start + MAX_EXAMPLE);
  start = Math.max(0, end - MAX_EXAMPLE);
  return (start > 0 ? "…" : "") + base.slice(start, end) + (end < base.length ? "…" : "");
}

/**
 * Japanese sentences containing kanji k, in note order. A sentence needs kana
 * outside its 漢字(かな) readings, which keeps Chinese text out. Table cells count
 * only when they end like a sentence (。！？), so vocabulary cells do not.
 */
function extractSentences(markdown, k, max) {
  const out = [];
  for (const block of sentenceBlocks(markdown)) {
    const pieces = cleanMarkdown(block.text).match(/[^。！？]+[。！？]?/g) || [];
    for (let i = 0; i < pieces.length; i++) {
      const s = pieces[i].trim();
      if (!s || (block.cell && !SENTENCE_END.test(s))) continue;
      const base = stripReadings(s);
      if (base.indexOf(k) < 0 || !looksJapanese(base)) continue;
      const item = { text: cutAround(s, k), line: block.line };
      // "(콩을 삶아요.)" right after the sentence is its translation
      const next = pieces[i + 1] ? TRANSLATION.exec(pieces[i + 1].replace(/[。！？]$/, "")) : null;
      if (next && !looksJapanese(next[1])) item.translation = next[1].trim();
      out.push(item);
      if (out.length >= max) return out;
    }
  }
  return out;
}

const POS_WORDS = {
  noun: ["명사", "名詞", "noun", "n", "nom", "sustantivo", "substantivo"],
  verb: [
    "동사", "動詞", "する", "verb", "v", "verbe", "verbo", "suru-verb", "suru verb", "サ変動詞",
    "타동사", "자동사", "他動詞", "自動詞", "transitive verb", "intransitive verb",
  ],
  adj: [
    "い형용사", "な형용사", "형용사", "形容詞", "形容動詞", "い形容詞", "な形容詞",
    "adjective", "adj", "i-adjective", "na-adjective", "adjectif", "adjetivo",
  ],
};
const POS_GROUPS = ["noun", "verb", "adj"];

/**
 * A note's free-text part of speech → groups (noun / verb / adj / other).
 * Labels are split on separators and matched as whole words, so 助動詞 or
 * "adverb" never count as verbs.
 */
function posGroups(text) {
  const tokens = String(text || "")
    .split(/[·・\/,、;|]+/)
    .map((x) => x.replace(/[(（][^)）]*[)）]/g, "").replace(/\./g, "").trim().toLowerCase())
    .filter(Boolean);
  const out = POS_GROUPS.filter((g) => tokens.some((tok) => POS_WORDS[g].indexOf(tok) >= 0));
  return out.length ? out : ["other"];
}

/** Kanji on lines that have kana, and the note's words (kana readings only). */
function indexNote(markdown) {
  const kanji = new Set();
  for (const line of codeFreeLines(markdown)) {
    const base = stripReadings(line);
    if (!HAS_KANA.test(base)) continue;
    const m = base.match(KANJI_CHAR_G);
    if (m) for (const c of m) kanji.add(c);
  }
  return { kanji, words: buildNoteDictionary(markdown, { requireReading: true }).entries };
}

/**
 * In-memory index of the notes in the search folder. refresh() reads only notes
 * whose mtime changed and forgets deleted, renamed and out-of-folder ones.
 */
class VaultIndex {
  constructor(app, getFolder, pause) {
    this.app = app;
    this.getFolder = getFolder;
    this.pause = pause || (() => new Promise((res) => window.setTimeout(res, 0)));
    this.notes = new Map();
    this.running = null;
    this.again = false; // refresh() was asked for while one was running
    this.version = 0; // bumped whenever the indexed notes change
    this.counts = null; // kanji → number of notes, rebuilt on demand
  }

  inScope(path) {
    const f = String(this.getFolder() || "").trim().replace(/^\/+|\/+$/g, "");
    return !f || path === f || path.startsWith(f + "/");
  }

  refresh(onProgress) {
    if (this.running) {
      this.again = true;
      return this.running.then ? this.running : Promise.resolve();
    }
    const files = this.app.vault.getMarkdownFiles().filter((f) => this.inScope(f.path));
    const live = new Set(files.map((f) => f.path));
    let changed = false;
    for (const p of Array.from(this.notes.keys())) {
      if (!live.has(p)) {
        this.notes.delete(p);
        changed = true;
      }
    }
    const todo = files.filter((f) => {
      const n = this.notes.get(f.path);
      return !n || n.mtime !== f.stat.mtime || n.size !== f.stat.size;
    });
    if (changed || todo.length) this.touch();
    let done = 0;
    const step = (i) => {
      if (i >= todo.length) return Promise.resolve();
      const f = todo[i];
      return this.app.vault
        .cachedRead(f)
        .then(
          (text) => this.notes.set(f.path, Object.assign({ file: f, mtime: f.stat.mtime, size: f.stat.size }, indexNote(text))),
          (e) => console.error("[kanji-zoom] could not read", f.path, e)
        )
        .then(() => {
          done++;
          if (onProgress) onProgress(done, todo.length);
          // Let the UI breathe every 20 notes
          return done % 20 === 0 ? this.pause().then(() => step(i + 1)) : step(i + 1);
        });
    };
    // Reads can finish synchronously, so the pass is tracked by a token
    const token = {};
    this.runToken = token;
    this.running = token;
    const end = () => {
      if (this.runToken !== token) return false;
      this.runToken = null;
      this.running = null;
      return true;
    };
    const p = step(0).then(
      () => {
        end();
        this.touch();
        if (!this.again) return undefined;
        this.again = false;
        return this.refresh(onProgress);
      },
      (e) => {
        end();
        throw e;
      }
    );
    if (this.runToken === token) this.running = p;
    return p;
  }

  touch() {
    this.version++;
    this.counts = null;
  }

  count(k) {
    if (!this.counts) {
      this.counts = new Map();
      for (const note of this.notes.values()) {
        for (const c of note.kanji) this.counts.set(c, (this.counts.get(c) || 0) + 1);
      }
    }
    return this.counts.get(k) || 0;
  }

  /** Words containing k across notes, merged by spelling + reading; most-seen first. */
  words(k) {
    const byKey = new Map();
    for (const note of this.notes.values()) {
      for (const w of note.words) {
        if (w.word.indexOf(k) < 0) continue;
        const key = w.word + "\u0000" + w.reading;
        const prev = byKey.get(key);
        if (!prev) {
          byKey.set(key, Object.assign({ notes: 1 }, w));
          continue;
        }
        prev.notes++;
        for (const f of Object.keys(w)) if (w[f] && !prev[f]) prev[f] = w[f];
      }
    }
    // 煮(に)ます gives 煮/に: drop it when a fuller word (煮る/にる) is known
    const all = Array.from(byKey.values());
    const partial = (w) =>
      w.source === "inline" &&
      !w.meaning &&
      all.some((o) => o !== w && o.word.startsWith(w.word) && o.reading.startsWith(w.reading));
    return all.filter((w) => !partial(w)).sort(
      (a, b) => b.notes - a.notes || a.word.length - b.word.length || (a.word < b.word ? -1 : 1)
    );
  }

  /** Up to max example sentences, newest notes first, at most 2 per note. */
  examples(k, max) {
    const notes = Array.from(this.notes.values())
      .filter((n) => n.kanji.has(k))
      .sort((a, b) => b.mtime - a.mtime);
    const out = [];
    const step = (i) => {
      if (i >= notes.length || out.length >= max) return Promise.resolve(out);
      const file = notes[i].file;
      return this.app.vault.cachedRead(file).then(
        (text) => {
          for (const s of extractSentences(text, k, Math.min(2, max - out.length))) {
            out.push(Object.assign({ path: file.path, file }, s));
          }
          return step(i + 1);
        },
        () => step(i + 1)
      );
    };
    return step(0);
  }
}

/**
 * An example sentence → pieces for display: plain text, or a 漢字(かな) word
 * as ruby; the studied kanji is split out with hit: true.
 */
function exampleSegments(text, k) {
  const split = (s) => {
    const out = [];
    for (const part of s.split(k).flatMap((x, i) => (i ? [k, x] : [x]))) {
      if (part) out.push({ text: part, hit: part === k });
    }
    return out;
  };
  const out = [];
  for (const seg of tokenizeReadings(text)) {
    if (seg.type === "ruby") out.push({ ruby: split(seg.base), rt: seg.rt });
    else out.push(...split(seg.value));
  }
  return out;
}

/** JLPT level filter values, in list order: N5 first. "none" = not in any level. */
const LEVEL_FILTERS = ["all", "5", "4", "3", "2", "1", "none"];

/** A kanji's JLPT level (5 = N5 … 1 = N1), or 0 when it is in no level list. */
function levelOf(data, k) {
  const n = data && data[k] ? data[k].n : 0;
  return n >= 1 && n <= 5 ? n : 0;
}

/** Only the kanji at the chosen level ("all", "5" … "1", "none"). */
function filterLevel(kanji, want, level) {
  if (!want || want === "all" || LEVEL_FILTERS.indexOf(want) < 0) return kanji;
  const n = want === "none" ? 0 : Number(want);
  const out = {};
  for (const k of Object.keys(kanji)) if (level(k) === n) out[k] = kanji[k];
  return out;
}

/**
 * Kanji in the list → [{ key, items }] for the chosen grouping.
 * ctx.count(k): number of notes the kanji appears in.
 * ctx.level(k): JLPT level 5 … 1, or 0 (only needed for mode "level").
 */
function groupKanji(kanji, mode, ctx) {
  const ks = Object.keys(kanji).filter((k) => kanji[k].status !== "removed");
  const tie = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  if (mode === "level") {
    return [5, 4, 3, 2, 1, 0]
      .map((n) => ({
        key: n,
        items: ks.filter((k) => ctx.level(k) === n).sort((a, b) => kanji[b].added - kanji[a].added || tie(a, b)),
      }))
      .filter((g) => g.items.length);
  }
  if (mode === "recent") {
    return ks.length ? [{ key: "recent", items: ks.sort((a, b) => kanji[b].added - kanji[a].added || tie(a, b)) }] : [];
  }
  if (mode === "frequent") {
    const items = ks.sort((a, b) => ctx.count(b) - ctx.count(a) || kanji[b].added - kanji[a].added || tie(a, b));
    return ks.length ? [{ key: "frequent", items }] : [];
  }
  return STUDY_STATUSES.map((s) => ({
    key: s,
    items: ks.filter((k) => kanji[k].status === s).sort((a, b) => kanji[b].updated - kanji[a].updated || tie(a, b)),
  })).filter((g) => g.items.length);
}

/** Cut one heading section (until the next heading of same or higher level). */
function sliceSection(markdown, lineStart) {
  const lines = markdown.split(/\r?\n/);
  const h = /^(#{1,6})\s/.exec(lines[lineStart] || "");
  if (!h) return markdown;
  const level = h[1].length;
  let end = lines.length;
  for (let i = lineStart + 1; i < lines.length; i++) {
    const m = /^(#{1,6})\s/.exec(lines[i]);
    if (m && m[1].length <= level) {
      end = i;
      break;
    }
  }
  return lines.slice(lineStart, end).join("\n");
}

/* ------------------------------------------------------------------ */
/* DOM: furigana + kanji spans                                          */
/* ------------------------------------------------------------------ */

function appendKanjiText(parent, text) {
  let last = 0;
  KANJI_CHAR_G.lastIndex = 0;
  let m;
  while ((m = KANJI_CHAR_G.exec(text))) {
    if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
    const span = document.createElement("span");
    span.className = "jpv-kanji";
    span.lang = "ja";
    span.dataset.k = m[0];
    span.textContent = m[0];
    parent.appendChild(span);
    last = m.index + m[0].length;
  }
  if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
}

/**
 * Split text into plain segments and 漢字(かな) ruby segments (pure, DOM-free).
 * "参加(さんか)します" → [{type:"ruby", base:"参加", rt:"さんか"}, {type:"text", value:"します"}]
 */
function tokenizeReadings(text) {
  const out = [];
  const re = readingRe();
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ type: "text", value: text.slice(last, m.index) });
    out.push({ type: "ruby", base: m[1], rt: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

function transformTextNode(node, inRuby) {
  const text = node.nodeValue;
  if (!IS_KANJI.test(text)) return;
  const frag = document.createDocumentFragment();

  const segments = inRuby ? [{ type: "text", value: text }] : tokenizeReadings(text);
  for (const seg of segments) {
    if (seg.type === "text") {
      appendKanjiText(frag, seg.value);
      continue;
    }
    const ruby = document.createElement("ruby");
    ruby.dataset.word = seg.base;
    ruby.lang = "ja";
    appendKanjiText(ruby, seg.base);
    const rp1 = document.createElement("rp");
    rp1.textContent = "(";
    const rt = document.createElement("rt");
    rt.textContent = seg.rt;
    const rp2 = document.createElement("rp");
    rp2.textContent = ")";
    ruby.append(rp1, rt, rp2);
    frag.appendChild(ruby);
  }
  node.parentNode.replaceChild(frag, node);
}

function enhanceRendered(root) {
  root.querySelectorAll("table").forEach((t) => {
    if (t.parentElement && t.parentElement.classList.contains("jpv-table-wrap")) return;
    const wrap = document.createElement("div");
    wrap.className = "jpv-table-wrap";
    t.parentNode.insertBefore(wrap, t);
    wrap.appendChild(t);
  });

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const p = n.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (p.closest("code, pre, rt, rp, script, style, .jpv-kanji")) return NodeFilter.FILTER_REJECT;
      return IS_KANJI.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) transformTextNode(n, !!n.parentElement.closest("ruby"));
}

/* ------------------------------------------------------------------ */
/* The word being read                                                  */
/* ------------------------------------------------------------------ */

const BLOCK_SELECTOR = "p, li, td, th, h1, h2, h3, h4, h5, h6, blockquote";
const BLOCK_NAMES = new Set((BLOCK_SELECTOR + ", br, ul, ol, table, tr, div").toUpperCase().split(", "));
const plainWord = (text) => (text || "").replace(/[～~〜\s]/g, "");

function rubyParts(ruby) {
  let base = "";
  let rt = "";
  for (const c of Array.from(ruby.childNodes)) {
    const text = c.nodeType === 3 ? c.nodeValue : c.textContent;
    if (c.nodeName === "RT") rt += text;
    else if (c.nodeName !== "RP") base += text;
  }
  return { base: plainWord(base), rt: plainWord(rt) };
}

/** Text as units with known readings: one per ruby, otherwise one per character. */
function readingUnits(node, out) {
  for (const c of Array.from(node.childNodes)) {
    if (c.nodeType === 3) {
      for (const ch of plainWord(c.nodeValue)) out.push({ text: ch, kana: IS_KANJI.test(ch) ? null : ch });
    } else if (c.nodeName === "RUBY") {
      const { base, rt } = rubyParts(c);
      out.push({ text: base, kana: rt || null, node: c });
    } else if (c.nodeType === 1) {
      const block = BLOCK_NAMES.has(c.nodeName);
      if (block) out.push({ text: "\n", kana: null });
      readingUnits(c, out);
      if (block) out.push({ text: "\n", kana: null });
    }
  }
  return out;
}

/** Reading of [start, end) in the joined units, or null when any part of it is unknown. */
function readingBetween(units, start, end) {
  let at = 0;
  let kana = "";
  for (const u of units) {
    const from = at;
    at += u.text.length;
    if (at <= start || from >= end) continue;
    if (u.kana === null || from < start || at > end) return null;
    kana += u.kana;
  }
  return kana;
}

/**
 * The word around a ruby, with the meaning written in the note: 申込(もうしこ)み → 申込み, もうしこみ, 신청.
 * Without a match, only the ruby's own spelling and reading.
 */
function wordAt(entries, ruby) {
  if (!ruby) return null;
  const units = readingUnits(ruby.closest(BLOCK_SELECTOR) || ruby.parentElement, []);
  const text = units.map((u) => u.text).join("");
  const own = rubyParts(ruby);
  let start = 0;
  for (const u of units) {
    if (u.node === ruby) break;
    start += u.text.length;
  }
  const end = start + own.base.length;

  let best = null;
  for (const entry of entries) {
    const word = plainWord(entry.word);
    if (!entry.meaning || word.length < own.base.length) continue;
    const kana = plainWord(entry.reading);
    const byReading = KANA_ONLY.test(kana);
    for (let i = text.indexOf(word, Math.max(0, end - word.length)); i >= 0 && i <= start; i = text.indexOf(word, i + 1)) {
      const reading = readingBetween(units, i, i + word.length);
      if (byReading && reading !== kana) continue;
      const score = word.length * 2 + (byReading ? 1 : 0);
      if (!best || score > best.score) best = { score, entry, reading: reading || entry.reading };
      break;
    }
  }
  if (!best) return { word: own.base, reading: own.rt, entry: null, own };
  const { entry, reading } = best;
  return { ...entry, reading, entry, own };
}

/* ------------------------------------------------------------------ */
/* Popup position                                                       */
/* ------------------------------------------------------------------ */

const POPUP_GAP = 8;
const POPUP_MIN_ROOM = 200;
const SHEET_MAX_WIDTH = 600; // same as the narrow-screen media query in styles.css
const MAX_OTHER_WORDS = 3;

/**
 * Above the word, over lines already read, unless there is too little room.
 * mid/top/bottom: the word with its furigana; min: lower edge of the toolbar.
 */
function popupPlace({ mid, top, bottom, min, vw, vh, pw, ph }) {
  const above = top - min - 2 * POPUP_GAP;
  const below = vh - bottom - 2 * POPUP_GAP;
  const up = above >= POPUP_MIN_ROOM || (below < POPUP_MIN_ROOM && above > below);
  const max = Math.max(0, Math.min(up ? above : below, Math.round(vh * 0.7)));
  return {
    x: Math.max(POPUP_GAP, Math.min(vw - pw - POPUP_GAP, mid - pw / 2)),
    y: up ? top - POPUP_GAP - Math.min(ph, max) : bottom + POPUP_GAP,
    max,
  };
}

/* ------------------------------------------------------------------ */
/* Viewer modal                                                         */
/* ------------------------------------------------------------------ */

// Cmd/Ctrl + wheel → font size. Wheel up (negative deltaY) zooms in.
// Deltas are accumulated so a trackpad's many small events and a mouse's big
// notches both give a steady 2px step per WHEEL_STEP pixels of scrolling.
const WHEEL_STEP = 50;
function wheelZoomStep(acc, deltaY, deltaMode) {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  const zoom = -px; // positive = zoom in
  // Reset when the direction flips, so reversing responds immediately
  let total = (acc && Math.sign(acc) !== Math.sign(zoom) ? 0 : acc || 0) + zoom;
  let steps = 0;
  while (Math.abs(total) >= WHEEL_STEP) {
    const dir = Math.sign(total);
    steps += dir;
    total -= dir * WHEEL_STEP;
  }
  return { steps, acc: total };
}

// Reading positions, kept for this session only: note (and section) → scroll ratio
const MAX_SCROLL_MEMORY = 50;
function rememberScroll(map, key, ratio) {
  if (!key) return;
  map.delete(key); // re-insert so the most recent note is kept longest
  if (ratio > 0) map.set(key, ratio);
  while (map.size > MAX_SCROLL_MEMORY) map.delete(map.keys().next().value);
}
function scrollRatioOf(el) {
  const room = el.scrollHeight - el.clientHeight;
  return room > 0 ? Math.min(1, Math.max(0, el.scrollTop / room)) : 0;
}

const JA = { lang: "ja" };

class JpViewerModal extends Modal {
  /** section: the heading line when only one section is shown (keeps its own reading position) */
  constructor(plugin, file, markdown, fullMarkdown, section) {
    super(plugin.app);
    this.plugin = plugin;
    this.file = file;
    this.markdown = markdown;
    this.scrollKey = file ? file.path + (section ? "\u0000" + section : "") : "";
    this.dict = buildNoteDictionary(fullMarkdown || markdown);
    this.component = new Component();
    this.popup = null;
    this.activeSpan = null;
    this.showTimer = null;
    this.hideTimer = null;
  }

  async onOpen() {
    const { plugin } = this;
    const s = plugin.settings;
    this.modalEl.addClass("jpv-modal");
    this.contentEl.empty();
    this.component.load();

    const main = this.buildToolbar(this.contentEl);
    const scroll = main.createDiv({ cls: "jpv-scroll", attr: { tabindex: "-1" } });
    const body = scroll.createDiv({ cls: "jpv-body markdown-rendered" });
    this.bodyEl = body;
    this.applySettings();
    this.contentEl.addEventListener("click", (e) => this.onPress(e.target));

    // Keyboard + / -
    this.scope.register([], "=", () => (this.setSize(s.fontSize + 2), false));
    this.scope.register(["Shift"], "=", () => (this.setSize(s.fontSize + 2), false));
    this.scope.register([], "+", () => (this.setSize(s.fontSize + 2), false));
    this.scope.register([], "-", () => (this.setSize(s.fontSize - 2), false));
    // Cmd/Ctrl + = / - zoom the viewer text instead of the whole app
    this.scope.register(["Mod"], "=", () => (this.setSize(s.fontSize + 2), false));
    this.scope.register(["Mod", "Shift"], "=", () => (this.setSize(s.fontSize + 2), false));
    this.scope.register(["Mod"], "-", () => (this.setSize(s.fontSize - 2), false));

    // Cmd (macOS) / Ctrl + mouse wheel, and trackpad pinch (sent as ctrl+wheel)
    this.wheelAcc = 0;
    this.onWheel = (e) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      e.stopPropagation();
      const r = wheelZoomStep(this.wheelAcc, e.deltaY, e.deltaMode);
      this.wheelAcc = r.acc;
      if (r.steps) this.setSize(s.fontSize + r.steps * 2);
    };
    this.modalEl.addEventListener("wheel", this.onWheel, { passive: false });

    // --- render ---
    const sourcePath = this.file ? this.file.path : "";
    const md = stripFrontmatter(this.markdown);
    if (MarkdownRenderer.render) {
      await MarkdownRenderer.render(this.app, md, body, sourcePath, this.component);
    } else {
      await MarkdownRenderer.renderMarkdown(md, body, sourcePath, this.component);
    }
    enhanceRendered(body);
    this.scrollEl = scroll;
    // Arrow keys and Space scroll the note instead of acting on a toolbar button
    scroll.focus({ preventScroll: true });
    this.restoreScroll();

    plugin.loadKanjiData();

    // --- hover / tap ---
    body.addEventListener("mouseover", (e) => this.onOver(e.target));
    body.addEventListener("mouseout", (e) => this.onOut(e.target, e.relatedTarget));
    body.addEventListener("click", (e) => {
      const span = e.target.closest && e.target.closest(".jpv-kanji");
      if (span) {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) return;
        this.showPopup(span);
      } else {
        this.hidePopup();
      }
    });
    scroll.addEventListener("scroll", () => this.onScroll(), { passive: true });
    this.component.registerDomEvent(window, "resize", () => {
      if (this.activeSpan) this.placePopup(this.activeSpan);
    });
  }

  /* ---------- toolbar and text panel ---------- */

  /** One-line toolbar, then the area below it, which holds the text panel. Returns that area. */
  buildToolbar(root) {
    const { plugin } = this;
    const bar = root.createDiv({ cls: "jpv-toolbar" });
    bar.createDiv({ cls: "jpv-title", text: this.file ? this.file.basename : T.viewer });
    const button = (text, label, onClick) => {
      const el = bar.createEl("button", { text, attr: { type: "button" } });
      if (label) {
        el.setAttribute("aria-label", label);
        el.setAttribute("title", label);
      }
      el.addEventListener("click", onClick);
      return el;
    };
    const ui = (this.ui = { fonts: {} });
    const size = bar.createDiv({ cls: "jpv-size" });
    ui.size = {
      input: size.createEl("input", {
        attr: { type: "range", min: String(MIN_SIZE), max: String(MAX_SIZE), step: "2", "aria-label": T.fontSize, title: T.fontSize },
      }),
      value: size.createSpan({ cls: "jpv-size-value" }),
    };
    ui.size.input.addEventListener("input", () => this.setSize(Number(ui.size.input.value)));
    ui.furigana = button(T.furigana, "", () => this.changeSetting("showFurigana", !plugin.settings.showFurigana));
    ui.aa = button("Aa", T.textSettings, () => this.togglePanel(!this.panelOpen));
    button("★", T.openList, () => {
      this.close();
      plugin.openKanjiList();
    });
    button("✕", T.close, () => this.close());

    const main = root.createDiv({ cls: "jpv-main" });
    // Outside the toolbar, which is the window drag region
    ui.panel = main.createDiv({
      cls: "jpv-panel jpv-hidden",
      attr: { role: "group", "aria-label": T.textSettings },
    });
    this.buildPanel(ui);
    this.togglePanel(false);
    return main;
  }

  buildPanel(ui) {
    const lineRow = ui.panel.createEl("label", { cls: "jpv-panel-row" });
    lineRow.createSpan({ text: T.lineHeight });
    ui.line = {
      value: lineRow.createSpan({ cls: "jpv-panel-value" }),
      input: lineRow.createEl("input", { attr: { type: "range", min: "1.4", max: "3.2", step: "0.1" } }),
    };
    ui.line.input.addEventListener("input", () => this.changeSetting("lineHeight", Number(ui.line.input.value)));

    const row = ui.panel.createDiv({ cls: "jpv-panel-row" });
    row.createSpan({ text: T.sFont });
    const group = row.createDiv({ cls: "jpv-panel-fonts", attr: { role: "group", "aria-label": T.sFont } });
    for (const [id, label] of Object.entries(T.fonts)) {
      const el = group.createEl("button", { text: label, attr: { type: "button" } });
      el.addEventListener("click", () => this.changeSetting("viewerFont", id));
      ui.fonts[id] = el;
    }
  }

  changeSetting(key, value) {
    this.plugin.settings[key] = value;
    this.keepPlace(() => this.applySettings());
    this.plugin.saveSettingsDebounced();
  }

  /** Runs a change that re-flows the text, then scrolls so the same line stays at the top. */
  keepPlace(change) {
    const { scrollEl, bodyEl } = this;
    // No scrollEl yet while the note is still rendering
    if (!scrollEl || !scrollEl.scrollTop) return change();
    const edge = scrollEl.getBoundingClientRect().top;
    const blocks = Array.from(bodyEl.querySelectorAll("p, li, tr, pre, h1, h2, h3, h4, h5, h6"));
    const line = blocks.find((el) => el.getBoundingClientRect().bottom > edge);
    const before = line && line.getBoundingClientRect();
    change();
    if (!line) return;
    const after = line.getBoundingClientRect();
    const offset = before.top - edge;
    scrollEl.scrollTop += after.top - edge - (offset < 0 ? (offset * after.height) / before.height : offset);
  }

  setSize(v) {
    this.changeSetting("fontSize", Math.max(MIN_SIZE, Math.min(MAX_SIZE, v)));
  }

  /** Put the settings on the text and on the controls. */
  applySettings() {
    const { bodyEl: body, ui } = this;
    const s = this.plugin.settings;
    const size = `${s.fontSize}px`;
    body.style.setProperty("--jpv-size", size);
    body.style.setProperty("--jpv-line", String(s.lineHeight));
    body.toggleClass("jpv-hide-furigana", !s.showFurigana);
    this.applyFont();

    ui.furigana.setAttribute("aria-pressed", String(!!s.showFurigana));
    ui.size.input.value = String(s.fontSize);
    ui.size.value.setText(size);
    ui.line.input.value = String(s.lineHeight);
    ui.line.value.setText(Number(s.lineHeight).toFixed(1));
    const font = viewerFontOf(s);
    for (const id of Object.keys(ui.fonts)) ui.fonts[id].setAttribute("aria-pressed", String(id === font));
  }

  togglePanel(open) {
    if (open) this.hidePopup();
    this.panelOpen = open;
    this.ui.panel.toggleClass("jpv-hidden", !open);
    this.ui.aa.setAttribute("aria-expanded", String(open));
    if (open) this.holdEscape();
    else this.releaseEscape();
  }

  /** A press anywhere else closes the panel; the Aa button has its own handler. */
  onPress(target) {
    if (this.panelOpen && !this.ui.panel.contains(target) && !this.ui.aa.contains(target)) this.togglePanel(false);
  }

  /* ---------- pointer ---------- */

  /** Narrow screens show the popup as a sheet at the bottom: opened by tap, kept while scrolling. */
  isSheet() {
    return window.innerWidth <= SHEET_MAX_WIDTH;
  }

  onOver(target) {
    if (this.isSheet() || this.panelOpen) return;
    const span = target.closest(".jpv-kanji");
    if (span) {
      this.cancelHide();
      clearTimeout(this.showTimer);
      this.showTimer = window.setTimeout(() => this.showPopup(span), 120);
      return;
    }
    const ruby = this.activeSpan && this.activeSpan.closest("ruby");
    if (ruby && ruby.contains(target)) this.cancelHide();
  }

  /** The popup sits above the furigana, so the way to it leads through the rest of the ruby. */
  onOut(target, to) {
    const span = target.closest(".jpv-kanji");
    if (span) clearTimeout(this.showTimer);
    const word = target.closest("ruby") || span;
    if (word && !(to && word.contains(to))) this.scheduleHide();
  }

  /**
   * Highlighting a kanji can make the browser lay out its line again and adjust the scroll
   * position by a pixel or two. The word stays where it was, so the popup must stay too.
   */
  onScroll() {
    if (this.isSheet()) return;
    const span = this.activeSpan;
    if (span && Math.abs(span.getBoundingClientRect().top - this.placedTop) < 4) return;
    this.hidePopup();
  }

  applyFont() {
    const mincho = viewerFontOf(this.plugin.settings) === "mincho";
    for (const el of [this.bodyEl, this.popup]) if (el) el.toggleClass("jpv-mincho", mincho);
  }

  /* ---------- reading position ---------- */

  restoreScroll() {
    const memory = this.plugin.scrollMemory;
    const ratio = memory && memory.get(this.scrollKey);
    const el = this.scrollEl;
    if (!ratio || !el) return;
    const apply = () => {
      el.scrollTop = ratio * Math.max(0, el.scrollHeight - el.clientHeight);
    };
    apply();
    // Layout may settle a frame later (fonts, ruby); try once more
    if (window.requestAnimationFrame) window.requestAnimationFrame(apply);
  }

  saveScroll() {
    const memory = this.plugin.scrollMemory;
    if (memory && this.scrollEl) rememberScroll(memory, this.scrollKey, scrollRatioOf(this.scrollEl));
  }

  /* ---------- popup ---------- */

  /**
   * While the popup or the text panel is open, Esc closes that instead of the whole viewer:
   * a child scope on top of the modal's scope takes Esc and passes other keys on.
   */
  holdEscape() {
    const keymap = this.app && this.app.keymap;
    if (this.escapeScope || !keymap || !Scope) return;
    this.escapeScope = new Scope(this.scope);
    this.escapeScope.register([], "Escape", () => (this.closeTop(), false));
    keymap.pushScope(this.escapeScope);
  }

  closeTop() {
    if (!this.panelOpen) {
      this.hidePopup();
      return;
    }
    this.togglePanel(false);
    this.ui.aa.focus();
  }

  releaseEscape() {
    if (!this.escapeScope) return;
    this.app.keymap.popScope(this.escapeScope);
    this.escapeScope = null;
  }

  ensurePopup() {
    if (this.popup) return this.popup;
    const el = document.body.createDiv({ cls: "jpv-popup jpv-hidden" });
    el.addEventListener("mouseenter", () => this.cancelHide());
    el.addEventListener("mouseleave", () => this.scheduleHide());
    this.popup = el;
    this.applyFont();
    return el;
  }

  cancelHide() {
    clearTimeout(this.hideTimer);
  }

  scheduleHide() {
    clearTimeout(this.hideTimer);
    if (this.isSheet()) return;
    this.hideTimer = window.setTimeout(() => this.hidePopup(), 250);
  }

  hidePopup() {
    clearTimeout(this.showTimer);
    if (this.popup) this.popup.addClass("jpv-hidden");
    if (this.activeSpan) this.activeSpan.removeClass("jpv-active");
    this.activeSpan = null;
    if (!this.panelOpen) this.releaseEscape();
  }

  showPopup(span) {
    const k = span.dataset.k;
    if (!k) return;
    if (this.panelOpen) this.togglePanel(false);
    const el = this.ensurePopup();
    this.fillPopup(el, k, span);

    if (this.activeSpan) this.activeSpan.removeClass("jpv-active");
    this.activeSpan = span;
    span.addClass("jpv-active");
    this.placePopup(span);
    if (this.isSheet()) this.uncover(span);
    this.holdEscape();
  }

  /** Only when the sheet opens: it stays open while the reader scrolls on. */
  uncover(span) {
    const sheetTop = window.innerHeight - this.popup.offsetHeight;
    const covered = span.getBoundingClientRect().bottom + 2 * POPUP_GAP - sheetTop;
    if (covered > 0) this.scrollEl.scrollTop += covered;
  }

  placePopup(span) {
    const el = this.popup;
    el.removeClass("jpv-hidden");
    if (this.isSheet()) return;
    const kanji = span.getBoundingClientRect();
    const ruby = span.closest("ruby");
    const rt = ruby && ruby.querySelector("rt");
    // A ruby can wrap onto two lines: use the furigana nearest to this kanji
    const tops = rt
      ? Array.from(rt.getClientRects()).sort((a, b) => Math.abs(a.bottom - kanji.top) - Math.abs(b.bottom - kanji.top))
      : [];
    this.placedTop = kanji.top;
    // Position via CSS variables (styles.css reads --jpv-x / --jpv-y / --jpv-max)
    el.style.removeProperty("--jpv-max");
    const at = popupPlace({
      mid: kanji.left + kanji.width / 2,
      top: tops.length ? Math.min(kanji.top, tops[0].top) : kanji.top,
      bottom: kanji.bottom,
      min: this.scrollEl.getBoundingClientRect().top,
      vw: window.innerWidth,
      vh: window.innerHeight,
      pw: el.offsetWidth,
      ph: el.offsetHeight,
    });
    el.style.setProperty("--jpv-x", `${at.x}px`);
    el.style.setProperty("--jpv-y", `${at.y}px`);
    el.style.setProperty("--jpv-max", `${at.max}px`);
  }

  fillPopup(el, k, span) {
    el.empty();
    const main = el.createDiv({ cls: "jpv-pop-main" });
    const current = wordAt(this.dict.entries, span.closest("ruby"));
    if (current) this.wordRow(main, current, "jpv-pop-word");
    this.fillKanji(main, k);
    this.fillOtherWords(main, k, current);

    const store = this.plugin.store;
    if (store && isStudyKanji(k)) {
      this.studyK = k;
      this.studyBox = el.createDiv({ cls: "jpv-pop-study" });
      if (!this.offStudy) this.offStudy = store.onChange(() => this.refreshStudy());
      this.renderStudy();
    } else {
      this.studyBox = null;
    }
  }

  fillKanji(el, k) {
    const info = this.plugin.kanjiData ? this.plugin.kanjiData[k] : null;
    const s = this.plugin.settings;
    const mean = info && s.showMeanings ? meaningsOf(info, meaningLangOf(s)) : null;
    let headlineShown = false;

    const head = el.createDiv({ cls: "jpv-pop-head" });
    head.createDiv({ cls: "jpv-pop-char", text: k, attr: JA });
    const meta = head.createDiv({ cls: "jpv-pop-meta" });
    if (!info) {
      meta.createDiv({ cls: "jpv-empty", text: T.notInDict });
    } else {
      if (showKoreanOf(s) && info.ko && info.ko.length) {
        meta.createDiv({ cls: "jpv-pop-ko", text: `${info.ko.join(", ")}  (${T.koReading})` });
      } else if (mean && mean.list.length) {
        // Non-Korean users: key meanings as the headline
        meta.createDiv({ cls: "jpv-pop-headline", text: mean.list.slice(0, HEADLINE_MEANINGS).join(", ") });
        headlineShown = true;
      }
      if (info.on && info.on.length) this.row(meta, T.on, info.on.join("、"), "", JA);
      if (info.kun && info.kun.length) this.row(meta, T.kun, info.kun.join("、"), "", JA);
    }

    const badges = el.createDiv({ cls: "jpv-pop-badges" });
    const level = levelOf(this.plugin.kanjiData, k);
    if (level) badges.createSpan({ cls: "jpv-badge", text: T.jlpt(level), attr: { title: T.jlptHint, "aria-label": T.jlptHint + " " + T.jlpt(level) } });
    if (info && info.g) {
      const g = info.g <= 6 ? T.gradeEdu(info.g) : info.g === 8 ? T.gradeJoyo : T.gradeJinmei;
      badges.createSpan({ cls: "jpv-badge", text: g });
    }
    if (info && info.s) badges.createSpan({ cls: "jpv-badge", text: T.strokes(info.s) });

    // Skip the full list when the headline already shows every meaning
    const headlineCoversAll = headlineShown && mean.list.length <= HEADLINE_MEANINGS;
    if (mean && mean.list.length && !headlineCoversAll) {
      this.row(el, `${T.meaning} (${mean.lang.toUpperCase()})`, mean.list.join(", "), "jpv-pop-en");
      if (mean.lang !== "en" && info.m && info.m.length) {
        this.row(el, `${T.meaning} (EN)`, info.m.join(", "), "jpv-pop-en");
      }
    }
  }

  /** Words from this note that contain the kanji, without the one shown on top. */
  fillOtherWords(el, k, current) {
    const rank = (e) => (e.source === "table" ? 0 : e.source === "grammar" ? 1 : 2);
    // The bracketed part alone (申込 of 申込み) is not another word either, unless the note gives it a meaning
    const isCurrent = (e) =>
      current &&
      (e === current.entry || (!e.meaning && e.word === current.own.base && e.reading === current.own.rt));
    const words = this.dict.entries
      .filter((e) => e.word.includes(k) && !isCurrent(e))
      .sort((a, b) => rank(a) - rank(b) || a.word.length - b.word.length)
      .slice(0, MAX_OTHER_WORDS);
    if (!words.length) return;
    const sec = el.createDiv({ cls: "jpv-pop-section" });
    sec.createDiv({ cls: "jpv-pop-section-title", text: current ? T.otherWords : T.noteWords });
    for (const w of words) this.wordRow(sec, w, "jpv-word");
  }

  wordRow(el, w, cls) {
    const row = el.createDiv({ cls });
    row.createSpan({ cls: "jpv-word-jp", text: w.word, attr: JA });
    if (w.reading) row.createSpan({ cls: "jpv-word-reading", text: w.reading, attr: JA });
    if (w.pos) row.createSpan({ cls: "jpv-word-pos", text: w.source === "grammar" ? T.grammar : w.pos });
    if (w.meaning) row.createSpan({ cls: "jpv-word-mean", text: w.meaning });
  }

  /** ☆ / ★ button, and the status buttons once the kanji is in the list. */
  renderStudy() {
    const box = this.studyBox;
    const k = this.studyK;
    const store = this.plugin.store;
    box.empty();
    const st = store.statusOf(k);
    const star = box.createEl("button", {
      cls: "jpv-star" + (st ? " is-on" : ""),
      text: st ? T.starOn : T.starOff,
      attr: { type: "button", "aria-pressed": String(!!st), title: T.starTitle },
    });
    star.addEventListener("click", () => store.setStatus(k, st ? "removed" : "new"));
    if (!st) return;
    const group = box.createDiv({
      cls: "jpv-status-group",
      attr: { role: "group", "aria-label": T.statusGroup },
    });
    for (const s of STUDY_STATUSES) {
      const b = group.createEl("button", {
        cls: "jpv-status" + (s === st ? " is-on" : ""),
        text: T.status[s],
        attr: { type: "button", "aria-pressed": String(s === st) },
      });
      b.addEventListener("click", () => store.setStatus(k, s));
    }
  }

  refreshStudy() {
    if (!this.studyBox) return;
    this.renderStudy();
    if (this.activeSpan && this.popup) this.placePopup(this.activeSpan);
  }

  row(el, label, value, cls, attr) {
    const r = el.createDiv({ cls: "jpv-pop-row" });
    r.createSpan({ cls: "jpv-pop-label", text: label });
    r.createSpan({ cls: cls || "", text: value, attr: attr || {} });
  }

  /** Obsidian detaches the viewer before onClose, and a detached element has no scroll position. */
  close() {
    this.saveScroll();
    super.close();
  }

  onClose() {
    this.releaseEscape();
    clearTimeout(this.showTimer);
    clearTimeout(this.hideTimer);
    if (this.onWheel) this.modalEl.removeEventListener("wheel", this.onWheel);
    if (this.offStudy) this.offStudy();
    this.offStudy = null;
    this.studyBox = null;
    if (this.popup) this.popup.remove();
    this.popup = null;
    this.component.unload();
    this.contentEl.empty();
  }
}

/* ------------------------------------------------------------------ */
/* Kanji list view                                                      */
/* ------------------------------------------------------------------ */

const LIST_VIEW = "kanji-zoom-list";
const POS_FILTERS = ["all", "noun", "verb", "adj", "other"];

class KanjiListView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.selected = null;
    this.posFilter = "all";
    this.hideMeaning = false;
    this.indexState = null; // null | { done, total }
    this.exampleToken = 0;
  }

  getViewType() {
    return LIST_VIEW;
  }

  getDisplayText() {
    return T.listTitle;
  }

  getIcon() {
    return "star";
  }

  onOpen() {
    const plugin = this.plugin;
    this.closed = false;
    this.ready = false;
    this.contentEl.empty();
    this.contentEl.addClass("jpv-list");
    this.offStore = plugin.store.onChange(() => this.render());
    // A note in the search folder changed: re-index 2s later (only changed notes are read)
    const onFile = (file, oldPath) => {
      const index = plugin.getVaultIndex();
      const md = (p) => typeof p === "string" && /\.md$/i.test(p) && index.inScope(p);
      if (file && (md(file.path) || md(oldPath))) this.scheduleRefresh();
    };
    for (const ev of ["create", "modify", "delete", "rename"]) {
      this.registerEvent(this.app.vault.on(ev, onFile));
    }
    this.render();
    return Promise.all([plugin.settingsReady, plugin.loadKanjiData()]).then(() => {
      if (this.closed) return;
      this.ready = true;
      this.render();
      this.refreshIndex();
    });
  }

  onClose() {
    this.closed = true;
    if (this.offStore) this.offStore();
    this.offStore = null;
    clearTimeout(this.refreshTimer);
    this.contentEl.empty();
    return Promise.resolve();
  }

  scheduleRefresh() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => this.refreshIndex(), 2000);
  }

  refreshIndex() {
    const index = this.plugin.getVaultIndex();
    this.indexState = { done: 0, total: 0 };
    this.renderStatus();
    return index
      .refresh((done, total) => {
        this.indexState = { done, total };
        this.renderStatus();
      })
      .catch((e) => console.error("[kanji-zoom] indexing failed", e))
      .then(() => {
        this.indexState = null;
        if (!this.closed) this.render();
      });
  }

  renderStatus() {
    if (!this.statusEl) return;
    const st = this.indexState;
    this.statusEl.setText(st ? (st.total ? T.indexing(st.done, st.total) : T.loading) : "");
  }

  render() {
    const root = this.contentEl;
    const plugin = this.plugin;
    const s = plugin.settings;
    const store = plugin.store;
    const index = plugin.getVaultIndex();
    if (this.closed) return;
    // Re-rendering must not jump the lists back to the top
    const scroll = {};
    for (const c of ["jpv-list-cards", "jpv-list-detail"]) {
      const el = root.querySelector ? root.querySelector("." + c) : null;
      if (el) scroll[c] = el.scrollTop;
    }
    root.empty();

    // --- toolbar ---
    const bar = root.createDiv({ cls: "jpv-list-bar" });
    const groupLabel = bar.createEl("label", { text: T.groupBy });
    const select = groupLabel.createEl("select", { cls: "dropdown" });
    for (const m of Object.keys(T.modes)) select.createEl("option", { text: T.modes[m], attr: { value: m } });
    const mode = T.modes[s.listGroup] ? s.listGroup : "status";
    select.value = mode;
    select.addEventListener("change", () => {
      s.listGroup = select.value;
      plugin.saveSettingsDebounced();
      this.render();
    });
    const showLabel = bar.createEl("label", { text: T.show });
    const levelSelect = showLabel.createEl("select", { cls: "dropdown" });
    for (const v of LEVEL_FILTERS) {
      const text = v === "all" ? T.levelAll : v === "none" ? T.levelNone : T.jlpt(v);
      levelSelect.createEl("option", { text, attr: { value: v } });
    }
    const want = LEVEL_FILTERS.indexOf(String(s.listLevel)) >= 0 ? String(s.listLevel) : "all";
    levelSelect.value = want;
    levelSelect.addEventListener("change", () => {
      s.listLevel = levelSelect.value;
      plugin.saveSettingsDebounced();
      this.render();
    });
    const hideLabel = bar.createEl("label", { text: T.hideMeaning });
    const hide = hideLabel.createEl("input", { attr: { type: "checkbox" } });
    hide.checked = this.hideMeaning;
    hide.addEventListener("change", () => {
      this.hideMeaning = hide.checked;
      this.render();
    });
    const refresh = bar.createEl("button", { text: T.refresh, attr: { type: "button" } });
    refresh.addEventListener("click", () => this.refreshIndex());
    this.statusEl = bar.createSpan({ cls: "jpv-list-status" });
    this.renderStatus();

    // Not loaded yet, or the list could not be read: never claim it is empty
    const notice = (text) => root.createDiv({ cls: "jpv-list-empty", text });
    if (!this.ready) return void notice(T.loading);
    if (store.blocked) return void notice(T.notices.loadFailed);
    if (store.locked) return void notice(T.notices.studyLocked);

    const level = (k) => levelOf(plugin.kanjiData, k);
    const shown = filterLevel(store.kanji, want, level);
    const groups = groupKanji(shown, mode, { count: (k) => index.count(k), level });
    if (!groups.length) {
      const any = Object.keys(store.kanji).some((k) => store.statusOf(k));
      return void notice(any ? T.levelEmpty : T.listEmpty);
    }
    const folder = String(s.searchFolder || "").trim();
    if (folder && !this.indexState && index.notes.size === 0) notice(T.noFolder(folder));
    root.createDiv({ cls: "jpv-list-legend", text: T.legend });
    if (this.selected && (!store.statusOf(this.selected) || !shown[this.selected])) this.selected = null;

    const body = root.createDiv({ cls: "jpv-list-body" + (this.selected ? " has-detail" : "") });

    // --- cards ---
    const cards = body.createDiv({ cls: "jpv-list-cards" });
    for (const g of groups) {
      if (mode === "status") {
        cards.createDiv({ cls: "jpv-list-group", text: `${T.status[g.key]} · ${g.items.length}` });
      } else if (mode === "level") {
        cards.createDiv({ cls: "jpv-list-group", text: `${g.key ? T.jlpt(g.key) : T.levelNone} · ${g.items.length}` });
      }
      const grid = cards.createDiv({ cls: "jpv-list-grid" });
      for (const k of g.items) {
        const st = store.statusOf(k);
        const n = index.count(k);
        const card = grid.createEl("button", {
          cls: `jpv-card is-${st}` + (k === this.selected ? " is-selected" : ""),
          attr: {
            type: "button",
            "aria-pressed": String(k === this.selected),
            "aria-label": T.cardLabel(k, T.status[st], n),
            title: `${T.status[st]} · ${T.seenIn(n)}`,
          },
        });
        card.createDiv({ cls: "jpv-card-char", text: k });
        card.createDiv({ cls: "jpv-card-meta", text: n ? String(n) : "·" });
        card.addEventListener("click", () => {
          this.selected = k;
          this.posFilter = "all";
          this.render();
        });
      }
    }

    // --- detail ---
    const detail = body.createDiv({ cls: "jpv-list-detail" });
    if (this.selected) this.renderDetail(detail, this.selected);
    else detail.createDiv({ cls: "jpv-list-hint", text: T.pickOne });

    if (cards.scrollTop !== undefined) {
      if (scroll["jpv-list-cards"]) cards.scrollTop = scroll["jpv-list-cards"];
      if (scroll["jpv-list-detail"] && this.selected === this.scrolledFor) {
        detail.scrollTop = scroll["jpv-list-detail"];
      }
    }
    this.scrolledFor = this.selected;
  }

  /** Hidden text the user can reveal with a click, Enter or Space. */
  hideable(el) {
    if (!this.hideMeaning) return;
    el.addClass("jpv-hidden-text");
    el.setAttr("tabindex", "0");
    el.setAttr("role", "button");
    el.setAttr("aria-label", T.showMeaning);
    const reveal = () => {
      el.removeClass("jpv-hidden-text");
      el.removeAttribute("role");
      el.removeAttribute("aria-label");
      el.removeAttribute("tabindex");
    };
    el.addEventListener("click", reveal);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        reveal();
      }
    });
  }

  /**
   * Open an example's note at its line. Reuses a tab that already shows the note,
   * then the tab the last example opened, and only otherwise opens a new tab
   * (the list itself must stay open).
   */
  openExample(item) {
    const ws = this.app.workspace;
    const leaves = ws.getLeavesOfType("markdown");
    const showing = leaves.find((l) => l.view && l.view.file && l.view.file.path === item.file.path);
    const eState = typeof item.line === "number" ? { line: item.line } : undefined;
    if (showing) {
      ws.setActiveLeaf(showing, { focus: true });
      if (eState && showing.view.setEphemeralState) showing.view.setEphemeralState(eState);
      return Promise.resolve();
    }
    const reuse = this.exampleLeaf && leaves.indexOf(this.exampleLeaf) >= 0 ? this.exampleLeaf : null;
    const leaf = reuse || ws.getLeaf("tab");
    this.exampleLeaf = leaf;
    return Promise.resolve(leaf.openFile(item.file, { active: true, eState }));
  }

  renderDetail(el, k) {
    const plugin = this.plugin;
    const s = plugin.settings;
    const store = plugin.store;
    const index = plugin.getVaultIndex();
    const info = plugin.kanjiData ? plugin.kanjiData[k] : null;

    const back = el.createEl("button", { cls: "jpv-list-back", text: "← " + T.back, attr: { type: "button" } });
    back.addEventListener("click", () => {
      this.selected = null;
      this.render();
    });

    const head = el.createDiv({ cls: "jpv-pop-head" });
    head.createDiv({ cls: "jpv-pop-char", text: k });
    const meta = head.createDiv({ cls: "jpv-pop-meta" });
    if (info && showKoreanOf(s) && info.ko && info.ko.length) {
      meta.createDiv({ cls: "jpv-pop-ko", text: `${info.ko.join(", ")}  (${T.koReading})` });
    }
    const mean = info ? meaningsOf(info, meaningLangOf(s)) : null;
    if (mean && mean.list.length) {
      this.hideable(meta.createDiv({ cls: "jpv-pop-headline", text: mean.list.slice(0, HEADLINE_MEANINGS).join(", ") }));
    }
    const n = index.count(k);
    meta.createDiv({ cls: "jpv-list-seen", text: T.seenIn(n) });

    // status buttons + remove
    const st = store.statusOf(k);
    const group = el.createDiv({ cls: "jpv-status-group", attr: { role: "group", "aria-label": T.statusGroup } });
    for (const x of STUDY_STATUSES) {
      const b = group.createEl("button", {
        cls: "jpv-status" + (x === st ? " is-on" : ""),
        text: T.status[x],
        attr: { type: "button", "aria-pressed": String(x === st) },
      });
      b.addEventListener("click", () => store.setStatus(k, x));
    }
    const rm = group.createEl("button", { cls: "jpv-list-remove", text: T.remove, attr: { type: "button" } });
    rm.addEventListener("click", () => store.setStatus(k, "removed"));

    if (info) {
      if (info.on && info.on.length) this.row(el, T.on, info.on.join("、"));
      if (info.kun && info.kun.length) this.row(el, T.kun, info.kun.join("、"));
    }

    // words, filtered by part of speech
    const words = this.cached("words", k, () =>
      index.words(k).map((w) => Object.assign({ groups: posGroups(w.pos) }, w))
    );
    const sec = el.createDiv({ cls: "jpv-pop-section" });
    sec.createDiv({ cls: "jpv-pop-section-title", text: T.words });
    if (!words.length) {
      sec.createDiv({ cls: "jpv-empty", text: T.noWords });
    } else {
      const present = POS_FILTERS.filter((f) => f === "all" || words.some((w) => w.groups.indexOf(f) >= 0));
      if (present.length > 2) {
        const chips = sec.createDiv({ cls: "jpv-pos-filter" });
        for (const f of present) {
          const c = chips.createEl("button", {
            cls: "jpv-pos-chip" + (f === this.posFilter ? " is-on" : ""),
            text: T.pos[f],
            attr: { type: "button", "aria-pressed": String(f === this.posFilter) },
          });
          c.addEventListener("click", () => {
            this.posFilter = f;
            this.render();
          });
        }
      }
      const shown = words.filter((w) => this.posFilter === "all" || w.groups.indexOf(this.posFilter) >= 0);
      for (const w of shown.slice(0, 30)) {
        const row = sec.createDiv({ cls: "jpv-word" });
        row.createSpan({ cls: "jpv-word-jp", text: w.word });
        if (w.reading) row.createSpan({ cls: "jpv-word-reading", text: w.reading });
        if (w.pos) row.createSpan({ cls: "jpv-word-pos", text: w.pos });
        if (w.meaning) this.hideable(row.createSpan({ cls: "jpv-word-mean", text: w.meaning }));
      }
    }

    // example sentences (read from the notes on demand)
    const ex = el.createDiv({ cls: "jpv-pop-section" });
    ex.createDiv({ cls: "jpv-pop-section-title", text: T.examples });
    const list = ex.createDiv({ cls: "jpv-examples", text: T.loading });
    const token = ++this.exampleToken;
    this.cached("examples", k, () => index.examples(k, 5)).then((items) => {
      if (this.closed || token !== this.exampleToken || !list.isConnected) return;
      list.empty();
      if (!items.length) {
        list.createDiv({ cls: "jpv-empty", text: T.noExamples });
        return;
      }
      for (const item of items) {
        const row = list.createDiv({ cls: "jpv-example" });
        const line = row.createDiv({ cls: "jpv-example-text" });
        const put = (parent, p) =>
          parent.createSpan({ cls: p.hit ? "jpv-example-hit" : "", text: p.text });
        for (const seg of exampleSegments(item.text, k)) {
          if (!seg.ruby) {
            put(line, seg);
            continue;
          }
          const ruby = line.createEl("ruby");
          for (const p of seg.ruby) put(ruby, p);
          ruby.createEl("rt", { text: seg.rt });
        }
        if (item.translation) this.hideable(row.createDiv({ cls: "jpv-example-tr", text: item.translation }));
        const link = row.createEl("a", {
          cls: "jpv-example-link",
          text: item.file.basename,
          attr: { href: "#", title: T.openNote },
        });
        link.addEventListener("click", (evt) => {
          evt.preventDefault();
          this.openExample(item).catch((e) => console.error("[kanji-zoom] could not open note", e));
        });
      }
    });
  }

  row(el, label, value) {
    const r = el.createDiv({ cls: "jpv-pop-row" });
    r.createSpan({ cls: "jpv-pop-label", text: label });
    r.createSpan({ text: value });
  }

  /** Words and examples per kanji, reused until the index changes. */
  cached(kind, k, make) {
    const version = this.plugin.getVaultIndex().version;
    if (!this.cache || this.cache.version !== version) this.cache = { version, map: new Map() };
    const key = kind + ":" + k;
    if (!this.cache.map.has(key)) this.cache.map.set(key, make());
    return this.cache.map.get(key);
  }
}

/* ------------------------------------------------------------------ */
/* Plugin                                                               */
/* ------------------------------------------------------------------ */

/**
 * Put our header button directly left of the reading/editing (book ↔ pen) toggle.
 * Header actions are laid out as [...plugin actions, mode toggle, more options].
 */
function placeBeforeModeToggle(view, el) {
  const actions = el.parentElement;
  if (!actions) return;
  let mode = view.modeButtonEl;
  if (!mode || mode.parentElement !== actions) {
    const others = Array.from(actions.children).filter((c) => c !== el);
    mode = others.length >= 2 ? others[others.length - 2] : others[others.length - 1];
  }
  if (mode && el.nextElementSibling !== mode) actions.insertBefore(el, mode);
}

class JpViewerPlugin extends Plugin {
  onload() {
    this.kanjiData = null;
    this.kanjiLoading = null;
    this.actionEls = [];
    this.saveTimer = null;
    this.scrollMemory = new Map();
    // Register everything synchronously with defaults, then merge saved settings
    // into the same object (modals/settings tab keep a reference to it).
    this.settings = Object.assign({}, DEFAULT_SETTINGS);
    this.store = new SettingsStore({
      settings: this.settings,
      load: () => this.readData(),
      save: (data) => this.saveData(data),
      notify: (kind) => new Notice(T.notices[kind], 10000),
    });
    this.settingsReady = this.store.init();

    this.vaultIndex = null;
    this.registerView(LIST_VIEW, (leaf) => new KanjiListView(leaf, this));

    this.addRibbonIcon("zoom-in", T.open, () => this.openActive());

    this.addCommand({
      id: "open-viewer",
      name: T.cmdOpen, // Obsidian already prefixes the plugin name
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md") return false;
        if (!checking) this.openFile(file);
        return true;
      },
    });

    this.addCommand({
      id: "open-kanji-list",
      name: T.cmdList,
      callback: () => this.openKanjiList(),
    });
    this.addCommand({ id: "export-kanji-list", name: T.cmdExport, callback: () => this.exportKanjiList() });
    this.addCommand({ id: "import-kanji-list", name: T.cmdImport, callback: () => this.importKanjiList() });

    // Button in each note's header action bar
    this.app.workspace.onLayoutReady(() => this.addActions());
    this.registerEvent(this.app.workspace.on("layout-change", () => this.addActions()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.addActions()));

    // Reading view: small button next to h1~h3
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (!this.settings.sectionButtons) return;
      const h = el.querySelector("h1, h2, h3");
      if (!h || h.querySelector(".jpv-section-btn")) return;
      const btn = document.createElement("button");
      btn.className = "jpv-section-btn";
      btn.textContent = "🔍";
      btn.setAttribute("aria-label", T.openSection);
      btn.addEventListener("click", async (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        const info = ctx.getSectionInfo(el);
        const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
        if (!file) return;
        const full = await this.app.vault.cachedRead(file);
        const md = info ? sliceSection(full, info.lineStart) : full;
        const heading = info ? full.split(/\r?\n/)[info.lineStart] : "";
        new JpViewerModal(this, file, md, full, heading).open();
      });
      h.appendChild(btn);
    });

    this.addSettingTab(new JpViewerSettingTab(this.app, this));
  }

  /**
   * loadData() can return null for a data.json it could not parse. Treat that as
   * unreadable (never as "no data"), so a save cannot replace the user's file.
   */
  readData() {
    return this.loadData().then((data) => {
      if (data !== null && data !== undefined) return data;
      const adapter = this.app.vault.adapter;
      const path = `${this.manifest.dir}/data.json`;
      return adapter.exists(path).then((exists) => {
        if (!exists) return null;
        return adapter.read(path).then((text) => {
          const s = String(text || "").trim();
          if (s === "" || s === "null") return null;
          throw new Error("data.json exists but could not be parsed");
        });
      });
    });
  }

  /** data.json was changed by sync. */
  onExternalSettingsChange() {
    // A pending debounced save holds newer settings; keep them.
    this.store.reload(!!this.saveTimer);
  }

  onunload() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.store.save();
    }
    for (const el of this.actionEls) el.remove();
    this.actionEls = [];
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf.view) delete leaf.view.__jpvAction;
    });
  }

  addActions() {
    this.app.workspace.iterateAllLeaves((leaf) => {
      try {
        const view = leaf.view;
        if (!(view instanceof MarkdownView)) return;
        let el = view.__jpvAction;
        if (!el || !el.isConnected) {
          el = view.addAction("zoom-in", T.open, () => {
            if (view.file) this.openFile(view.file);
          });
          el.addClass("jpv-action");
          view.__jpvAction = el;
          this.actionEls.push(el);
        }
        placeBeforeModeToggle(view, el);
      } catch (e) {
        console.error("[kanji-zoom] could not add header button", e);
      }
    });
  }

  openActive() {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== "md") {
      new Notice(T.noNote);
      return;
    }
    this.openFile(file);
  }

  /** Write the kanji list to a note at the vault root (rewritten on each export). */
  exportKanjiList() {
    const vault = this.app.vault;
    const path = T.exportFile;
    return this.settingsReady
      .then(() => {
        const store = this.store;
        if (store.blocked || store.locked) {
          new Notice(T.notices[store.blocked ? "loadFailed" : "studyLocked"], 10000);
          return;
        }
        const text = exportStudy(store.kanji, UI_LANG);
        const file = vault.getAbstractFileByPath(path);
        const n = Object.keys(store.kanji).filter((k) => store.statusOf(k)).length;
        return (file ? vault.modify(file, text) : vault.create(path, text)).then(() => {
          new Notice(T.exported(path, n));
        });
      })
      .catch((e) => {
        console.error("[kanji-zoom] export failed", e);
        new Notice(T.notices.saveFailed, 10000);
      });
  }

  /** Read the active note if it holds an export, else the default export note. */
  importKanjiList() {
    const vault = this.app.vault;
    const active = this.app.workspace.getActiveFile();
    const candidates = [active, vault.getAbstractFileByPath(T.exportFile)].filter(
      (f) => f && f.extension === "md"
    );
    const tryNext = (i) => {
      if (i >= candidates.length) return Promise.resolve({ ok: false, missing: true });
      return vault.read(candidates[i]).then((text) => {
        const r = parseExport(text);
        return r.missing ? tryNext(i + 1) : r;
      });
    };
    return this.settingsReady
      .then(() => tryNext(0))
      .then((r) => {
        if (!r.ok) return void new Notice(r.missing ? T.importNothing : T.importBad, 10000);
        return this.store.importStudy(r.kanji).then((c) => {
          if (c) new Notice(T.imported(c.added, c.updated));
        });
      })
      .catch((e) => console.error("[kanji-zoom] import failed", e));
  }

  getVaultIndex() {
    if (!this.vaultIndex) this.vaultIndex = new VaultIndex(this.app, () => this.settings.searchFolder);
    return this.vaultIndex;
  }

  openKanjiList() {
    const ws = this.app.workspace;
    const existing = ws.getLeavesOfType(LIST_VIEW)[0];
    if (existing) {
      ws.revealLeaf(existing);
      return Promise.resolve();
    }
    const leaf = ws.getLeaf("tab");
    return leaf.setViewState({ type: LIST_VIEW, active: true }).then(() => ws.revealLeaf(leaf));
  }

  async openFile(file) {
    const md = await this.app.vault.cachedRead(file);
    new JpViewerModal(this, file, md, md).open();
  }

  loadKanjiData() {
    if (this.kanjiData) return Promise.resolve();
    if (EMBEDDED_KANJI) {
      this.kanjiData = EMBEDDED_KANJI;
      return Promise.resolve();
    }
    // Dev fallback: unbuilt source next to a kanji.json file
    if (this.kanjiLoading) return this.kanjiLoading;
    this.kanjiLoading = this.app.vault.adapter
      .read(`${this.manifest.dir}/kanji.json`)
      .then((txt) => {
        this.kanjiData = JSON.parse(txt);
      })
      .catch((err) => console.error("[kanji-zoom] kanji data not found", err));
    return this.kanjiLoading;
  }

  saveSettingsDebounced() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      this.store.save();
    }, 400);
  }
}

class JpViewerSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    const s = this.plugin.settings;
    const save = () => this.plugin.saveSettingsDebounced();
    containerEl.empty();

    new Setting(containerEl)
      .setName(T.sFontSize)
      .setDesc(T.sFontSizeDesc)
      .addSlider((sl) =>
        sl
          .setLimits(MIN_SIZE, MAX_SIZE, 2)
          .setValue(s.fontSize)
          .setDynamicTooltip()
          .onChange((v) => {
            s.fontSize = v;
            save();
          })
      );

    new Setting(containerEl)
      .setName(T.sFont)
      .setDesc(T.sFontDesc)
      .addDropdown((d) => {
        for (const [id, label] of Object.entries(T.fonts)) d.addOption(id, label);
        d.setValue(viewerFontOf(s)).onChange((v) => {
          s.viewerFont = v;
          save();
        });
      });

    new Setting(containerEl)
      .setName(T.sFurigana)
      .setDesc(T.sFuriganaDesc)
      .addToggle((t) =>
        t.setValue(s.showFurigana).onChange((v) => {
          s.showFurigana = v;
          save();
        })
      );

    new Setting(containerEl)
      .setName(T.sSection)
      .setDesc(T.sSectionDesc)
      .addToggle((t) =>
        t.setValue(s.sectionButtons).onChange((v) => {
          s.sectionButtons = v;
          save();
        })
      );

    new Setting(containerEl)
      .setName(T.sMeanings)
      .setDesc(T.sMeaningsDesc)
      .addToggle((t) =>
        t.setValue(s.showMeanings).onChange((v) => {
          s.showMeanings = v;
          save();
        })
      );

    new Setting(containerEl)
      .setName(T.sMeaningLang)
      .setDesc(T.sMeaningLangDesc)
      .addDropdown((d) => {
        d.addOption("auto", T.auto);
        for (const [code, label] of Object.entries(MEANING_LANGS)) d.addOption(code, label);
        d.setValue(s.meaningLang || "auto").onChange((v) => {
          s.meaningLang = v;
          save();
        });
      });

    new Setting(containerEl)
      .setName(T.sKorean)
      .setDesc(T.sKoreanDesc)
      .addToggle((t) =>
        t.setValue(showKoreanOf(s)).onChange((v) => {
          s.showKorean = v;
          save();
        })
      );

    new Setting(containerEl)
      .setName(T.sFolder)
      .setDesc(T.sFolderDesc)
      .addText((tx) =>
        tx
          .setPlaceholder("Japanese/")
          .setValue(s.searchFolder || "")
          .onChange((v) => {
            s.searchFolder = v.trim();
            save();
            for (const leaf of this.app.workspace.getLeavesOfType(LIST_VIEW)) {
              if (leaf.view && leaf.view.scheduleRefresh) leaf.view.scheduleRefresh();
            }
          })
      );

    new Setting(containerEl)
      .setName(T.sBackup)
      .setDesc(T.sBackupDesc)
      .addButton((b) => b.setButtonText(T.exportBtn).onClick(() => this.plugin.exportKanjiList()))
      .addButton((b) => b.setButtonText(T.importBtn).onClick(() => this.plugin.importKanjiList()));

    new Setting(containerEl)
      .setName(T.sSupport)
      .setDesc(T.sSupportDesc)
      .addButton((b) =>
        b
          .setButtonText("☕ Buy Me a Coffee")
          .setCta()
          .onClick(() => window.open(FUNDING_URL))
      );
  }
}

module.exports = JpViewerPlugin;
module.exports.__test = {
  exportStudy,
  parseExport,
  exampleSegments,
  KanjiListView,
  extractSentences,
  posGroups,
  VaultIndex,
  groupKanji,
  filterLevel,
  levelOf,
  LEVEL_FILTERS,
  SettingsStore,
  parseStudy,
  mergeStudy,
  isStudyKanji,
  buildNoteDictionary,
  wordAt,
  popupPlace,
  wheelZoomStep,
  rememberScroll,
  scrollRatioOf,
  sliceSection,
  stripReadings,
  JpViewerModal,
  tokenizeReadings,
  placeBeforeModeToggle,
  meaningsOf,
  meaningLangOf,
  showKoreanOf,
  viewerFontOf,
  STRINGS,
  DEFAULT_SETTINGS,
  EMBEDDED_KANJI,
  UI_LANG,
};
