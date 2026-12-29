# [Konfoly](https://konfoly.duckdns.org/)

## Локальный запуск

Из корня репозитория запусти `python3 -m http.server 8000` и открой [localhost:8000](http://localhost:8000/).

После изменения шаблона или данных эпизодов пересобери статические страницы и карты сайта, затем запусти тесты.

```sh
node scripts/build-pages.mjs
node --test tests/*.test.mjs
```

Миниатюры каталога хранятся отдельно от полноразмерных постеров. После замены
постера их можно обновить командой `python3 scripts/build-cover-thumbnails.py`
(нужен Pillow), затем повторно собрать страницы. Если миниатюры отсутствуют
или исходник уже изменился, генератор использует оригинал.

## Публичный артефакт: dist/

Исходный репозиторий остаётся открытым. Allowlist уменьшает поверхность **развёрнутого сайта**, но не делает открытые исходники или историю Git приватными. Не храните реальные ключи и пароли ни в исходниках, ни в публикуемых файлах.

```sh
node scripts/build-pages.mjs
node --test tests/*.test.mjs
node scripts/build-dist.mjs
node scripts/build-dist.mjs --check
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

`scripts/public-files.txt` содержит точные пути файлов, разрешённых для публикации. При добавлении сериала/ресурса явно внесите только новые публичные зависимости и страницы. Генератор проверяет карты сайта, canonical, локальные зависимости, самые распространённые форматы секретов и отсутствие лишних файлов. Старые `dist/` не удаляются автоматически: сохраните предыдущую сборку в другом месте перед повторным запуском. Папка `dist/` не коммитится.

### Миграция публикации (только после согласования)

Существующий основной домен `konfoly.duckdns.org`, DNS, HTTPS и Cloudflare Bulk Redirect с `konfoly.pages.dev` **не менять**. Ветка main пока остаётся прежней схемой публикации. Новый workflow `Build public Pages artifact` на первом этапе только собирает и тестирует: без переменной `KONFOLY_PAGES_ARTIFACT_DEPLOY=true` он не публикует.

1. Проверьте успешный build нового workflow на main. Сравните карты сайта, canonical и заголовки всех 36 страниц с существующим размещением.
2. Для Cloudflare Pages откройте проект Konfoly → Settings → Build & deployments → Build configurations, оставьте Root directory прежним, Framework preset None. Build command: `node scripts/build-pages.mjs && git diff --exit-code && node scripts/build-dist.mjs`, Build output directory: `dist`; задайте `NODE_VERSION=24` как build environment variable. Выполните следующий deployment, убедившись, что он использует текущий main. Не меняйте Bulk Redirect; проверьте 301 на основной домен с сохранением пути и параметров запроса (например, `/grimm/?season=1&episode=1`).
3. Для основного GitHub Pages в момент миграции: Settings → Pages → Build and deployment → Source = GitHub Actions (временно приостановит прежнюю схему до деплоя). Custom domain должен остаться `konfoly.duckdns.org`, Enforce HTTPS оставьте включённым. Settings → Secrets and variables → Actions → Variables: создайте `KONFOLY_PAGES_ARTIFACT_DEPLOY` со значением `true`. Actions → Build public Pages artifact → Run workflow → main. Workflow создаёт артефакт только из `dist/`, затем деплоит в окружение `github-pages`. Не используйте ручное изменение source/domain при каждой сборке.
4. После обоих деплоев проверьте нормальные страницы и legacy URL с параметрами, карты и файл IndexNow, Google/Yandex verification. `/README.md`, `/AGENTS.md`, `/tests/metrica.test.mjs`, `/scripts/build-pages.mjs`, `/assets/covers/manifest.json` должны вернуть 404; неизвестный URL должен иметь HTTP 404 и обычную страницу 404. Не добавляйте catch-all rewrite на HTTP 200. Основная страница и все 36 Sitemap URL должны быть HTTP 200 с прежними canonical; страницы сохраняют исходные JS/CSS/SEO и счётчик. IndexNow workflow как раньше сравнивает байты опубликованных HTML с main и уведомляет только после обновления.
5. Откат при проблеме: отключите переменную `KONFOLY_PAGES_ARTIFACT_DEPLOY` (false или удалить), в Settings → Pages верните Deploy from a branch, main, /(root). Для Cloudflare верните прежние build settings (None, пустая команда и прежняя папка), затем redeploy. DNS, HTTPS, домен и 301 не трогать. Исходные страницы сохранены, новая сборка ничего из source не удаляет.

Официальная документация: [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [Cloudflare Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/).
