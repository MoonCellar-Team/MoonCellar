import { useCallback, useState } from "react";
import { invokeOrFallback, isTauriRuntime } from "./lib/tauri";
import {
  Button,
  GamepadHints,
  Panel,
  SectionTitle,
  Segmented,
  ToastHost,
  Toggle,
  type ToastItem,
} from "./ui/components";
import { useGamepadNav } from "./ui/gamepad";

const TABS = ["Обзор", "Настройки"];

export function App() {
  const [tab, setTab] = useState(0);
  const [flag, setFlag] = useState(true);
  const [gamepadName, setGamepadName] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((title: string, text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, title, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  useGamepadNav({
    onPrevTab: () => setTab((t) => (t - 1 + TABS.length) % TABS.length),
    onNextTab: () => setTab((t) => (t + 1) % TABS.length),
    onGamepadChange: (_connected, name) => setGamepadName(name),
  });

  const pingBackend = async () => {
    const reply = await invokeOrFallback<string>("ping", { name: "MoonCellar" }, () =>
      "Web fallback mode (без Tauri runtime)",
    );
    pushToast("Ответ ядра", reply);
  };

  return (
    <main className="mc-shell">
      <header className="mc-header">
        <div className="mc-brand">
          <div className="mc-logo" />
          <div>
            <h1 className="mc-title">MoonCellar App Template</h1>
            <p className="mc-caption">Tauri 2 + Rust + дизайн-токены сайта</p>
          </div>
        </div>
        <Button kind="accent" onClick={pingBackend}>
          Проверить Rust-ядро
        </Button>
      </header>

      <Segmented items={TABS} current={tab} onChange={setTab} showShoulders />

      {tab === 0 ? (
        <Panel>
          <SectionTitle>Стартовая заготовка</SectionTitle>
          <p className="mc-caption">
            Используйте D-Pad, стрелки клавиатуры или LB/RB для навигации по интерфейсу.
          </p>
          <div className="mc-row">
            <Button onClick={() => pushToast("MoonCellar", "Тост-уведомление работает")}>
              Показать тост
            </Button>
          </div>
        </Panel>
      ) : (
        <Panel>
          <SectionTitle>Параметры</SectionTitle>
          <Toggle label="Аппаратное ускорение" checked={flag} onChange={setFlag} />
        </Panel>
      )}

      <ToastHost items={toasts} />
      <GamepadHints
        gamepadName={gamepadName}
        runtimeLabel={isTauriRuntime() ? "Tauri 2 (Desktop/Mobile)" : "Web режим"}
      />
    </main>
  );
}
