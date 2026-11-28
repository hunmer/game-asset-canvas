// Lightweight Web Audio API 8-bit pixel UI click synthesizer (zero asset files).

type ClickKind = "soft" | "button" | "confirm";

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function playPixelClick(kind: ClickKind = "button") {
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain);
  gain.connect(ac.destination);

  if (kind === "confirm") {
    // Crisp 2-step 8-bit confirmation blip
    osc.type = "square";
    osc.frequency.setValueAtTime(587.33, now);       // D5
    osc.frequency.setValueAtTime(880, now + 0.028);  // A5
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (kind === "button") {
    // Snappy retro UI pixel click
    osc.type = "square";
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.setValueAtTime(988, now + 0.016);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.start(now);
    osc.stop(now + 0.05);
  } else {
    // Subtle tactile pixel tap for general canvas / background clicks
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.025);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.start(now);
    osc.stop(now + 0.035);
  }
}

export function classifyClickTarget(target: EventTarget | null): ClickKind {
  if (!(target instanceof HTMLElement)) return "soft";
  if (target.closest(".pfx-btn-patch")) return "confirm";
  if (target.closest("button, [role='button'], [role='tab'], [role='switch'], select, label")) {
    return "button";
  }
  return "soft";
}
