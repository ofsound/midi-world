/**
 * PianoRollWaterfall — Canvas 2D + GSAP piano-roll style visualiser.
 *
 * Notes travel across the canvas as coloured bars. Pitch is laid out across
 * the axis perpendicular to travel, while held duration grows along it.
 */

import gsap from "gsap";
import type { VisualizerScene } from "./types";
import type { MidiState } from "../useMidiState";
import type { MidiMapping, ResolvedParams } from "../MidiMapper";

const NOTE_LO = 21; // A0
const NOTE_HI = 108; // C8
const NOTE_RANGE = NOTE_HI - NOTE_LO + 1;
const SCROLL_SPEED = 120; // px per second
const BAR_MAX_HISTORY = 600;

export interface PianoRollSettings {
  angle: number;
  chroma: number;
  durationScale: number;
  noteHeight: number;
  trailSeconds: number;
  glow: number;
  roundness: number;
}

export const DEFAULT_PIANO_ROLL_SETTINGS: PianoRollSettings = {
  angle: 90,
  chroma: 0,
  durationScale: 1,
  noteHeight: 1,
  trailSeconds: 1.5,
  glow: 0.55,
  roundness: 0.3,
};

export const PIANO_ROLL_CHROMAS = [
  {
    name: "Spectrum",
    hues: [0, 28, 52, 82, 118, 158, 188, 215, 245, 278, 310, 338],
    saturation: 78,
  },
  { name: "Aurora", hues: [158, 184, 218, 266, 308], saturation: 76 },
  { name: "Ember", hues: [350, 8, 22, 38, 54], saturation: 86 },
  { name: "Glacier", hues: [178, 194, 212, 232, 264], saturation: 70 },
  { name: "Acid", hues: [58, 82, 112, 154, 292], saturation: 88 },
  { name: "Nocturne", hues: [220, 238, 258, 282, 322], saturation: 52 },
] as const;

interface Bar {
  note: number;
  velocity: number;
  y: number; // top edge (grows each frame while held)
  height: number;
  alpha: number;
  held: boolean;
  glowScale: number;
}

export class PianoRollWaterfall implements VisualizerScene {
  readonly id = "piano-roll";
  readonly name = "Piano Roll Waterfall";
  readonly thumbnail = "🎹";
  readonly type = "canvas2d" as const;
  readonly supportedTargets = ["hue", "brightness", "speed", "size"] as const;

  readonly defaultMappings: MidiMapping[] = [
    { source: "pitch", target: "hue", range: [0, 1], curve: "linear" },
    {
      source: "velocity",
      target: "brightness",
      range: [0.4, 1],
      curve: "linear",
    },
    { source: "density", target: "speed", range: [0.5, 2], curve: "linear" },
    { source: "velocity", target: "size", range: [0.5, 1], curve: "linear" },
  ];

  private ctx2d: CanvasRenderingContext2D | null = null;
  private w = 0;
  private h = 0;
  private bars: Bar[] = [];
  private heldBars = new Map<number, Bar>(); // note → bar currently being held
  private lastNotes = new Set<number>();
  private canvas: HTMLCanvasElement | null = null;
  private contextLost = false;
  private settings: PianoRollSettings = { ...DEFAULT_PIANO_ROLL_SETTINGS };

  setSettings(settings: PianoRollSettings) {
    this.settings = { ...settings };
  }

  init(canvas: HTMLCanvasElement, width: number, height: number) {
    this.canvas = canvas;
    this.ctx2d = canvas.getContext("2d");
    this.w = width;
    this.h = height;
    if (!this.ctx2d) return;
    for (const bar of this.bars) gsap.killTweensOf(bar);
    this.bars = [];
    this.heldBars.clear();
    this.lastNotes.clear();
    this.contextLost = false;

    // Handle context loss/restoration for Canvas2D
    canvas.addEventListener("contextlost", this.handleContextLost);
    canvas.addEventListener("contextrestored", this.handleContextRestored);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.ctx2d = null;
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    if (this.canvas) {
      this.ctx2d = this.canvas.getContext("2d");
    }
  };

