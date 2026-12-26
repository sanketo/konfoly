# [Konfoly](https://konfoly.duckdns.org/)

## Локальный запуск

Из корня репозитория запусти `python3 -m http.server 8000` и открой [localhost:8000](http://localhost:8000/).

После изменения шаблона или данных эпизодов пересобери статические страницы и карты сайта, затем запусти тесты.

```sh
node scripts/build-pages.mjs
node --test tests/*.test.mjs
```
