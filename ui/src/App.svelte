<script lang="ts">
  import { onMount } from "svelte";
  import Visualizer from "./Visualizer.svelte";
  import { connectMidiEvents } from "./midiBridge";
  import { MidiStateStore, type MidiEvent } from "./visualizer/useMidiState";

  const midiStore = new MidiStateStore();
  let eventCount = $state(0);
  let lastEvent = $state<MidiEvent | null>(null);
  let droppedEvents = $state(0);
  let nativeHost = $state(false);

  const noteNames = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

  function noteName(note: number | undefined) {
    if (note === undefined) return "—";
    return `${noteNames[note % 12]}${Math.floor(note / 12) - 1}`;
  }

  function eventLabel(event: MidiEvent | null) {
    if (!event) return "waiting for MIDI";
    if (event.type === "noteon") return `${noteName(event.note)}  ·  ${event.velocity ?? 0}`;
    if (event.type === "noteoff") return `${noteName(event.note)} off`;
    if (event.type === "cc") return `CC ${event.cc ?? 0}  ·  ${event.value ?? 0}`;
    return "all notes off";
  }

  onMount(() => {
    nativeHost = document.documentElement.classList.contains("juce-ready");
    const disconnect = connectMidiEvents((batch) => {
      midiStore.consumeBatch(batch);
      eventCount += batch.events.length;
      droppedEvents = batch.droppedTotal;
      lastEvent = batch.events.at(-1) ?? lastEvent;
    });

    return () => {
      disconnect();
      midiStore.dispose();
    };
  });
</script>

<main>
  <header>
    <div class="brand-lockup">
      <span class="brand-kicker">ofsound</span>
      <h1>midi world</h1>
    </div>
    <div class="midi-readout" class:listening={eventCount > 0}>
      <span class="activity-light" aria-hidden="true"></span>
      <div>
        <span class="readout-label">{nativeHost ? "MIDI input" : "browser preview"}</span>
        <strong>{eventLabel(lastEvent)}</strong>
      </div>
    </div>
  </header>

  <Visualizer {midiStore} />

  <footer>
    <span>{eventCount.toLocaleString()} events observed</span>
    <span>{midiStore.state.polyphony} notes active</span>
    <span>input only · no audio · no MIDI output</span>
    {#if droppedEvents > 0}<span class="warning">{droppedEvents} queue events dropped</span>{/if}
  </footer>
</main>
