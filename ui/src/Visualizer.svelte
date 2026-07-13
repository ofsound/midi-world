<script lang="ts">
  import { onMount } from "svelte";
  import { createScene, SCENE_METAS } from "./visualizer/scenes";
  import { resolve } from "./visualizer/MidiMapper";
  import type { VisualizerScene } from "./visualizer/scenes/types";
  import type { MidiStateStore } from "./visualizer/useMidiState";

  let { midiStore }: { midiStore: MidiStateStore } = $props();

  const storageKey = "midi-world:visualizer-mode";
  const storedMode = Number.parseInt(localStorage.getItem(storageKey) ?? "0", 10);
  let activeIndex = $state(Number.isFinite(storedMode) ? Math.max(0, Math.min(SCENE_METAS.length - 1, storedMode)) : 0);
  let container: HTMLDivElement;
  let webglCanvas: HTMLCanvasElement;
  let canvas2d: HTMLCanvasElement;
  let scene = $state<VisualizerScene | null>(null);
  let frame = 0;
  let previousTime = 0;
  let observer: ResizeObserver | null = null;
  let visible = true;
  const lastProcessedEventId = { current: -1 };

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

  <div class="canvas-stage" bind:this={container}>
    <canvas bind:this={webglCanvas} class:active={scene?.type === "three"}></canvas>
    <canvas bind:this={canvas2d} class:active={scene?.type === "canvas2d"}></canvas>
    <div class="stage-vignette"></div>
  </div>
</section>
