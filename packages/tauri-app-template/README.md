# tauri-app-template

Заготовка MoonCellar для мультиплатформенных приложений (Desktop, Steam Deck, Mobile, Web) на
**Tauri 2 + Rust + React + Vite** с единой дизайн-системой сайта (`docs/design-tokens.css`) и
встроенной навигацией с геймпада.

Пакет устроен так же, как `packages/port-ui`: он **не входит в root workspaces** монорепы (чтобы не
тянуть зависимости Tauri/Vite в `bun.lock` сайта), а копируется как стартовый шаблон в новый проект.

## Что внутри

| Путь | Назначение |
| --- | --- |
| `sync-tokens.ts` | Копирует `packages/tauri-ui/src/` (токены, логотипы, стили и компоненты) в `template/src/mooncellar-ui/`; `--check` проверяет актуальность |
| `template/src/mooncellar-ui/tauri-ui.css` | Стили и контролы MoonCellar поверх токенов сайта (`Scrollbar`, `Select`/Dropdown, `Modal`, `ToggleSwitch`, `Segmented` и т. д.) |
| `template/src/mooncellar-ui/index.ts` | `BrandLogo`, `Icon`, `Box`, `SectionTitle`, `Modal`, `Scrollbar`, `Button`, `ToggleSwitch`, `Segmented`, `Input`, `RangeSlider`, `Select`, `ProgressBar`, `StatusBadge`, `AchievementCard`, `DeviceCode`, `ToastHost`, `GamepadHints` |
| `template/src/mooncellar-ui/gamepad.tsx` | 2D-навигация с геймпада (`Gamepad API` + события `gilrs`): D-pad / левый стик, `A` (выбор), `B` (назад), `LB`/`RB` (вкладки), автоскролл |
| `template/src/lib/tauri.ts` | Обёртка над `invoke()` с безопасным fallback для чистого Web-режима |
| `template/src-tauri/` | Rust-ядро Tauri 2 с `tauri::mobile_entry_point`, `gamepad.rs` (`gilrs`, пауза ввода при скрытом окне), `tray.rs` (системный трей и `--background` на desktop) и `host_env.rs` (очистка AppImage-окружения для дочерних команд) |
| `template/tools/linux-dist/` | `Containerfile` и `build.sh` для воспроизводимой сборки Linux-бинарника через `podman` |

## Синхронизация токенов

После изменения переменных в `apps/web/src/lib/app/styles/vars`:

```bash
bun --filter web sync:tokens
bun packages/tauri-app-template/sync-tokens.ts
```

Проверка в CI:

```bash
bun packages/tauri-app-template/sync-tokens.ts --check
```

## Использование в новом приложении

1. Скопируйте `packages/tauri-app-template/template/` в каталог нового проекта.
2. Задайте имя, `identifier` и заголовок окна в `package.json`, `src-tauri/Cargo.toml` и `src-tauri/tauri.conf.json`.
3. Для Web-превью: `bun install && bun run dev` (работает в браузере через fallback-слой `src/lib/tauri.ts`).
4. Для Linux-сборки через `podman`: `./tools/linux-dist/build.sh`.
5. Для Android/iOS: `bunx tauri android init` / `bunx tauri ios init` на машине с Android SDK/NDK или Xcode.
