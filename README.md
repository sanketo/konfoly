# [Konfoly](https://konfoly.duckdns.org/)

[«Менталист» — все 151 эпизод](https://konfoly.duckdns.org/mentalist/) с названиями, описаниями и оценками. Можно добавить серию в избранное или продолжить просмотр с сохранённого места.

## Найти серию

Введи в поиске часть названия или номер эпизода. Например, `S02E03`, `2×3` и `2:3` откроют в результатах третью серию второго сезона.

| Сезон | Серий |
| --- | ---: |
| [1 сезон](https://konfoly.duckdns.org/mentalist/season/1/) | 23 |
| [2 сезон](https://konfoly.duckdns.org/mentalist/season/2/) | 23 |
| [3 сезон](https://konfoly.duckdns.org/mentalist/season/3/) | 24 |
| [4 сезон](https://konfoly.duckdns.org/mentalist/season/4/) | 24 |
| [5 сезон](https://konfoly.duckdns.org/mentalist/season/5/) | 22 |
| [6 сезон](https://konfoly.duckdns.org/mentalist/season/6/) | 22 |
| [7 сезон](https://konfoly.duckdns.org/mentalist/season/7/) | 13 |

## Локальный запуск

Из корня репозитория запусти `python3 -m http.server 8000` и открой [localhost:8000](http://localhost:8000/).

После изменения шаблона или данных эпизодов пересобери статические страницы и карты сайта, затем запусти тесты.

```sh
node scripts/build-pages.mjs
node --test tests/*.test.mjs
```
