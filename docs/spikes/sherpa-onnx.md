# Spike: sherpa-onnx WASM runtime model loading

Date 2026-12-11. Question (PLAN §0, §4.2): can one sherpa-onnx WASM build load models **at runtime** (fetched and written into its virtual file system) instead of packing a model into the build, so that one adapter can serve Piper, Kitten, Matcha and possibly Pocket?

## Decision

**Yes, runtime loading works. Adopt a shared sherpa-onnx engine for Piper (and test Kitten, Matcha, Pocket on it in their own steps); keep per-model ONNX Runtime adapters where WebGPU matters (Kokoro, Supertonic, Phonon).** Build our own pinned WASM without `--preload-file` before launch (see "Before shipping").

## What was run

A prebuilt browser build of sherpa-onnx's WASM TTS (from the `k2-fsa/web-assembly-en-tts-pocket` Space, revision `035f5f7a1b2450e869ab86cdfeaf7f0b8b449ab6`: `sherpa-onnx-wasm-main-tts.{js,wasm}` and `sherpa-onnx-tts.js`), with the one call that registers the packed `.data` model removed (the 198 MB `.data` file is never downloaded). In a **Web Worker** in headless Chromium (single thread, no cross-origin isolation):

1. Load the 13.5 MB `.wasm` (74 ms to initialise).
2. `fetch` a Piper voice (`csukuangfj/vits-piper-en_US-amy-low` at revision `76da6ca287517a49f58b943c4c4fdb0c1e94d61f`: 63 MB model + `tokens.txt` + the English part of `espeak-ng-data`, 0.9 MB) and write each file into the virtual file system with `Module.FS_createPath` / `Module.FS_createDataFile`. Total 64.0 MB written in 0.6 s from a local server.
3. `createOfflineTts(Module, { vits: { model, tokens, dataDir }, numThreads: 1, ... })`: 1.2 s.
4. `tts.generate({ text, sid, speed })`: 6.1 s of 16 kHz audio in 1.04 s, real-time factor **0.17**. Peak 0.60, rms 0.084; our `selfCheck` passes (spectral flatness 0.027). WASM heap 537 MB (initial memory 512 MB, growth allowed).

The `.wasm` exports `FS_createDataFile`, `FS_createPath`, `FS_createLazyFile`, `FS_unlink`, so a model can also be replaced or removed at runtime (switching voices without reloading the module). Not yet exercised: freeing one voice and loading another in the same module.

## Findings that change the plan

1. **The npm package `sherpa-onnx` (2.0.4, Apache-2.0 per npm metadata) is Node-only.** Its WASM glue calls `require("path")` and uses Node file access; it does not run in a browser. We need the browser build (Emscripten, `web`/`worker` environment).
2. **sherpa-onnx 2.x removed espeak-ng.** Its TTS wrapper marks `dataDir` as "deprecated and ignored since v2.0.0": Piper-style models now need a `lexicon` (word to phonemes) or pre-phonemized input (`phonemeCodepoints` or `tokens` in the generation config). The Space build above is the older 1.x line, where Piper phonemizes inside the WASM from `espeak-ng-data` (GPL, fine under our GPL-3.0 decision). So for Piper there are two routes: (a) build the 1.x line with espeak built in, pinned; (b) use 2.x and phonemize ourselves with an eSpeak NG WASM (step 10h builds that anyway) and pass phoneme codepoints. Choose in step 10f; (b) keeps one phonemizer for Piper, Kokoro-style models and the robot-voice tool, (a) is less work.
3. **Piper voice licences are per voice and often unclear.** The Amy model card says only "License: See URL" (mimic3-voices). Do not ship it without reading the dataset licence (step 10f; PLAN §4.2 already says to exclude non-commercial voices).
4. The demo packs models with `--preload-file`; that is purely a build option. Loading from the file system at runtime needs none of it.

## Licensing

- [x] sherpa-onnx: Apache-2.0 per the npm metadata. [Verify] the `LICENSE` file in the repository at the tag we build (GitHub access to that repo was not enabled in this session).
- [x] eSpeak NG data: GPL-3.0; compatible with our GPL-3.0 project. Credit in `NOTICE.md` when shipped.
- [ ] Voice licences: per voice, step 10f.

## Before shipping [Unverified]

- Build the WASM ourselves from a pinned sherpa-onnx tag with Emscripten, without `--preload-file`, and host it with the other runtime files (R2 / `/models/runtime/`). The Space build is a prototype, not a supply chain we control.
- Peak memory in a real tab while switching voices (free the old model first).
- Kitten, Matcha and Pocket on this runtime: tested in 10d, 10g.
- Safari and Firefox (only Chromium here). Low-end CPU timings.
- WebGPU: this build is CPU only.

## How to repeat

Fetch the three Space files, delete the `loadPackage({files:[...]})` call from the `.js`, serve them with the voice files, and run a worker that does steps 1 to 4 above. (The harness lived in the session scratchpad and is not in the repository; it is about 60 lines.)
