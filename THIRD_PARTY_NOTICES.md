# Происхождение материалов

STALKER-MoC — независимый фанатский проект. Названия оригинальной серии и её товарные знаки принадлежат соответствующим правообладателям. Проект не связан с разработчиками оригинальных игр.

## Графика и звук

Файлы из [apps/client/public/art](apps/client/public/art) созданы для проекта с помощью OpenAI ImageGen и сохранены в WebP. Скриншоты, предоставленные автором проекта, служили образцами для расположения элементов, композиции и фактур. Исходные скриншоты и извлечённые файлы коммерческих игр в сборку не включены.

| Материалы | Применение |
| --- | --- |
| `cabin.webp`, `panel.webp`, `cover.webp` | Рубка, панель меню и экран создания персонажа |
| `crossing.webp`, `field.webp`, `walk.webp` | Авторская локация. Кадры фигур и ходьбы сохранены от прежней версии и не используются на карте 0.3.0 |
| `faces.webp`, `hearth.webp`, `radio.webp` | Портреты, помещения проводника и радистки |
| `items.webp`, `metals.webp`, `bezel.webp`, `trim.webp` | Значки вещей, поверхности панелей, обод радара и рамки диалогов |

Значок приложения и курсор нарисованы в SVG. Нашивки в анкете используют значки Lucide. Сценарий переправы, реплики и записки созданы для проекта. Шум ветра, щелчки и радиопомехи синтезирует [Web Audio](apps/client/src/audio.ts). Снимки в [docs/screenshots](docs/screenshots) сделаны в самой игре через Playwright с тестовым персонажем.

Для замены графики используй собственные материалы или файлы с разрешением на распространение. Локальная папка `assets/imports/` исключена из Git. Перед публикацией добавь в этот документ сведения об авторе, источнике, лицензии и изменениях каждого стороннего ресурса.

## Шрифты и компоненты клиента

Шрифты загружаются из локальной сборки. Тексты лицензий поставляются в [apps/client/public/licenses](apps/client/public/licenses).

| Источник | Лицензия |
| --- | --- |
| [Anton](https://fontsource.org/fonts/anton) | [SIL OFL](apps/client/public/licenses/anton.txt) |
| [Oswald](https://fontsource.org/fonts/oswald) | [SIL OFL](apps/client/public/licenses/oswald.txt) |
| [IBM Plex Sans](https://fontsource.org/fonts/ibm-plex-sans) | [SIL OFL](apps/client/public/licenses/ibm-plex-sans.txt) |
| [IBM Plex Mono](https://fontsource.org/fonts/ibm-plex-mono) | [SIL OFL](apps/client/public/licenses/ibm-plex-mono.txt) |
| [Lucide](https://lucide.dev/) | [ISC, части Feather под MIT](apps/client/public/licenses/lucide-react.txt) |
| [React и React DOM](https://react.dev/) | [MIT React](apps/client/public/licenses/react.txt), [MIT React DOM](apps/client/public/licenses/react-dom.txt) |
| [PixiJS](https://pixijs.com/) | [MIT](apps/client/public/licenses/pixi.js.txt) |

Полные версии пакетов зафиксированы в [pnpm-lock.yaml](pnpm-lock.yaml).
