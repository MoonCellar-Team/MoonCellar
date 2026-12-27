# tauri-ui

Отдельный UI-кит MoonCellar для приложений на **Tauri 2 + React + Web**, построенный 1-в-1 по
правилам [`docs/branding.md`](../../docs/branding.md), [`docs/design-system.md`](../../docs/design-system.md)
и макету [`docs/mockups/port-ui.html`](../../docs/mockups/port-ui.html).

Пакет устроен так же, как `packages/port-ui`: он не входит в root workspaces монорепы, а
копируется в `src/mooncellar-ui/` целевого Tauri-приложения (и используется в `packages/tauri-app-template`).

## Что синхронизируется автоматически

```bash
bun packages/tauri-ui/sync-assets.ts
bun packages/tauri-ui/sync-assets.ts --check
```

Скрипт синхронизирует:
1. `docs/design-tokens.css` → `src/tokens.css` (единый источник цветов, радиусов, отступов и таймингов);
2. Официальные логотипы (`logo-icon.png`, `logo-text.png`, `logo-full.png` и `-black`-варианты) из
   `apps/web/public/images/` → `src/assets/`.

## Компоненты (`src/index.ts`)

* **Брендинг и графика:** `BrandLogo` (`text` / `icon` / `full`), `Icon` (24×24 outline SVG, stroke `1.8`).
* **Поверхности и типографика:** `Box`, `SectionTitle`, `Modal` (`size`: `default` / `wide`, липкий `header`/`footer`, прокручиваемое тело со `Scrollbar`), `Scrollbar` (`default` и `absolute` режимы с отступами, 1-в-1 с `apps/web`).
* **Контролы:** `Button` (`default` / `accent` / `danger` / `ghost`), `ToggleSwitch`, `Segmented` (с поддержкой LB/RB), `Input`, `RangeSlider`, `Select` (дропдаун 1-в-1 с `apps/web`: общая акцентная рамка, поиск, сброс, `emptyLabel`, круглый индикатор выбора и `Scrollbar`).
* **Данные и статусы:** `ProgressBar`, `StatusBadge`, `AchievementCard`, `DeviceCode`, `ToastHost` (перенос длинного текста и ограничение строк).
* **Геймпад:** `useGamepadNav` (2D spatial focus, D-Pad/стик, `A`/`B`, `LB`/`RB`), `GamepadHints` (локализуемый через `labels?: GamepadHintsLabels`).