  update(
    resolved: ResolvedParams,
    state: MidiState,
    dt: number,
    lastProcessedEventIdRef: { current: number },
  ) {
    void lastProcessedEventIdRef;
    if (!this.ctx2d || this.contextLost) return;
    const c = this.ctx2d;
    const speedMul = resolved.speed ?? 1;
    const sizeScale = resolved.size ?? 1;
    const scroll = SCROLL_SPEED * speedMul * dt;

    const angle = (this.settings.angle * Math.PI) / 180;
    const travelX = Math.cos(angle);
    const travelY = Math.sin(angle);
    const pitchX = -travelY;
    const pitchY = travelX;
    const travelHalf =
      (Math.abs(travelX) * this.w + Math.abs(travelY) * this.h) / 2;
    const travelLength = travelHalf * 2;
    const pitchLength =
      Math.abs(pitchX) * this.w + Math.abs(pitchY) * this.h;
    const laneWidth = pitchLength / NOTE_RANGE;
    const startX = this.w / 2 - travelX * travelHalf;
    const startY = this.h / 2 - travelY * travelHalf;

    const currentNotes = new Set(state.activeNotes.keys());

    // Detect new noteOns
    for (const note of currentNotes) {
      if (!this.lastNotes.has(note) && !this.heldBars.has(note)) {
        const active = state.activeNotes.get(note)!;
        const bar: Bar = {
          note,
          velocity: active.velocity,
          y: 0,
          height: 2,
          alpha: 1,
          held: true,
          glowScale: 1.5,
        };
        // GSAP glow animation on spawn
        gsap.to(bar, { glowScale: 1, duration: 0.3, ease: "power2.out" });
        this.bars.push(bar);
        this.heldBars.set(note, bar);
      }
    }

    // Detect noteOffs
    for (const note of this.lastNotes) {
      if (!currentNotes.has(note)) {
        const bar = this.heldBars.get(note);
        if (bar) {
          bar.held = false;
          this.heldBars.delete(note);
          // GSAP fade out
          gsap.to(bar, {
            alpha: 0.08,
            duration: this.settings.trailSeconds,
            ease: "power1.out",
          });
        }
      }
    }
    this.lastNotes = currentNotes;

    // Update bars
    for (const bar of this.bars) {
      if (bar.held) {
        // Grow bar while held
        bar.height += scroll * this.settings.durationScale;
      } else {
        // Scroll the bar downward
        bar.y += scroll;
      }
    }

    // Remove off-screen bars
    this.bars = this.bars.filter(
      (bar) =>
        bar.y < travelLength + 60 && (bar.held || bar.alpha > 0.085),
    );
    if (this.bars.length > BAR_MAX_HISTORY) {
      this.bars.splice(0, this.bars.length - BAR_MAX_HISTORY);
    }

    // ── Draw ──
    c.clearRect(0, 0, this.w, this.h);
    c.fillStyle = "#0f0f0f";
    c.fillRect(0, 0, this.w, this.h);

    // Piano key guides (very subtle)
    for (let n = NOTE_LO; n <= NOTE_HI; n++) {
      const isBlack = [1, 3, 6, 8, 10].includes(n % 12);
      if (isBlack) {
        const pitchOffset =
          (n - NOTE_LO + 0.5 - NOTE_RANGE / 2) * laneWidth;
        c.save();
        c.setTransform(
          pitchX,
          pitchY,
          travelX,
          travelY,
          startX + pitchX * pitchOffset,
          startY + pitchY * pitchOffset,
        );
        c.fillStyle = "rgba(255,255,255,0.02)";
        c.fillRect(-laneWidth / 2, 0, laneWidth, travelLength);
        c.restore();
      }
    }

    // Draw bars
    for (const bar of this.bars) {
      const pitchOffset =
        (bar.note - NOTE_LO + 0.5 - NOTE_RANGE / 2) * laneWidth;
      const barWidth = Math.max(
        laneWidth * sizeScale * this.settings.noteHeight,
        2,
      );
      const velNorm = bar.velocity / 127;
      const chroma =
        PIANO_ROLL_CHROMAS[
          this.settings.chroma % PIANO_ROLL_CHROMAS.length
        ] ?? PIANO_ROLL_CHROMAS[0];
      const hue = chroma.hues[bar.note % chroma.hues.length] ?? 0;

      // HSL to CSS
      const l = 35 + velNorm * 40; // 35–75% lightness
      c.globalAlpha = bar.alpha;

      c.save();
      c.setTransform(
        pitchX,
        pitchY,
        travelX,
        travelY,
        startX + pitchX * pitchOffset,
        startY + pitchY * pitchOffset,
      );

      // Glow layer
      c.shadowColor = `hsl(${hue}, ${chroma.saturation}%, ${l}%)`;
      c.shadowBlur =
        this.settings.glow * 18 + Math.max(0, bar.glowScale - 1) * 14;

      const barLength = Math.max(bar.height, 2);
      const radius =
        Math.min(barWidth, barLength) * 0.5 * this.settings.roundness;
      c.fillStyle = `hsl(${hue}, ${chroma.saturation}%, ${l}%)`;
      c.beginPath();
      c.roundRect(-barWidth / 2, bar.y, barWidth, barLength, radius);
      c.fill();
      c.restore();
    }

    c.globalAlpha = 1;
    c.shadowBlur = 0;
  }

  resize(width: number, height: number) {
    this.w = width;
    this.h = height;
  }

  dispose() {
    // Kill all active GSAP tweens targeting bar objects
    for (const bar of this.bars) {
      gsap.killTweensOf(bar);
    }
    for (const [, bar] of this.heldBars) {
      gsap.killTweensOf(bar);
    }
    this.bars = [];
    this.heldBars.clear();
    this.lastNotes.clear();
    this.ctx2d = null;

    // Remove event listeners
    if (this.canvas) {
      this.canvas.removeEventListener("contextlost", this.handleContextLost);
      this.canvas.removeEventListener(
        "contextrestored",
        this.handleContextRestored,
      );
      this.canvas = null;
    }
  }
}
