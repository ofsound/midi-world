# midi world

`midi world` by **ofsound** is an input-only MIDI visualizer built with JUCE 8 and a Svelte/Vite WebView interface.

It accepts MIDI from a DAW, controller, or upstream plugin and turns the live note stream into switchable visual scenes. Version 1 intentionally produces no audio and no MIDI output.

## Visualization modes

- Particle Storm (Three.js)
- Geometric Orbits (Three.js)
- Piano Roll Waterfall (Canvas 2D)
- Cymatics / Sacred Geometry (Canvas 2D)
- Grid Pulse Matrix (Canvas 2D)

The visualization code began in the sibling `web-synth` prototype and is hosted here by Svelte. JUCE/WebView build conventions follow the sibling `midi-phrases` project.

## Build

```bash
git submodule update --init --recursive
cd ui && npm install && npm run check && cd ..
cmake -B Builds -G Ninja -DCMAKE_BUILD_TYPE=Debug
cmake --build Builds
ctest --test-dir Builds --verbose --output-on-failure
```

Standalone, AU, VST3, and CLAP build together on macOS/Ninja. AUv3 is configured for generators and platforms that support it. Debug builds copy AU and VST3 artifacts into the user plugin folders on macOS.

For Vite hot reload, configure with `-DMIDI_WORLD_UI_DEV_SERVER=ON`, run `npm run dev` inside `ui/`, and open a Debug build of the plugin.

## MIDI behavior

- MIDI input: yes
- MIDI output: no
- Processor audio buses: none. The AU v2 MIDI-effect wrapper advertises the dummy stereo output required by that host format, but no audio is processed.
- Note on, note off, CC, and all-notes-off messages are forwarded to the UI
- The audio thread writes into a fixed-capacity lock-free queue; the message thread batches events to the WebView at 60 Hz

Release builds are recommended for performance testing in a DAW.
