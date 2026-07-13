# AGENTS.md

Guidance for coding agents working in this repository. `AGENTS.md` is a symlink to this file.

## About This Project

**midi world** by **ofsound** is an input-only MIDI visualizer. It has no audio buses, performs no DSP, and emits no MIDI. Incoming host/device MIDI drives a Svelte 5 WebView containing switchable Canvas 2D and Three.js scenes.

The AU v2 MIDI-effect wrapper may expose its format-required dummy stereo output even though `PluginProcessor` has zero audio channels and processes no audio.

The project is derived from Pamplejuce and mirrors the sibling `../midi-phrases` build/WebView conventions where they apply. Visualization scene code began in `/Users/ben/Dev/REACT/web-synth`.

Formats: Standalone, AU, VST3, AUv3 where supported, and CLAP. The macOS/Ninja build produces Standalone, AU, VST3, and CLAP. CI is macOS-only for active development. IPP and production code signing are disabled.

## Build Commands (VS Code / Cursor)

Use the CMake Tools extension with Ninja and `Builds/`.

```bash
git submodule update --init --recursive

cd ui
npm install
npm run check
cd ..

cmake -B Builds -G Ninja -DCMAKE_BUILD_TYPE=Debug
cmake --build Builds
ctest --test-dir Builds --verbose --output-on-failure
```

Run a single test with `./Builds/Tests "[midi]"`. Release builds use `-DCMAKE_BUILD_TYPE=Release` and are preferred for DAW performance testing.

After any `ui/`, `source/`, `CMakeLists.txt`, or plugin CMake change:

1. Reconfigure if CMake changed.
2. Run `npm run check` in `ui/` if the frontend changed.
3. Run `cmake --build Builds` to rebuild every plugin format and the embedded UI zip.
4. Run `ctest --test-dir Builds --verbose --output-on-failure` when processor or test behavior changed.

Do not finish with compile or frontend warnings. Project warnings are errors.

## WebView UI

The editor is a JUCE 8 `WebBrowserComponent`. Frontend sources live in `ui/`.

```bash
cd ui
npm run dev       # Vite on port 5174
npm run check     # svelte-check --fail-on-warnings
npm run build     # dist + assets/webview/ui.zip
```

Embedded UI is the default. For Debug hot reload, configure with:

```bash
cmake -B Builds -G Ninja -DCMAKE_BUILD_TYPE=Debug -DMIDI_WORLD_UI_DEV_SERVER=ON
```

The UI uses Svelte 5 runes. Prefer `$props`, `$state`, `$derived`, callback props, and modern `onclick` handlers.

## Architecture

- `source/PluginProcessor.*`: receives MIDI, copies supported messages into a bounded SPSC queue, and clears the host MIDI buffer so nothing is emitted.
- `source/PluginEditor.*`: drains at most 256 events per 60 Hz tick and emits `midiEvents` batches to the WebView.
- `source/WebViewResourceProvider.*`: serves the embedded `ui.zip` through JUCE's resource provider.
- `ui/src/visualizer/useMidiState.ts`: maintains active notes, density, centroid, CC values, and a short minimum visual note hold.
- `ui/src/visualizer/scenes/`: the five switchable visualization engines.
- `cmake_project/WebViewUI.cmake`: rebuilds and embeds the frontend.

The overflow counter is intentional. If the realtime queue fills, the UI clears held notes when it observes the new dropped-event total, preventing stuck visual state.

## Realtime Safety

`processBlock` is the audio thread even though there is no audio DSP.

- Never allocate, lock, call UI code, or build strings in `processBlock`.
- Keep MIDI capture fixed-capacity and lock-free.
- Convert events to `juce::var` only in the editor timer on the message thread.
- Do not make the WebView poll or mutate audio-thread-owned state directly.

## Plugin Configuration

Configured in `CMakeLists.txt`:

- Internal target: `MidiWorld`
- Product name: `midi world`
- Company: `ofsound`
- Bundle ID: `com.ofsound.midiworld`
- Manufacturer code: `Osnd`
- Plugin code: `MdWr`
- `NEEDS_MIDI_INPUT TRUE`
- `NEEDS_MIDI_OUTPUT FALSE`
- `IS_MIDI_EFFECT TRUE`

## Code Style

- C++: `.clang-format`, Allman braces, 4-space indentation.
- Svelte/TypeScript: follow existing runes and strict TypeScript patterns.
- Ignore LSP-only JUCE module errors unless the real build fails.
