# KataGo integration: proposal and implementation plan

Working document for branch `1147-katago-integration`, written 2026-12-13. A new
session should read this file, then continue at the first unchecked item under
[Progress](#progress).

Reviewable copy of the proposal:
https://claude.ai/artifact/Q8rcng38SQXC5YpZWKsisr

## Requirements (from the user)

1. Download the KataGo engine automatically and choose which one to use.
2. Download network weights automatically too.
3. Play against human-like models.
4. Game analysis (win rate, score) is always done by the strong model, whatever
   the opponent is.

Coding structure and style must fit the project. Reference implementation:
KaTrain, checked out at `../katrain` (`katrain/gui/popups.py`,
`katrain/core/engine.py`, `katrain/core/ai.py`).

## Proposal (user experience)

A **KataGo** tab in Preferences, next to Engines:

```
 General | Themes | Engines | KataGo

 DOWNLOADS
  Program
    (*) CPU, modern (AVX2)    42 MB   Recommended   [Installed]
    ( ) GPU (OpenCL)          41 MB                 [Download]
    ( ) CPU, older machines   42 MB                 [Download]
    ( ) Use my own katago...                        [Browse...]
  Networks
    Analysis      Small b10        38 MB  Recommended [Installed]
                  Medium b10       94 MB              [Download]
                  Large b11       212 MB              [Download]
                  Latest strongest 262 MB (date)      [Download]
    Human-like    b18 human        99 MB              [progress 63%  x]

 ANALYSIS ENGINE  (one, used for all games)
    Network [Small b10]

 CONFIGURE ENGINE
    Type      (*) Human-like   ( ) Full strength
    Imitates  (*) Rank [5 kyu]  style [modern]
              ( ) Pro player of [1950]
    Name      [KataGo Human 5k        ]
                               [Test]   [Add to Engines]
```

- **Quick setup:** one button on first visit downloads the recommended program,
  the small network and the human network (about 180 MB).
- **Downloads** show progress, can be cancelled, are checksum-verified, can be
  deleted, and live in Sabaki's data folder. KataGo is not bundled with Sabaki.
- **Rank** is 20k to 9d; **style** is modern or pre-AI; pro years are 1800-2023.
- **Full strength** choose a network and a thinking level (Fast, Normal,
  Strong).
- **Test** starts the engine once and reports success or the real error. GPU
  first-run tuning happens here.
- **Add to Engines** creates an ordinary entry in the Engines tab.

### Playing and analysis

- Attaching a KataGo entry also attaches **KataGo Analysis** and makes it the
  Analyzer. If the user already chose another Analyzer, leave it.
- A human-like or weakened KataGo entry can never be the Analyzer.
- Black/White assignment works as today.
- Two KataGo processes run: opponent and analyzer.
- The opponent waits briefly until the analyzer has looked at the user's move,
  so the graph has no gaps.
- Board hints follow the existing **Show Analysis** setting.
- One analysis engine is shared by all opponents. No **Play now** button in the
  first version.

### Newer versions

All checks happen only when the tab is opened; offline shows what is installed.

- **Latest strongest network:** from
  `https://katagotraining.org/api/networks/get_strongest/`. Show its date and
  "Newer available".
- **Programs:** from KataGo's GitHub releases. Each program type shows the
  newest release that has it (1.18.2 has CUDA builds only). If the check fails
  or asset names change, fall back to the built-in 1.18.1 list.
- **Human-like network:** also from GitHub releases, matched by "human" and
  `.bin.gz` in the asset name.
- **Small, Medium, Large** are a fixed list.
- Nothing switches automatically. Old versions stay installed. After **Test**
  passes on a new program, offer to move KataGo engines and the analyzer to it.
  Warn before deleting a network that an engine uses.

### Platforms and scope

- macOS: no official binary. Use `brew install katago` and "Use my own katago".
  Network downloads still work.
- CUDA/TensorRT need NVIDIA libraries installed separately; say so in the tab.
- Not included: remote engines, training contribution, KaTrain's other AI styles
  and teaching features.

## Implementation plan

The user approved asking for this to be recorded before implementation; the four
choices above (one entry per rank, visible analyzer setting, hints unchanged, no
Play now) are the recommendations and were not objected to.

### Facts that shape the code

- Renderer has `nodeIntegration: true`. Download with Node `https` (follow
  redirects), not `fetch`, because of CORS on release assets.
- `src/setting.js` load **deletes keys not in `defaults`**: add every `katago.*`
  key there.
- `EnginesTab`/`EngineItem` in `PreferencesDrawer.js` rebuild entries as
  `{name, path, args, commands}`. A new `katago` field (role, weak, ids) must be
  preserved there, or it is lost on edit.
- The `PreferencesDrawer` tab list is hardcoded to
  `['general', 'themes', 'engines']`.
- Engine args go through `argv-split`: quote paths, and check Windows
  backslashes.
- Need a direct unzip dependency (for example `fflate`). Extract the whole zip
  (Windows needs the DLLs), `chmod 755` the Linux binary.
- Check how the renderer can read the user data directory (`src/preload.js`,
  `window.sabaki.setting`).
- `toggle analysis` in `menu.js` falls back to the last or first
  analysis-capable engine: it must skip weak KataGo engines. Same for "Set as
  Analyzer" in `openEngineActionMenu` and `startAnalysis` in `sabaki.js`.
- Analysis of a new position is delayed by `game.navigation_analysis_delay` (500
  ms). The "wait for analyzer" step must call `analyzeMove` at once and wait for
  enough visits, with a timeout. Applies to `makeMove` replies and engine games.
- Release zips ship `default_gtp.cfg` and `gtp_human5k_example.cfg`. Use them
  with `-override-config` instead of writing configs.
- Flatpak runs engines on the host via `flatpak-spawn` (see `enginesyncer.js`).

### Engine arguments

- Human-like:
  `gtp -model <small net> -human-model <human> -config gtp_human5k_example.cfg -override-config humanSLProfile=rank_5k`
  (`preaz_5k` for pre-AI, `proyear_1950` for pro).
- Full strength:
  `gtp -model <net> -config default_gtp.cfg -override-config maxVisits=N` (start
  with Fast 50, Normal 250, Strong 1000; Fast and Normal count as weak).
- Analyzer: `gtp -model <analysis net> -config default_gtp.cfg`, built from
  settings at attach time, not stored in `engines.list`.
- Consider overriding `numSearchThreads` (two processes share the CPU),
  `homeDataDir` and `logDir`.

### This machine

Ubuntu, 8 threads, Intel Iris Xe with no OpenCL driver found, so test with the
`eigenavx2` build. `libzip.so.5` is present. Not yet verified that the Linux
`katago` binary starts (it may be an AppImage that needs FUSE).

### Models

- Small `b10c384h6nbttflrs.bin.gz`, Medium
  `b10c512h8nbt3tflrs-fson-silu-rsnh.bin.gz`, Large
  `b11c768h12nbt3tflrs-fson-silu.bin.gz`, all under
  `https://github.com/lightvector/KataGo/releases/download/v1.17.1/`
- Human:
  `https://github.com/lightvector/KataGo/releases/download/v1.15.0/b18c384nbt-humanv0.bin.gz`
- Programs:
  `https://github.com/lightvector/KataGo/releases/download/v1.18.1/katago-v1.18.1-<backend>-<windows|linux>-x64.zip`

## Progress

- [x] Research (Sabaki, KaTrain, KataGo)
- [x] Proposal reviewed with the user
- [x] 1. `src/modules/katago/`: catalog, release lookup, download/verify/unzip,
      engine entry builder; `test/katagoTests.js`
- [x] 2. Real KataGo 1.18.1 (eigenavx2) starts and answers GTP with the built
      analyzer and human-like arguments. Speed measurements are not required
      (user decision, 2026-12-13).
- [x] 3. KataGo preferences tab (`src/components/drawers/`), settings, styles
- [x] 4. Analyzer behaviour in `sabaki.js` and `menu.js`, including the wait
- [ ] 5. Update checks and moving engines to a new version
- [ ] 6. `docs/guides/engines.md`, `npm test`, `npm run bundle`,
      `npm run format`, try it in the app

Status 2026-12-13: steps 1-4 are written, unit tests pass and `npm run bundle`
compiles. The app has **not** been tried by hand. Step 5 is partly done: update
checks and "Use this program for my KataGo engines" are in the tab; the latter
does not require **Test** to pass first as the proposal says. Nothing is
committed.

Next: the user tries it with `npm start`. Under heavy CPU load a human-like
reply did not finish within 2 minutes; if it is slow on an idle machine, revisit
the small network.

## Done: engine configuration moved to the Engines tab

Approved and built 2026-12-13; replaces "Configure engine", "Add to Engines" and
"Use this program for my KataGo engines" above. **Add KataGo** in the Engines
tab adds a card (`KataGoEngineItem.js`) edited in place. Choices are stored in
`entry.katago`; `path` and `args` are rebuilt from them on every change and on
attach (`updateEngine` in `src/modules/katago/index.js`), so cards follow the
selected program. Not yet tried by hand.

Still open: the user wants to revisit the length of the KataGo tab. Suggested:
Analysis engine at the top, Program collapsed to one line once installed.

2026-12-13: the KataGo tab was redone from the user's screenshot feedback:
two-column grids for programs (3 rows) and networks, fixed-width buttons in two
slots, dots between info items, analysis engine on one row. Built, not yet seen
on screen (headless Electron crashed on startup); awaiting the user's review.

2026-12-13: user decided the KataGo analyzer is never a player and opponents
always run as a second instance (no single-instance mode). It is left out of the
New game player menu, can't be set as Black/White, and engine games skip it.

2026-12-13: second screenshot feedback applied: buttons now sit right after a
fixed-width (23em) text column in both grids, with divider lines between the
sections and more compact rows. Awaiting the user's review.

2026-12-13: the analysis engine picker moved from the KataGo tab to the Engines
tab (`AnalyzerSelect.js`, setting `engines.analyzer`; null means the strong
KataGo). It also lists other full strength engines. Toggle Analysis attaches the
picked engine (`sabaki.toggleAnalysis`). The work up to then is commit
`46fe1792`.
