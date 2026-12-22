# Kanji Zoom

![A magnifying glass over a printed Japanese study note; inside the lens the kanji and its furigana are large and clear](docs/hero.jpg)

Read Japanese study notes in Obsidian with larger text, furigana, and offline kanji lookups. Save the kanji you want to learn, and review them with words and example sentences taken from your own notes.

![Kanji Zoom demo: open the zoom view, drag the slider to resize the text, hover a kanji, save it to your kanji list, and review words and example sentences from your notes](docs/kanji-zoom-demo.gif)

## Features

- **Zoom viewer**: open any note full screen and drag a slider to set the text from 18 to 72 px. The line you are reading stays in place.
- **Furigana**: readings written as `参加(さんか)` appear above the kanji.
- **Kanji popup**: hover or tap a kanji to see the word's reading and the meaning you wrote in your note, then the kanji's own readings and meanings. Works offline.
- **Kanji list**: save kanji with one click, track each one as *New*, *Learning*, or *Known*, and see the words and example sentences your notes already contain.

## Install

In Obsidian, go to **Settings → Community plugins → Browse**, search for **Kanji Zoom**, then select **Install** and **Enable**. [View the community listing](https://community.obsidian.md/plugins/kanji-zoom).

<details>
<summary>Manual installation</summary>

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](../../releases/latest).
2. Copy them into `<your vault>/.obsidian/plugins/kanji-zoom/`.
3. Reload Obsidian and enable **Kanji Zoom** under **Settings → Community plugins**.

</details>

## Read a note

1. Click the magnifier in the top-right corner of a note to open the viewer. You can also use the ribbon magnifier or the **Kanji Zoom: Open current note** command. In Reading view, the magnifier next to an H1–H3 heading opens just that section.
2. Drag the slider in the toolbar to resize the text. Select **Aa** to change the line height and the Japanese font (Gothic or Mincho). The viewer remembers these settings.
3. Turn on **Furigana** to show readings such as `参加(さんか)` or `参加（さんか）` above the kanji.
4. Hover over a kanji, or tap it on mobile, to open its popup. It opens above the word so the next line stays visible. On a phone it opens at the bottom of the screen.

![Kanji popup for 交渉 with its reading, the meaning from the note, and the kanji's readings, level, and status buttons](docs/popup2.png)

On desktop, press `+` or `-` to resize text, or hold `Cmd` / `Ctrl` while scrolling. Trackpad pinch also works. Press `Esc` to close the kanji popup or the **Aa** panel, and again to close the viewer. Drag the toolbar to move the window. When you open the same note again during a session, the viewer returns to where you stopped reading.

## Build your kanji list

1. In the kanji popup, select **☆ Add** to save the kanji. Then pick **New**, **Learning**, or **Known** to track your progress.
2. Select **★** in the viewer toolbar, or run **Kanji Zoom: Open kanji list**, to open the list in a tab.
3. Cards are grouped by status. You can also group them by JLPT level (N5 to N1), most recently added or most seen, and show only one level. The number on a card is how many notes the kanji appears in.
4. Select a card to see:
   - the words that use the kanji in your notes, with readings and meanings, filterable by part of speech;
   - example sentences from your notes with furigana, the kanji highlighted, and a link that opens the note at that sentence.
5. Turn on **Hide meanings** to quiz yourself. Select a hidden meaning to reveal it.

By default the list reads every note in your vault. To limit it to your Japanese notes, set **Notes to search** to a folder in the settings.

### Back up your list

Your list is saved with the plugin's settings. To keep a copy with your notes, use **Settings → Kanji Zoom → Back up the kanji list → Export**, or the **Export kanji list to a note** command. This writes a `Kanji list.md` note at the root of your vault.

**Import** merges a list back from that note, or from whichever exported note is open. For each kanji, the newer record wins. Nothing is deleted.

## Kanji lookups and languages

The built-in KANJIDIC2 dictionary covers about 3,000 kanji and works offline. The popup shows on and kun readings, meanings, stroke count, school grade, and the JLPT level (N5 to N1) when the kanji is on the level list. There is no official JLPT kanji list, so the levels come from Jonathan Waller's unofficial list.

Meanings are available in English, French, Spanish, and Portuguese. Kanji Zoom follows Obsidian's language by default, and you can choose a dictionary language in the settings. Missing translations fall back to English. The interface is available in English and Korean. When Obsidian is set to Korean, Korean hanja readings are shown by default.

## Format your study notes

Kanji Zoom works with any note, and it doesn't need a special format. Notes that follow these patterns give it more to show:

- **Vocabulary tables**: the popup and the kanji list read words from tables with these headers.

  | Column | Recognised headers |
  | --- | --- |
  | Word | `단어`, `語`, `word`, `kanji` (otherwise the first column) |
  | Reading | `읽기`, `読み`, `reading` |
  | Part of speech | `품사`, `品詞`, `pos` |
  | Meaning | `뜻`, `의미`, `意味`, `meaning`, `translation` |

- **Inline readings**: `参加(さんか)` adds the word and its reading.
- **Grammar headings**: `## 문법: ～を問(と)わず — ~을 따지지 않고` is read as `word — meaning`.
- **Example sentences**: Japanese sentences in paragraphs, lists, and table cells are collected as examples. A translation in parentheses right after a sentence is shown below it.

See [`samples/`](samples/) for an example note.

## Privacy

Kanji Zoom runs entirely inside Obsidian. It makes no network requests and doesn't collect any data. It reads your notes only to show words and examples, and it writes to your vault only when you export your kanji list.

## Development

Run `python3 tools/check.py` to build the plugin, check Obsidian compatibility, and run the tests. Edit `src/main.js` for plugin changes. The build generates `main.js` from the source and the dictionary data.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and [PUBLISHING.md](PUBLISHING.md) for the release process.

## Support

If Kanji Zoom helps with your studies, you can [buy me a coffee](https://buymeacoffee.com/kikyung).

## License

- Code: [MIT](LICENSE)
- Kanji data: [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) © Electronic Dictionary Research and Development Group, used under [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html). See [data/LICENSE-KANJIDIC2.md](data/LICENSE-KANJIDIC2.md).
- JLPT levels (N5 to N1): Jonathan Waller's [JLPT Resources](https://www.tanos.co.uk/jlpt/), used under CC BY, via [kanjiapi.dev](https://kanjiapi.dev/). See [data/LICENSE-JLPT.md](data/LICENSE-JLPT.md).
