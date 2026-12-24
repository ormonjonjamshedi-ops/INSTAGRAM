---
status: approved
change: "023"
spec: changes/023-logo/spec.md
created: 2026-12-24
---

# 023 — План

## Approach

Танҳо сайт тағйир меёбад, сервер ва база не. Расмҳо аллакай дар `design/logo/v3` ҳастанд. Дар `logo.tsx` қисми нави `LogoName` навиштаҷотро нишон медиҳад, саҳифаҳои меҳмон ва экрани интизорӣ онро ба ҷойи матн мегиранд. Нишонаҳои варақа ва телефон файлҳои оддӣ дар `frontend/public` мебошанд, `index.html` ба онҳо ишора мекунад.

## Decisions

- D1 — Навиштаҷот `<img alt="Lahza">` аст, на SVG дар дохили код: рангҳояш дар файли худ мемонанд (R-049), ва агар расм бор нашавад, браузер худаш номро бо матн менависад (AC6).
- D2 — `favicon.svg` дар `public/`, то суроғааш доимӣ бошад. Нусхаи `.ico` лозим нест: браузерҳои ҳозира SVG-ро мефаҳманд, Safari-и кӯҳна танҳо варақаи бе нишона мебинад.
- D3 — Нишонаи телефон PNG 180×180 аст ва кунҷҳояш мудаввар нестанд: телефон онҳоро худаш мебурад. Он аз `logo-mark.svg` бо браузери бе равзана сохта мешавад, китобхонаи нав лозим нест.
- D4 — `manifest.webmanifest` сохта намешавад: ТЗ сайтро ҳамчун барномаи насбшаванда талаб намекунад.
- D5 — Шоха аз 024 сар мешавад, чунки `logo.tsx` ва расмҳо ҳанӯз дар `main` нестанд.

## Contracts

```tsx
// frontend/src/app/logo.tsx
export function LogoName({ className }: { className: string }): JSX.Element; // <img alt="Lahza">
```

## Tasks

- [x] T1 — Навиштаҷот дар саҳифаҳои даромадан ва бақайдгирӣ ва дар экрани интизорӣ · AC: 023-AC1, 023-AC2, 023-AC5, 023-AC6 · files: frontend/src/app/logo.tsx, frontend/src/features/auth/auth-form.tsx, frontend/src/features/auth/guards.tsx, frontend/src/features/auth/auth.test.tsx
- [x] T2 — Нишона дар варақаи браузер ва барои экрани телефон · AC: 023-AC3, 023-AC4 · files: frontend/index.html, frontend/public/favicon.svg, frontend/public/apple-touch-icon.png, design/logo/v3/apple-touch-icon.png, frontend/src/app/logo.test.ts

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 023-AC1 | T1 | test `[023-AC1] login and registration show the written logo as the title` + browser walk |
| 023-AC2 | T1 | test `[023-AC2] the waiting screen shows the written logo` |
| 023-AC3 | T2 | test `[023-AC3] the tab has the icon` + browser walk |
| 023-AC4 | T2 | test `[023-AC4] the phone icon is 180×180 without transparency` |
| 023-AC5 | T1 | browser walk: 360, 768, 1280 px, намуди равшан ва торик |
| 023-AC6 | T1 | test `[023-AC6] the picture has the name as its text` |

## Risks

- **Телефони воқеӣ.** Илова ба экрани асосиро дар ин компютер санҷидан мумкин нест. Файл ва ишораи он бо тест санҷида мешаванд, дар телефон баъди нашр як бор дидан лозим.
- **Merge.** Аввал 024, баъд 023.

## Log
- 2026-12-24 — сохта шуд.
- 2026-12-24 — T1 ва T2 иҷро шуданд. Санҷиш дар браузер бо нусхаи build: даромадан 1280 px, бақайдгирӣ 768 ва 360 px дар намуди торик, экрани интизорӣ, даромадан бе расм (ном бо матн), ҳарду нишона 200 медиҳанд.
- 2026-12-24 — Илова аз рӯи CR-004: чор нусхаи якранга дар `design/logo/v3`, дар сайт истифода намешаванд.
