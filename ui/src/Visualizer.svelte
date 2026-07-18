<script lang="ts">
  import { onMount } from "svelte";
  import SceneRangeControl from "./SceneRangeControl.svelte";
  import { createScene, SCENE_METAS } from "./visualizer/scenes";
  import {
    DEFAULT_PARTICLE_STORM_SETTINGS,
    ParticleStorm,
    type ParticleStormSettings,
  } from "./visualizer/scenes/ParticleStorm";
  import {
    DEFAULT_GEOMETRIC_ORBIT_SETTINGS,
    GeometricOrbits,
    type GeometricOrbitSettings,
  } from "./visualizer/scenes/GeometricOrbits";
  import {
    DEFAULT_PIANO_ROLL_SETTINGS,
    PIANO_ROLL_CHROMAS,
    PianoRollWaterfall,
    type PianoRollSettings,
  } from "./visualizer/scenes/PianoRollWaterfall";
  import {
    DEFAULT_GRID_PULSE_SETTINGS,
    GridPulseMatrix,
    type GridPulseSettings,
  } from "./visualizer/scenes/GridPulseMatrix";
  import {
    CymaticsGeometry,
    DEFAULT_CYMATICS_SETTINGS,
    type CymaticsSettings,
  } from "./visualizer/scenes/CymaticsGeometry";
  import { resolve } from "./visualizer/MidiMapper";
  import type { VisualizerScene } from "./visualizer/scenes/types";
  import type { MidiStateStore } from "./visualizer/useMidiState";

  let { midiStore }: { midiStore: MidiStateStore } = $props();

  const storageKey = "midi-world:visualizer-mode";
  const particleStormStorageKey = "midi-world:particle-storm-settings";
  const geometricOrbitStorageKey = "midi-world:geometric-orbit-settings";
  const pianoRollStorageKey = "midi-world:piano-roll-settings";
  const cymaticsStorageKey = "midi-world:cymatics-settings";
  const gridPulseStorageKey = "midi-world:grid-pulse-settings";
  const storedMode = Number.parseInt(localStorage.getItem(storageKey) ?? "0", 10);
  let activeIndex = $state(Number.isFinite(storedMode) ? Math.max(0, Math.min(SCENE_METAS.length - 1, storedMode)) : 0);
  let particleStormSettings = $state(
    loadNumericSettings(
      particleStormStorageKey,
      DEFAULT_PARTICLE_STORM_SETTINGS,
    ),
  );
  let geometricOrbitSettings = $state(
    loadNumericSettings(
      geometricOrbitStorageKey,
      DEFAULT_GEOMETRIC_ORBIT_SETTINGS,
    ),
  );
  let pianoRollSettings = $state(loadPianoRollSettings());
  let cymaticsSettings = $state(
    loadNumericSettings(cymaticsStorageKey, DEFAULT_CYMATICS_SETTINGS),
  );
  let gridPulseSettings = $state(loadGridPulseSettings());
  let container: HTMLDivElement;
  let webglCanvas: HTMLCanvasElement;
  let canvas2d: HTMLCanvasElement;
  let scene = $state<VisualizerScene | null>(null);
  let frame = 0;
  let previousTime = 0;
  let observer: ResizeObserver | null = null;
  let visible = true;
  const lastProcessedEventId = { current: -1 };

  function loadNumericSettings<T extends { [K in keyof T]: number }>(
    key: string,
    defaults: T,
  ): T {
    try {
      const stored = JSON.parse(
        localStorage.getItem(key) ?? "{}",
      ) as Record<string, unknown>;
      const loaded = { ...defaults };

      for (const setting of Object.keys(defaults) as Array<keyof T>) {
        const value = stored[String(setting)];
        if (typeof value === "number" && Number.isFinite(value)) {
          loaded[setting] = value as T[keyof T];
        }
      }

      return loaded;
    } catch {
      return { ...defaults };
    }
  }

  function saveSettings(key: string, settings: object) {
    localStorage.setItem(key, JSON.stringify(settings));
  }

  function applyParticleStormSettings() {
    if (scene instanceof ParticleStorm) {
      scene.setSettings(particleStormSettings);
    }
    saveSettings(particleStormStorageKey, particleStormSettings);
  }

  function updateParticleStormSetting(
    key: keyof ParticleStormSettings,
    value: number,
  ) {
    particleStormSettings[key] = value;
    applyParticleStormSettings();
  }

  function resetParticleStorm() {
    Object.assign(particleStormSettings, DEFAULT_PARTICLE_STORM_SETTINGS);
    applyParticleStormSettings();
  }

  function applyGeometricOrbitSettings() {
    if (scene instanceof GeometricOrbits) {
      scene.setSettings(geometricOrbitSettings);
    }
    saveSettings(geometricOrbitStorageKey, geometricOrbitSettings);
  }

  function updateGeometricOrbitSetting(
    key: keyof GeometricOrbitSettings,
    value: number,
  ) {
    geometricOrbitSettings[key] = value;
    applyGeometricOrbitSettings();
  }

  function resetGeometricOrbits() {
    Object.assign(geometricOrbitSettings, DEFAULT_GEOMETRIC_ORBIT_SETTINGS);
    applyGeometricOrbitSettings();
  }

  function applyCymaticsSettings() {
    if (scene instanceof CymaticsGeometry) {
      scene.setSettings(cymaticsSettings);
    }
    saveSettings(cymaticsStorageKey, cymaticsSettings);
  }

  function updateCymaticsSetting(key: keyof CymaticsSettings, value: number) {
    cymaticsSettings[key] = value;
    applyCymaticsSettings();
  }

  function resetCymatics() {
    Object.assign(cymaticsSettings, DEFAULT_CYMATICS_SETTINGS);
    applyCymaticsSettings();
  }

  function loadPianoRollSettings(): PianoRollSettings {
    try {
      const stored = JSON.parse(
        localStorage.getItem(pianoRollStorageKey) ?? "{}",
      ) as Partial<PianoRollSettings>;
      const numberOr = (value: unknown, fallback: number) =>
        typeof value === "number" && Number.isFinite(value) ? value : fallback;

      return {
        angle: numberOr(stored.angle, DEFAULT_PIANO_ROLL_SETTINGS.angle),
        chroma: Math.max(
          0,
          Math.min(
            PIANO_ROLL_CHROMAS.length - 1,
            Math.round(
              numberOr(stored.chroma, DEFAULT_PIANO_ROLL_SETTINGS.chroma),
            ),
          ),
        ),
        durationScale: numberOr(
          stored.durationScale,
          DEFAULT_PIANO_ROLL_SETTINGS.durationScale,
        ),
        noteHeight: numberOr(
          stored.noteHeight,
          DEFAULT_PIANO_ROLL_SETTINGS.noteHeight,
        ),
        trailSeconds: numberOr(
          stored.trailSeconds,
          DEFAULT_PIANO_ROLL_SETTINGS.trailSeconds,
        ),
        glow: numberOr(stored.glow, DEFAULT_PIANO_ROLL_SETTINGS.glow),
        roundness: numberOr(
          stored.roundness,
          DEFAULT_PIANO_ROLL_SETTINGS.roundness,
        ),
      };
    } catch {
      return { ...DEFAULT_PIANO_ROLL_SETTINGS };
    }
  }

  function applyPianoRollSettings() {
    if (scene instanceof PianoRollWaterfall) {
      scene.setSettings(pianoRollSettings);
    }
    localStorage.setItem(
      pianoRollStorageKey,
      JSON.stringify(pianoRollSettings),
    );
  }

  function loadGridPulseSettings(): GridPulseSettings {
    try {
      const stored = JSON.parse(
        localStorage.getItem(gridPulseStorageKey) ?? "{}",
      ) as Partial<GridPulseSettings>;
      const numberOr = (value: unknown, fallback: number) =>
        typeof value === "number" && Number.isFinite(value) ? value : fallback;

      return {
        cellGap: numberOr(stored.cellGap, DEFAULT_GRID_PULSE_SETTINGS.cellGap),
        roundness: numberOr(
          stored.roundness,
          DEFAULT_GRID_PULSE_SETTINGS.roundness,
        ),
        pulseSize: numberOr(
          stored.pulseSize,
          DEFAULT_GRID_PULSE_SETTINGS.pulseSize,
        ),
        decayScale: numberOr(
          stored.decayScale,
          DEFAULT_GRID_PULSE_SETTINGS.decayScale,
        ),
        rippleReach: numberOr(
          stored.rippleReach,
          DEFAULT_GRID_PULSE_SETTINGS.rippleReach,
        ),
        rippleDelay: numberOr(
          stored.rippleDelay,
          DEFAULT_GRID_PULSE_SETTINGS.rippleDelay,
        ),
        rippleStrength: numberOr(
          stored.rippleStrength,
          DEFAULT_GRID_PULSE_SETTINGS.rippleStrength,
        ),
        ringSize: numberOr(
          stored.ringSize,
          DEFAULT_GRID_PULSE_SETTINGS.ringSize,
        ),
      };
    } catch {
      return { ...DEFAULT_GRID_PULSE_SETTINGS };
    }
  }

  function applyGridPulseSettings() {
    if (scene instanceof GridPulseMatrix) {
      scene.setSettings(gridPulseSettings);
    }
    localStorage.setItem(
      gridPulseStorageKey,
      JSON.stringify(gridPulseSettings),
    );
  }

  function setDirection(angle: number) {
    pianoRollSettings.angle = angle;
    applyPianoRollSettings();
  }

  function cycleChroma() {
    pianoRollSettings.chroma =
      (pianoRollSettings.chroma + 1) % PIANO_ROLL_CHROMAS.length;
    applyPianoRollSettings();
  }

  function resetPianoRoll() {
    Object.assign(pianoRollSettings, DEFAULT_PIANO_ROLL_SETTINGS);
    applyPianoRollSettings();
  }

  function resetGridPulse() {
    Object.assign(gridPulseSettings, DEFAULT_GRID_PULSE_SETTINGS);
    applyGridPulseSettings();
  }

  function startSide(angle: number) {
    const radians = (angle * Math.PI) / 180;
    const horizontal = Math.cos(radians);
    const vertical = Math.sin(radians);
    if (Math.abs(horizontal) > 0.38 && Math.abs(vertical) > 0.38) {
      return `${vertical > 0 ? "top" : "bottom"}-${horizontal > 0 ? "left" : "right"}`;
    }
    if (Math.abs(horizontal) >= Math.abs(vertical)) {
      return horizontal > 0 ? "left" : "right";
    }
    return vertical > 0 ? "top" : "bottom";
  }

  function activeCanvas(nextScene = scene) {
    return nextScene?.type === "canvas2d" ? canvas2d : webglCanvas;
  }

  function pixelSize() {
    const bounds = container.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    return {
      width: Math.max(1, Math.round(bounds.width * scale)),
      height: Math.max(1, Math.round(bounds.height * scale)),
    };
  }

  function initializeScene() {
    scene?.dispose();
    scene = createScene(activeIndex);
    if (scene instanceof ParticleStorm) {
      scene.setSettings(particleStormSettings);
    } else if (scene instanceof GeometricOrbits) {
      scene.setSettings(geometricOrbitSettings);
    } else if (scene instanceof PianoRollWaterfall) {
      scene.setSettings(pianoRollSettings);
    } else if (scene instanceof CymaticsGeometry) {
      scene.setSettings(cymaticsSettings);
    } else if (scene instanceof GridPulseMatrix) {
      scene.setSettings(gridPulseSettings);
    }
    lastProcessedEventId.current = -1;

    const canvas = activeCanvas(scene);
    const { width, height } = pixelSize();
    canvas.width = width;
    canvas.height = height;
    scene.init(canvas, width, height);
    previousTime = performance.now();
  }

  function animate(now: number) {
    if (!scene || !visible) return;
    const elapsed = Math.min((now - previousTime) / 1000, 0.1);
    previousTime = now;
    const mappings = SCENE_METAS[activeIndex]?.defaultMappings ?? [];
    scene.update(resolve(midiStore.state, mappings), midiStore.state, elapsed, lastProcessedEventId);
    frame = requestAnimationFrame(animate);
  }

  function startLoop() {
    cancelAnimationFrame(frame);
    previousTime = performance.now();
    frame = requestAnimationFrame(animate);
  }

  function selectMode(index: number) {
    if (index === activeIndex) return;
    cancelAnimationFrame(frame);
    activeIndex = index;
    localStorage.setItem(storageKey, String(index));
    initializeScene();
    startLoop();
  }

  onMount(() => {
    initializeScene();
    startLoop();

    observer = new ResizeObserver(() => {
      if (!scene) return;
      const canvas = activeCanvas();
      const { width, height } = pixelSize();
      canvas.width = width;
      canvas.height = height;
      scene.resize(width, height);
    });
    observer.observe(container);

    const handleVisibility = () => {
      visible = document.visibilityState === "visible";
      if (visible) startLoop();
      else cancelAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      observer?.disconnect();
      cancelAnimationFrame(frame);
      scene?.dispose();
    };
  });
