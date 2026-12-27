import { useEffect, useRef } from "react";

type Direction = "up" | "down" | "left" | "right";

export interface GamepadNavOptions {
  onPrevTab?: () => void;
  onNextTab?: () => void;
  onBack?: () => void;
  onGamepadChange?: (connected: boolean, name: string | null) => void;
}

function getFocusables(): HTMLElement[] {
  const modal = document.querySelector<HTMLElement>(".mc-modal");
  const root: ParentNode = modal ?? document;
  return Array.from(root.querySelectorAll<HTMLElement>("[data-mc-focusable]")).filter(
    (el) => !el.hasAttribute("disabled") && el.offsetParent !== null,
  );
}

function clearFocusMarker() {
  document.querySelectorAll("[data-mc-focused='true']").forEach((prev) => {
    prev.removeAttribute("data-mc-focused");
  });
}

function setFocus(el: HTMLElement | null) {
  clearFocusMarker();
  if (!el) return;
  el.setAttribute("data-mc-focused", "true");
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
}

function focusFirstContentControl() {
  const box = document.querySelector<HTMLElement>(".mc-modal, .mc-box");
  if (box) {
    const firstInBox = box.querySelector<HTMLElement>("[data-mc-focusable]:not([disabled])");
    if (firstInBox && firstInBox.offsetParent !== null) {
      setFocus(firstInBox);
      return;
    }
  }
  const list = getFocusables();
  if (list.length > 0) setFocus(list[0]);
}

function rangeGap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  if (aEnd < bStart) return bStart - aEnd;
  if (bEnd < aStart) return aStart - bEnd;
  return 0;
}

function findNextInDirection(
  current: HTMLElement,
  dir: Direction,
  list: HTMLElement[],
): HTMLElement | null {
  const from = current.getBoundingClientRect();
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of list) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;

    let primary = 0;
    let secondary = 0;

    if (dir === "right") {
      const dx = tx - cx;
      if (dx <= 6) continue;
      primary = Math.max(0, r.left - from.right) + dx * 0.25;
      secondary = rangeGap(from.top, from.bottom, r.top, r.bottom);
    } else if (dir === "left") {
      const dx = cx - tx;
      if (dx <= 6) continue;
      primary = Math.max(0, from.left - r.right) + dx * 0.25;
      secondary = rangeGap(from.top, from.bottom, r.top, r.bottom);
    } else if (dir === "down") {
      const dy = ty - cy;
      if (dy <= 6) continue;
      primary = Math.max(0, r.top - from.bottom) + dy * 0.25;
      secondary = rangeGap(from.left, from.right, r.left, r.right);
    } else {
      const dy = cy - ty;
      if (dy <= 6) continue;
      primary = Math.max(0, from.top - r.bottom) + dy * 0.25;
      secondary = rangeGap(from.left, from.right, r.left, r.right);
    }

    const score = primary + secondary * 3.0;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

function moveFocus(dir: Direction) {
  const list = getFocusables();
  if (list.length === 0) return;

  const active =
    document.querySelector<HTMLElement>("[data-mc-focused='true']") ??
    (document.activeElement as HTMLElement | null);

  if (!active || !list.includes(active)) {
    focusFirstContentControl();
    return;
  }

  if (
    active instanceof HTMLInputElement &&
    active.type === "range" &&
    (dir === "left" || dir === "right")
  ) {
    const step = Number(active.step) || 5;
    const nextVal = Number(active.value) + (dir === "right" ? step : -step);
    const min = Number(active.min || 0);
    const max = Number(active.max || 100);
    const clamped = Math.max(min, Math.min(max, nextVal));
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    nativeSetter?.call(active, String(clamped));
    active.dispatchEvent(new Event("input", { bubbles: true }));
    active.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }

  const next = findNextInDirection(active, dir, list);
  if (next) {
    setFocus(next);
  }
}

function activateFocused() {
  const active =
    document.querySelector<HTMLElement>("[data-mc-focused='true']") ??
    (document.activeElement as HTMLElement | null);
  if (active && active.hasAttribute("data-mc-focusable")) {
    active.click();
  } else {
    focusFirstContentControl();
  }
}

function readPadDirection(pad: Gamepad): Direction | null {
  const pressed = (idx: number) => Boolean(pad.buttons[idx]?.pressed);

  // Standard mapping D-Pad (buttons 12..15)
  if (pressed(12)) return "up";
  if (pressed(13)) return "down";
  if (pressed(14)) return "left";
  if (pressed(15)) return "right";

  // Linux / WebKitGTK evdev hat axes (axes 6 = hat X, axes 7 = hat Y)
  if (pad.axes.length >= 8) {
    const hx = pad.axes[6] ?? 0;
    const hy = pad.axes[7] ?? 0;
    if (hy < -0.5) return "up";
    if (hy > 0.5) return "down";
    if (hx < -0.5) return "left";
    if (hx > 0.5) return "right";
  }

  // Left analog stick (axes 0 = X, axes 1 = Y)
  const ax = pad.axes[0] ?? 0;
  const ay = pad.axes[1] ?? 0;
  if (Math.abs(ay) > Math.abs(ax)) {
    if (ay < -0.55) return "up";
    if (ay > 0.55) return "down";
  } else {
    if (ax < -0.55) return "left";
    if (ax > 0.55) return "right";
  }

  return null;
}

