# JLPT level list

`data/jlpt.json`, and the `n` field (5 = N5 … 1 = N1) it adds to `data/kanji.json` and the
built `main.js`, comes from the JLPT kanji lists by **Jonathan Waller**,
[JLPT Resources](https://www.tanos.co.uk/jlpt/). His
[sharing terms](https://web.archive.org/web/20260809155544/https://www.tanos.co.uk/jlpt/sharing/)
allow reuse, including commercial use, under Creative Commons Attribution (CC BY), with credit.

The lists were downloaded from [kanjiapi.dev](https://kanjiapi.dev/) (`/v1/kanji/jlpt-1` …
`jlpt-5`) on 2026-12-17: N5 79, N4 166, N3 367, N2 367, N1 1,232 kanji.

The JLPT has published no official kanji list since 2010, so these levels are unofficial and
shown as a study guide only.

Changes made: the five lists were combined into one JSON file, grouped by level.