</script>

<section class="visualizer-shell" aria-label="MIDI visualization">
  <aside class="visualizer-sidebar">
    <nav class="mode-switcher" aria-label="Visualization modes">
      {#each SCENE_METAS as mode, index (mode.id)}
        <button
          type="button"
          class:active={index === activeIndex}
          aria-pressed={index === activeIndex}
          onclick={() => selectMode(index)}
          title={mode.name}
        >
          <span class="mode-icon" aria-hidden="true">{mode.thumbnail}</span>
          <span>{mode.name}</span>
        </button>
      {/each}
    </nav>

    {#if SCENE_METAS[activeIndex]?.id === "particle-storm"}
      <section class="scene-controls" aria-label="Particle storm controls">
        <div class="controls-heading">
          <div>
            <span class="control-kicker">Scene controls</span>
            <h2>Particle storm</h2>
          </div>
          <button type="button" class="reset-control" onclick={resetParticleStorm}>Reset</button>
        </div>

        <SceneRangeControl id="particle-burst" label="Burst amount" value={particleStormSettings.burstAmount} min={0.1} max={5} step={0.1} display={`${Math.round(particleStormSettings.burstAmount * 100)}%`} oninput={(value) => updateParticleStormSetting("burstAmount", value)} />
        <SceneRangeControl id="particle-lifetime" label="Lifetime" value={particleStormSettings.lifetimeScale} min={0.2} max={5} step={0.05} display={`${particleStormSettings.lifetimeScale.toFixed(2)}×`} oninput={(value) => updateParticleStormSetting("lifetimeScale", value)} />
        <SceneRangeControl id="particle-gravity" label="Gravity" value={particleStormSettings.gravityStrength} min={0} max={8} step={0.1} display={particleStormSettings.gravityStrength.toFixed(1)} oninput={(value) => updateParticleStormSetting("gravityStrength", value)} />
        <SceneRangeControl id="particle-size" label="Particle size" value={particleStormSettings.particleSize} min={0.2} max={3} step={0.05} display={`${Math.round(particleStormSettings.particleSize * 100)}%`} oninput={(value) => updateParticleStormSetting("particleSize", value)} />
        <SceneRangeControl id="particle-spread" label="Spread" value={particleStormSettings.spreadScale} min={0} max={3} step={0.05} display={`${Math.round(particleStormSettings.spreadScale * 100)}%`} oninput={(value) => updateParticleStormSetting("spreadScale", value)} />
        <SceneRangeControl id="particle-speed" label="Velocity" value={particleStormSettings.speedScale} min={0.1} max={4} step={0.05} display={`${Math.round(particleStormSettings.speedScale * 100)}%`} oninput={(value) => updateParticleStormSetting("speedScale", value)} />
        <SceneRangeControl id="particle-lift" label="Launch lift" value={particleStormSettings.launchLift} min={-5} max={10} step={0.25} display={particleStormSettings.launchLift.toFixed(1)} oninput={(value) => updateParticleStormSetting("launchLift", value)} />
        <SceneRangeControl id="particle-camera" label="Camera drift" value={particleStormSettings.cameraDrift} min={0} max={3} step={0.05} display={`${Math.round(particleStormSettings.cameraDrift * 100)}%`} oninput={(value) => updateParticleStormSetting("cameraDrift", value)} />
      </section>
    {:else if SCENE_METAS[activeIndex]?.id === "geometric-orbits"}
      <section class="scene-controls" aria-label="Geometric orbits controls">
        <div class="controls-heading">
          <div>
            <span class="control-kicker">Scene controls</span>
            <h2>Geometric orbits</h2>
          </div>
          <button type="button" class="reset-control" onclick={resetGeometricOrbits}>Reset</button>
        </div>

        <SceneRangeControl id="orbits-radius" label="Orbit radius" value={geometricOrbitSettings.orbitRadiusScale} min={0.25} max={2.5} step={0.05} display={`${Math.round(geometricOrbitSettings.orbitRadiusScale * 100)}%`} oninput={(value) => updateGeometricOrbitSetting("orbitRadiusScale", value)} />
        <SceneRangeControl id="orbits-speed" label="Orbit speed" value={geometricOrbitSettings.orbitSpeedScale} min={0} max={4} step={0.05} display={`${Math.round(geometricOrbitSettings.orbitSpeedScale * 100)}%`} oninput={(value) => updateGeometricOrbitSetting("orbitSpeedScale", value)} />
        <SceneRangeControl id="orbits-vertical" label="Vertical motion" value={geometricOrbitSettings.verticalMotion} min={0} max={0.75} step={0.01} display={`${Math.round(geometricOrbitSettings.verticalMotion * 100)}%`} oninput={(value) => updateGeometricOrbitSetting("verticalMotion", value)} />
        <SceneRangeControl id="orbits-shape-spin" label="Shape spin" value={geometricOrbitSettings.shapeSpinScale} min={0} max={5} step={0.05} display={`${Math.round(geometricOrbitSettings.shapeSpinScale * 100)}%`} oninput={(value) => updateGeometricOrbitSetting("shapeSpinScale", value)} />
        <SceneRangeControl id="orbits-group-spin" label="Group spin" value={geometricOrbitSettings.groupRotation} min={-1} max={1} step={0.01} display={`${geometricOrbitSettings.groupRotation.toFixed(2)} rad/s`} oninput={(value) => updateGeometricOrbitSetting("groupRotation", value)} />
        <SceneRangeControl id="orbits-size" label="Mesh size" value={geometricOrbitSettings.meshSizeScale} min={0.25} max={3} step={0.05} display={`${Math.round(geometricOrbitSettings.meshSizeScale * 100)}%`} oninput={(value) => updateGeometricOrbitSetting("meshSizeScale", value)} />
        <SceneRangeControl id="orbits-glow" label="Glow" value={geometricOrbitSettings.glow} min={0} max={3} step={0.05} display={`${Math.round(geometricOrbitSettings.glow * 100)}%`} oninput={(value) => updateGeometricOrbitSetting("glow", value)} />
        <SceneRangeControl id="orbits-release" label="Release" value={geometricOrbitSettings.releaseSeconds} min={0.05} max={4} step={0.05} display={`${geometricOrbitSettings.releaseSeconds.toFixed(2)}s`} oninput={(value) => updateGeometricOrbitSetting("releaseSeconds", value)} />
      </section>
    {:else if SCENE_METAS[activeIndex]?.id === "piano-roll"}
      <section class="scene-controls" aria-label="Piano roll controls">
        <div class="controls-heading">
          <div>
            <span class="control-kicker">Scene controls</span>
            <h2>Piano roll</h2>
          </div>
          <button type="button" class="reset-control" onclick={resetPianoRoll}>Reset</button>
        </div>

        <div class="control-group orientation-control">
          <label for="piano-roll-angle">
            <span>Rotation</span>
            <output>{Math.round(pianoRollSettings.angle)}° · {startSide(pianoRollSettings.angle)}</output>
          </label>
          <input
            id="piano-roll-angle"
            type="range"
            min="0"
            max="360"
            step="1"
            bind:value={pianoRollSettings.angle}
            oninput={applyPianoRollSettings}
          />
          <div class="direction-presets" aria-label="Direction presets">
            {#each [
              { angle: 0, icon: "→", label: "Left to right" },
              { angle: 90, icon: "↓", label: "Top to bottom" },
              { angle: 180, icon: "←", label: "Right to left" },
              { angle: 270, icon: "↑", label: "Bottom to top" },
            ] as preset}
              <button
                type="button"
                class:active={pianoRollSettings.angle === preset.angle}
                aria-label={preset.label}
                title={preset.label}
                onclick={() => setDirection(preset.angle)}
              >{preset.icon}</button>
            {/each}
          </div>
        </div>

        <div class="control-group">
          <span class="control-label">Note chroma</span>
          <button type="button" class="chroma-cycle" onclick={cycleChroma}>
            <span>{PIANO_ROLL_CHROMAS[pianoRollSettings.chroma]?.name}</span>
            <span class="chroma-swatches" aria-hidden="true">
              {#each PIANO_ROLL_CHROMAS[pianoRollSettings.chroma]?.hues.slice(0, 5) ?? [] as hue}
                <i style={`background: hsl(${hue}, ${PIANO_ROLL_CHROMAS[pianoRollSettings.chroma]?.saturation}%, 62%)`}></i>
              {/each}
            </span>
            <span class="cycle-icon" aria-hidden="true">↻</span>
          </button>
        </div>

        <div class="control-group">
          <label for="piano-roll-duration">
            <span>Duration scale</span>
            <output>{pianoRollSettings.durationScale.toFixed(2)}×</output>
          </label>
          <input id="piano-roll-duration" type="range" min="0.25" max="3" step="0.05" bind:value={pianoRollSettings.durationScale} oninput={applyPianoRollSettings} />
        </div>

        <div class="control-group">
          <label for="piano-roll-height">
            <span>Note height</span>
            <output>{pianoRollSettings.noteHeight.toFixed(2)}×</output>
          </label>
          <input id="piano-roll-height" type="range" min="0.25" max="3" step="0.05" bind:value={pianoRollSettings.noteHeight} oninput={applyPianoRollSettings} />
        </div>

        <div class="control-group">
          <label for="piano-roll-trail">
            <span>Trail</span>
            <output>{pianoRollSettings.trailSeconds.toFixed(1)}s</output>
          </label>
          <input id="piano-roll-trail" type="range" min="0.2" max="5" step="0.1" bind:value={pianoRollSettings.trailSeconds} oninput={applyPianoRollSettings} />
        </div>

        <div class="control-group">
          <label for="piano-roll-glow">
            <span>Glow</span>
            <output>{Math.round(pianoRollSettings.glow * 100)}%</output>
          </label>
          <input id="piano-roll-glow" type="range" min="0" max="1.5" step="0.05" bind:value={pianoRollSettings.glow} oninput={applyPianoRollSettings} />
        </div>

        <div class="control-group">
          <label for="piano-roll-roundness">
            <span>Roundness</span>
            <output>{Math.round(pianoRollSettings.roundness * 100)}%</output>
          </label>
          <input id="piano-roll-roundness" type="range" min="0" max="1" step="0.05" bind:value={pianoRollSettings.roundness} oninput={applyPianoRollSettings} />
        </div>
      </section>
    {:else if SCENE_METAS[activeIndex]?.id === "cymatics"}
      <section class="scene-controls" aria-label="Cymatics controls">
        <div class="controls-heading">
          <div>
            <span class="control-kicker">Scene controls</span>
            <h2>Cymatics</h2>
          </div>
          <button type="button" class="reset-control" onclick={resetCymatics}>Reset</button>
        </div>

        <SceneRangeControl id="cymatics-speed" label="Pattern speed" value={cymaticsSettings.speedScale} min={0} max={4} step={0.05} display={`${Math.round(cymaticsSettings.speedScale * 100)}%`} oninput={(value) => updateCymaticsSetting("speedScale", value)} />
        <SceneRangeControl id="cymatics-size" label="Pattern size" value={cymaticsSettings.patternScale} min={0.25} max={2.5} step={0.05} display={`${Math.round(cymaticsSettings.patternScale * 100)}%`} oninput={(value) => updateCymaticsSetting("patternScale", value)} />
        <SceneRangeControl id="cymatics-trail" label="Trail fade" value={cymaticsSettings.trailFade} min={0} max={4} step={0.05} display={`${Math.round(cymaticsSettings.trailFade * 100)}%`} oninput={(value) => updateCymaticsSetting("trailFade", value)} />
        <SceneRangeControl id="cymatics-line" label="Line width" value={cymaticsSettings.lineWidthScale} min={0.1} max={5} step={0.05} display={`${Math.round(cymaticsSettings.lineWidthScale * 100)}%`} oninput={(value) => updateCymaticsSetting("lineWidthScale", value)} />
        <SceneRangeControl id="cymatics-detail" label="Detail" value={cymaticsSettings.detailScale} min={0.25} max={3} step={0.05} display={`${Math.round(cymaticsSettings.detailScale * 100)}%`} oninput={(value) => updateCymaticsSetting("detailScale", value)} />
        <SceneRangeControl id="cymatics-phase" label="Phase motion" value={cymaticsSettings.phaseMotion} min={-3} max={3} step={0.05} display={`${Math.round(cymaticsSettings.phaseMotion * 100)}%`} oninput={(value) => updateCymaticsSetting("phaseMotion", value)} />
        <SceneRangeControl id="cymatics-morph" label="Morph time" value={cymaticsSettings.morphSeconds} min={0} max={3} step={0.05} display={`${cymaticsSettings.morphSeconds.toFixed(2)}s`} oninput={(value) => updateCymaticsSetting("morphSeconds", value)} />
        <SceneRangeControl id="cymatics-inner" label="Inner pattern" value={cymaticsSettings.innerStrength} min={0} max={3} step={0.05} display={`${Math.round(cymaticsSettings.innerStrength * 100)}%`} oninput={(value) => updateCymaticsSetting("innerStrength", value)} />
      </section>
    {:else if SCENE_METAS[activeIndex]?.id === "grid-pulse"}
      <section class="scene-controls" aria-label="Grid pulse matrix controls">
        <div class="controls-heading">
          <div>
            <span class="control-kicker">Scene controls</span>
            <h2>Grid pulse matrix</h2>
          </div>
          <button type="button" class="reset-control" onclick={resetGridPulse}>Reset</button>
        </div>

        <div class="control-group">
          <label for="grid-pulse-gap">
            <span>Cell gap</span>
            <output>{gridPulseSettings.cellGap.toFixed(1)}px</output>
          </label>
          <input id="grid-pulse-gap" type="range" min="0" max="12" step="0.5" bind:value={gridPulseSettings.cellGap} oninput={applyGridPulseSettings} />
        </div>

        <div class="control-group">
          <label for="grid-pulse-roundness">
            <span>Roundness</span>
            <output>{Math.round(gridPulseSettings.roundness * 100)}%</output>
          </label>
          <input id="grid-pulse-roundness" type="range" min="0" max="1" step="0.05" bind:value={gridPulseSettings.roundness} oninput={applyGridPulseSettings} />
        </div>

        <div class="control-group">
          <label for="grid-pulse-size">
            <span>Pulse size</span>
            <output>{Math.round(gridPulseSettings.pulseSize * 100)}%</output>
          </label>
          <input id="grid-pulse-size" type="range" min="0.25" max="2" step="0.05" bind:value={gridPulseSettings.pulseSize} oninput={applyGridPulseSettings} />
        </div>

        <div class="control-group">
          <label for="grid-pulse-decay">
            <span>Decay</span>
            <output>{gridPulseSettings.decayScale.toFixed(2)}×</output>
          </label>
          <input id="grid-pulse-decay" type="range" min="0.15" max="4" step="0.05" bind:value={gridPulseSettings.decayScale} oninput={applyGridPulseSettings} />
        </div>

        <div class="control-group">
          <label for="grid-pulse-reach">
            <span>Ripple reach</span>
            <output>{gridPulseSettings.rippleReach} cells</output>
          </label>
          <input id="grid-pulse-reach" type="range" min="0" max="8" step="1" bind:value={gridPulseSettings.rippleReach} oninput={applyGridPulseSettings} />
        </div>

        <div class="control-group">
          <label for="grid-pulse-delay">
            <span>Ripple delay</span>
            <output>{Math.round(gridPulseSettings.rippleDelay * 1000)}ms</output>
          </label>
          <input id="grid-pulse-delay" type="range" min="0" max="0.25" step="0.005" bind:value={gridPulseSettings.rippleDelay} oninput={applyGridPulseSettings} />
        </div>

        <div class="control-group">
          <label for="grid-pulse-strength">
            <span>Ripple strength</span>
            <output>{Math.round(gridPulseSettings.rippleStrength * 100)}%</output>
          </label>
          <input id="grid-pulse-strength" type="range" min="0" max="1.5" step="0.05" bind:value={gridPulseSettings.rippleStrength} oninput={applyGridPulseSettings} />
        </div>

        <div class="control-group">
          <label for="grid-pulse-ring-size">
            <span>Ring size</span>
            <output>{Math.round(gridPulseSettings.ringSize * 100)}%</output>
          </label>
          <input id="grid-pulse-ring-size" type="range" min="0" max="4" step="0.1" bind:value={gridPulseSettings.ringSize} oninput={applyGridPulseSettings} />
        </div>
      </section>
    {/if}
  </aside>

  <div class="canvas-stage" bind:this={container}>
    <canvas bind:this={webglCanvas} class:active={scene?.type === "three"}></canvas>
    <canvas bind:this={canvas2d} class:active={scene?.type === "canvas2d"}></canvas>
    <div class="stage-vignette"></div>
  </div>
</section>
