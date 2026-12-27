import { useCallback, useState } from "react";
import { invokeOrFallback, isTauriRuntime } from "./lib/tauri";
import {
  Box,
  BrandLogo,
  Button,
  GamepadHints,
  SectionTitle,
  Segmented,
  Select,
  StatusBadge,
  ToastHost,
  ToggleSwitch,
  type ToastItem,
} from "./mooncellar-ui";
import { useGamepadNav } from "./mooncellar-ui";

const TABS = ["Обзор", "Настройки"];
const PROFILE_OPTIONS = [
  { value: "balanced", label: "Сбалансированный", sub: "по умолчанию" },
  { value: "performance", label: "Производительность", sub: "60 FPS" },
  { value: "battery", label: "Энергосбережение", sub: "Steam Deck" },
];

export function App() {
  const [tab, setTab] = useState(0);
  const [flag, setFlag] = useState(true);
  const [profile, setProfile] = useState("balanced");
  const [gamepadName, setGamepadName] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((title: string, text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, title, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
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
        <div className="mc-brand-bar">
          <BrandLogo variant="text" />
          <p className="mc-brand-subtitle">App Template · Tauri 2 + Rust</p>
        </div>
        <Button kind="accent" onClick={pingBackend}>
          Проверить Rust-ядро
        </Button>
      </header>

      <Segmented items={TABS} current={tab} onChange={setTab} showShoulders />

      {tab === 0 ? (
        <Box>
          <SectionTitle>Стартовая заготовка</SectionTitle>
          <p className="mc-caption">
            Компоненты и токены синхронизированы из packages/tauri-ui и docs/design-tokens.css.
          </p>
          <div className="mc-row">
            <Button onClick={() => pushToast("Уведомление", "Тост с официальным брендингом")}>
              Показать тост
            </Button>
            <StatusBadge tone="positive">Токены активны</StatusBadge>
          </div>
        </Box>
      ) : (
        <Box>
          <SectionTitle>Параметры</SectionTitle>
          <ToggleSwitch label="Аппаратное ускорение" checked={flag} onChange={setFlag} />
          <Select
            value={profile}
            options={PROFILE_OPTIONS}
            isWithReset
            placeholder="Выберите профиль..."
            searchPlaceholder="Поиск..."
            resetLabel="Сброс"
            emptyLabel="Ничего не найдено"
            onChange={setProfile}
          />
        </Box>
      )}

      <ToastHost items={toasts} />
      <GamepadHints
        gamepadName={gamepadName}
        runtimeLabel={isTauriRuntime() ? "Tauri 2 (Desktop/Mobile)" : "Web режим"}
        labels={{
          navKeys: "D-Pad / Стик",
          navAction: "Навигация",
          selectKeys: "A / Enter",
          selectAction: "Выбрать",
          tabsKeys: "LB / RB",
          tabsAction: "Вкладки",
          connected: (name) => `Геймпад: ${name}`,
        }}
      />
    </main>
  );
}
