import "@juce/index.js";
import type { MidiEventBatch } from "./visualizer/useMidiState";

interface JuceBackend {
  addEventListener(eventId: string, listener: (payload: MidiEventBatch) => void): [string, number];
  removeEventListener(token: [string, number]): void;
}

declare global {
  interface Window {
    __JUCE__?: { backend?: JuceBackend };
  }
}

export function connectMidiEvents(listener: (batch: MidiEventBatch) => void) {
  const backend = window.__JUCE__?.backend;
  if (!backend) return () => {};

  const token = backend.addEventListener("midiEvents", listener);
  return () => backend.removeEventListener(token);
}