export function useGamepadNav(options: GamepadNavOptions) {
  const optsRef = useRef(options);
  optsRef.current = options;

  useEffect(() => {
    const onPointerDown = () => clearFocusMarker();
    window.addEventListener("pointerdown", onPointerDown);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        moveFocus("up");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        moveFocus("down");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveFocus("left");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        moveFocus("right");
      } else if (e.key === "Enter" || e.key === " ") {
        const active = document.activeElement as HTMLElement | null;
        if (active?.hasAttribute("data-mc-focusable") && active.tagName !== "BUTTON") {
          e.preventDefault();
          activateFocused();
        }
      } else if (e.key === "[") {
        optsRef.current.onPrevTab?.();
        requestAnimationFrame(() => focusFirstContentControl());
      } else if (e.key === "]") {
        optsRef.current.onNextTab?.();
        requestAnimationFrame(() => focusFirstContentControl());
      } else if (e.key === "Escape") {
        optsRef.current.onBack?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const handleAction = (action: string) => {
      if (action === "up" || action === "down" || action === "left" || action === "right") {
        moveFocus(action);
      } else if (action === "confirm") {
        activateFocused();
      } else if (action === "back") {
        optsRef.current.onBack?.();
      } else if (action === "prev_tab") {
        optsRef.current.onPrevTab?.();
        requestAnimationFrame(() => focusFirstContentControl());
      } else if (action === "next_tab") {
        optsRef.current.onNextTab?.();
        requestAnimationFrame(() => focusFirstContentControl());
      }
    };

    const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
    let disposed = false;
    const unlisteners: Array<() => void> = [];

    if (isTauri) {
      import("@tauri-apps/api/event")
        .then(async ({ listen }) => {
          if (disposed) return;
          const u1 = await listen<string>("mc-gamepad", (ev) => handleAction(ev.payload));
          const u2 = await listen<string | null>("mc-gamepad-device", (ev) => {
            optsRef.current.onGamepadChange?.(Boolean(ev.payload), ev.payload);
          });
          if (disposed) {
            u1();
            u2();
          } else {
            unlisteners.push(u1, u2);
          }
        })
        .catch(() => {});
    }

    const notifyConnection = () => {
      if (isTauri) return;
      const pads = navigator.getGamepads
        ? Array.from(navigator.getGamepads()).filter((p): p is Gamepad => Boolean(p && p.connected))
        : [];
      const first = pads[0] ?? null;
      optsRef.current.onGamepadChange?.(Boolean(first), first?.id ?? null);
    };
    window.addEventListener("gamepadconnected", notifyConnection);
    window.addEventListener("gamepaddisconnected", notifyConnection);
    notifyConnection();

    let rafId = 0;
    const prevButtons = new Map<string, boolean>();
    let lastDirAt = 0;
    let lastDir: Direction | null = null;

    const poll = (now: number) => {
      const rawPads = navigator.getGamepads ? navigator.getGamepads() : [];
      let activeDir: Direction | null = null;

      for (const pad of rawPads) {
        if (!pad || !pad.connected) continue;

        const edge = (idx: number) => {
          const key = `${pad.index}:${idx}`;
          const cur = Boolean(pad.buttons[idx]?.pressed);
          const was = prevButtons.get(key) ?? false;
          prevButtons.set(key, cur);
          return cur && !was;
        };

        if (edge(0)) handleAction("confirm"); // A
        if (edge(1)) handleAction("back"); // B
        if (edge(4)) handleAction("prev_tab"); // LB
        if (edge(5)) handleAction("next_tab"); // RB

        if (!activeDir) {
          activeDir = readPadDirection(pad);
        }
      }

      if (activeDir) {
        const repeatDelay = activeDir !== lastDir ? 0 : 180;
        if (now - lastDirAt >= repeatDelay) {
          lastDirAt = now;
          lastDir = activeDir;
          moveFocus(activeDir);
        }
      } else {
        lastDir = null;
        lastDirAt = 0;
      }

      rafId = requestAnimationFrame(poll);
    };

    if (!isTauri) {
      rafId = requestAnimationFrame(poll);
    }
    return () => {
      disposed = true;
      unlisteners.forEach((u) => u());
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("gamepadconnected", notifyConnection);
      window.removeEventListener("gamepaddisconnected", notifyConnection);
    };
  }, []);
}

export interface GamepadHintsLabels {
  navKeys: string;
  navAction: string;
  selectKeys: string;
  selectAction: string;
  tabsKeys: string;
  tabsAction: string;
  connected: (name: string) => string;
}

const DEFAULT_GAMEPAD_LABELS: GamepadHintsLabels = {
  navKeys: "D-Pad / Stick",
  navAction: "Navigate",
  selectKeys: "A / Enter",
  selectAction: "Select",
  tabsKeys: "LB / RB",
  tabsAction: "Tabs",
  connected: (name) => `Gamepad: ${name}`,
};

export function GamepadHints({
  gamepadName,
  runtimeLabel,
  labels = DEFAULT_GAMEPAD_LABELS,
}: {
  gamepadName: string | null;
  runtimeLabel: string;
  labels?: GamepadHintsLabels;
}) {
  return (
    <footer className="mc-footer-bar">
      <div className="mc-hints">
        <span className="mc-hint">
          <span className="mc-kbd">{labels.navKeys}</span> {labels.navAction}
        </span>
        <span className="mc-hint">
          <span className="mc-kbd">{labels.selectKeys}</span> {labels.selectAction}
        </span>
        <span className="mc-hint">
          <span className="mc-kbd">{labels.tabsKeys}</span> {labels.tabsAction}
        </span>
      </div>
      <div>{gamepadName ? labels.connected(gamepadName.slice(0, 32)) : runtimeLabel}</div>
    </footer>
  );
}
