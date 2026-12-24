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

function setFocus(el: HTMLElement | null) {
  document.querySelectorAll("[data-mc-focused='true']").forEach((prev) => {
    prev.removeAttribute("data-mc-focused");
  });
  if (!el) return;
  el.setAttribute("data-mc-focused", "true");
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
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
    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let secondary = 0;
    if (dir === "right") {
      if (dx <= 4) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (dir === "left") {
      if (dx >= -4) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (dir === "down") {
      if (dy <= 4) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else {
      if (dy >= -4) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }

    const score = primary + secondary * 2.5;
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
    setFocus(list[0]);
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
  }
}

export function useGamepadNav(options: GamepadNavOptions) {
  const optsRef = useRef(options);
  optsRef.current = options;

  useEffect(() => {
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
      } else if (e.key === "]") {
        optsRef.current.onNextTab?.();
      } else if (e.key === "Escape") {
        optsRef.current.onBack?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const notifyConnection = () => {
      const pads = navigator.getGamepads
        ? Array.from(navigator.getGamepads()).filter(Boolean)
        : [];
      const first = pads[0] ?? null;
      optsRef.current.onGamepadChange?.(Boolean(first), first?.id ?? null);
    };
    window.addEventListener("gamepadconnected", notifyConnection);
    window.addEventListener("gamepaddisconnected", notifyConnection);
    notifyConnection();

    let rafId = 0;
    const prevButtons = new Map<number, boolean>();
    let lastDirAt = 0;

    const poll = (now: number) => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads.find((p): p is Gamepad => Boolean(p && p.connected));
      if (pad) {
        const pressed = (idx: number) => Boolean(pad.buttons[idx]?.pressed);
        const edge = (idx: number) => {
          const cur = pressed(idx);
          const was = prevButtons.get(idx) ?? false;
          prevButtons.set(idx, cur);
          return cur && !was;
        };

        if (edge(0)) activateFocused(); // A
        if (edge(1)) optsRef.current.onBack?.(); // B
        if (edge(4)) optsRef.current.onPrevTab?.(); // LB
        if (edge(5)) optsRef.current.onNextTab?.(); // RB

        const ax = pad.axes[0] ?? 0;
        const ay = pad.axes[1] ?? 0;
        let dir: Direction | null = null;
        if (pressed(12) || ay < -0.55) dir = "up";
        else if (pressed(13) || ay > 0.55) dir = "down";
        else if (pressed(14) || ax < -0.55) dir = "left";
        else if (pressed(15) || ax > 0.55) dir = "right";

        if (dir && now - lastDirAt > 170) {
          lastDirAt = now;
          moveFocus(dir);
        } else if (!dir) {
          lastDirAt = 0;
        }
      }
      rafId = requestAnimationFrame(poll);
    };

    rafId = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("gamepadconnected", notifyConnection);
      window.removeEventListener("gamepaddisconnected", notifyConnection);
    };
  }, []);
}

export function GamepadHints({
  gamepadName,
  runtimeLabel,
}: {
  gamepadName: string | null;
  runtimeLabel: string;
}) {
  return (
    <footer className="mc-footer-bar">
      <div className="mc-hints">
        <span className="mc-hint">
          <span className="mc-kbd">D-Pad / ↑↓←→</span> Навигация
        </span>
        <span className="mc-hint">
          <span className="mc-kbd">A / Enter</span> Выбрать
        </span>
        <span className="mc-hint">
          <span className="mc-kbd">LB / RB</span> Вкладки
        </span>
      </div>
      <div>{gamepadName ? `Геймпад: ${gamepadName.slice(0, 32)}` : runtimeLabel}</div>
    </footer>
  );
}
