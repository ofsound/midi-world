import { VISUAL_NOTE_HOLD_MS } from "../constants";

interface MidiEventBase {
  channel: number;
  sampleOffset: number;
  samplePosition: number;
}

export interface NoteMidiEvent extends MidiEventBase {
  type: "noteon" | "noteoff";
  note: number;
  velocity: number;
}

export interface ControllerMidiEvent extends MidiEventBase {
  type: "cc";
  cc: number;
  value: number;
}

export interface AllNotesOffMidiEvent extends MidiEventBase {
  type: "allnotesoff";
}

export type MidiEvent = NoteMidiEvent | ControllerMidiEvent | AllNotesOffMidiEvent;

export interface MidiEventBatch {
  events: MidiEvent[];
  droppedTotal: number;
}

export interface NoteRecord {
  note: number;
  velocity: number;
  time: number;
  duration: number;
  released: boolean;
}

class RingBuffer<T> implements Iterable<T> {
  private buffer: Array<T | undefined>;
  private head = 0;

  constructor(private readonly capacity: number) {
    this.buffer = new Array<T | undefined>(capacity).fill(undefined);
  }

  push(item: T) {
    this.buffer[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
  }

  *[Symbol.iterator](): Generator<T> {
    for (let index = 0; index < this.capacity; index += 1) {
      const position = (this.head - 1 - index + this.capacity) % this.capacity;
      const value = this.buffer[position];
      if (value !== undefined) yield value;
    }
  }
}

export interface ActiveNote {
  velocity: number;
  startTime: number;
  channel: number;
}

export interface MidiState {
  activeNotes: Map<number, ActiveNote>;
  noteHistory: RingBuffer<NoteRecord>;
  polyphony: number;
  density: number;
  centroid: number;
  lastEvent: MidiEvent | null;
  lastEventId: number;
  lastNoteOnEvent: MidiEvent | null;
  lastNoteOnId: number;
  ccValues: Map<number, number>;
  recentOnsets: number[];
}

export class MidiStateStore {
  readonly state: MidiState = {
    activeNotes: new Map(),
    noteHistory: new RingBuffer(256),
    polyphony: 0,
    density: 0,
    centroid: 60,
    lastEvent: null,
    lastEventId: -1,
    lastNoteOnEvent: null,
    lastNoteOnId: -1,
    ccValues: new Map(),
    recentOnsets: [],
  };

  private eventId = 0;
  private droppedTotal = 0;
  private noteOffTimers = new Map<number, ReturnType<typeof setTimeout>>();

  consumeBatch(batch: MidiEventBatch) {
    if (batch.droppedTotal !== this.droppedTotal) {
      this.releaseAllNotes();
      this.droppedTotal = batch.droppedTotal;
    }

    for (const event of batch.events) this.consume(event);
  }

  dispose() {
    this.releaseAllNotes();
  }

  private consume(event: MidiEvent) {
    const now = performance.now();
    const state = this.state;
    state.lastEvent = event;
    state.lastEventId = ++this.eventId;

    if (event.type === "noteon" && event.velocity > 0) {
      this.clearNoteOffTimer(event.note);
      state.activeNotes.set(event.note, {
        velocity: event.velocity,
        startTime: now,
        channel: event.channel,
      });
      state.lastNoteOnEvent = event;
      state.lastNoteOnId = state.lastEventId;
      state.noteHistory.push({
        note: event.note,
        velocity: event.velocity,
        time: now,
        duration: 0,
        released: false,
      });
      state.recentOnsets.push(now);
    } else if (event.type === "noteoff" || (event.type === "noteon" && event.velocity === 0)) {
      this.scheduleNoteOff(event.note, now);
    } else if (event.type === "cc") {
      state.ccValues.set(event.cc, event.value);
    } else if (event.type === "allnotesoff") {
      this.releaseAllNotes();
    }

    this.recalculate(now);
  }

  private scheduleNoteOff(note: number, now: number) {
    const active = this.state.activeNotes.get(note);
    if (!active) return;

    const age = now - active.startTime;
    if (age >= VISUAL_NOTE_HOLD_MS) {
      this.finalizeNoteOff(note, now);
      return;
    }

    this.clearNoteOffTimer(note);
    const timer = setTimeout(() => {
      this.noteOffTimers.delete(note);
      this.finalizeNoteOff(note, performance.now());
    }, VISUAL_NOTE_HOLD_MS - age);
    this.noteOffTimers.set(note, timer);
  }

  private finalizeNoteOff(note: number, now: number) {
    if (!this.state.activeNotes.has(note)) return;
    for (const record of this.state.noteHistory) {
      if (record.note === note && !record.released) {
        record.released = true;
        record.duration = now - record.time;
        break;
      }
    }
    this.state.activeNotes.delete(note);
    this.recalculate(now);
  }

  private clearNoteOffTimer(note: number) {
    const timer = this.noteOffTimers.get(note);
    if (timer !== undefined) clearTimeout(timer);
    this.noteOffTimers.delete(note);
  }

  private releaseAllNotes() {
    for (const timer of this.noteOffTimers.values()) clearTimeout(timer);
    this.noteOffTimers.clear();
    this.state.activeNotes.clear();
    this.recalculate(performance.now());
  }

  private recalculate(now: number) {
    const state = this.state;
    state.polyphony = state.activeNotes.size;
    state.recentOnsets = state.recentOnsets.filter((onset) => onset > now - 1000);
    state.density = state.recentOnsets.length;

    if (state.polyphony === 0) return;
    let weightedPitch = 0;
    let velocitySum = 0;
    for (const [note, active] of state.activeNotes) {
      weightedPitch += note * active.velocity;
      velocitySum += active.velocity;
    }
    if (velocitySum > 0) state.centroid = weightedPitch / velocitySum;
  }
}
