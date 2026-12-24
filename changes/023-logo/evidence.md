---
status: review
change: "023"
---

# 023 — Evidence

## Evidence
<!-- Status cell starts with ✅ (proven), ⚠️ (done, not verified) or ❌ (not done). -->
| AC | Status | Evidence |
|---|---|---|
| 023-AC1 | ⚠️ | test `[023-AC1] [023-AC6] login and registration show the written logo as the title` гузашт; браузер 2026-12-24: навиштаҷот дар `h1`-и ҳарду саҳифа; скриншот нест (`verify.screenshots: none`) |
| 023-AC2 | ⚠️ | test `[023-AC2]` гузашт; браузер 2026-12-24: бе сервер экрани интизорӣ бо навиштаҷот; скриншот нест (`verify.screenshots: none`) |
| 023-AC3 | ⚠️ | test `[023-AC3]` гузашт; `/favicon.svg` 200, файл айнан мисли `design/logo/v3/favicon.svg`, ном «Lahza»; худи варақаи браузер бо чашм дида нашуд |
| 023-AC4 | ⚠️ | test `[023-AC4]` гузашт; `/apple-touch-icon.png` 200, айнан мисли файли `design/logo/v3`; дар телефони воқеӣ санҷида нашуд |
| 023-AC5 | ⚠️ | браузер 2026-12-24: даромадан, бақайдгирӣ ва интизорӣ дар 360, 768 ва 1280 px, намуди равшан ва торик (18 ҳолат) чен карда шуданд: бе буриш, бе варақзании уфуқӣ; тести алоҳида ва скриншот нест (`verify.screenshots: none`) |
| 023-AC6 | ⚠️ | test `[023-AC1] [023-AC6]` гузашт; браузер 2026-12-24: расми нодуруст → матни «Lahza»; скриншот нест (`verify.screenshots: none`) |

## Checks
- [x] typecheck
- [x] lint
- [x] tests (frontend 86, backend 55)
- [x] build
- [x] review (gate 4): ду ревюер, хатои манъкунанда нест

## Deviations
- ↔ Номи тести AC6 дар план дигар аст: он дар як тест бо AC1 якҷоя санҷида мешавад.
- ↔ Дар ин шоха тағйироти охирини логотипи меню (024, CR-004) ва ТЗ 1.4 ҳам ҳаст: `[001-AC23]` аз рӯи CR-004 иваз шуд.

## Not done
- Скриншотҳо: `verify.screenshots: none`.
- AC5 тести худкор надорад.

## Unsure about
- Нишона дар экрани асосии телефони воқеӣ: баъди нашр як бор дидан лозим.

## Optional findings
1. Тестҳои `[023-AC3]`, `[023-AC4]` ва `[001-AC23]` фарқи нишона ва навиштаҷотро намебинанд. Дар 025 дақиқтар мешаванд.
2. `frontend/src/app/brand.test.ts` папкаи `frontend/public/`-ро намесанҷад. Дар 025 илова мешавад.
