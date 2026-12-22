# Лабораторная работа № 6

## Общая информация

- Студент: Бойко А.П.
- Группа: БАС2303
- Вариант: 3
- Объект тестирования: учебный интернет-магазин МТУСИ
- Инструмент тестирования: Playwright 1.66.1
- Язык программирования: TypeScript

## Цель работы

Настройка автоматизированного запуска E2E-тестов
с использованием GitHub Actions, анализ результатов
тестирования и проверка обнаружения ошибок в CI.

## Установка и локальный запуск

```powershell
npm.cmd ci
npx.cmd playwright --version
npx.cmd playwright install chromium
npx.cmd playwright test --project=chromium --list
npx.cmd playwright test --project=chromium --workers=1
```

## Переменные окружения

- STUDENT_NAME — ФИО студента.
- STUDENT_GROUP — учебная группа.

В GitHub Actions используются Repository Secrets.

## GitHub Actions

Workflow состоит из двух заданий:

- collect — установка зависимостей, получение списка
  тестов и сохранение списка в качестве артефакта.
- e2e — последовательное выполнение E2E-тестов.

## Результаты эксперимента

| Запуск | SHA коммита | Ссылка на запуск | Passed | Failed |
|---|---|---|---|---|
| А | SHA1 | https://github.com/BoikoBas2303/testing-lab6/actions/runs/51007882086 | 2 | 4 |
| Б | SHA1 | https://github.com/BoikoBas2303/testing-lab6/actions/runs/51011079648 | 1 | 5 |
| В | SHA1 | https://github.com/BoikoBas2303/testing-lab6/actions/runs/51013280926 | 2 | 4 |

## Вывод

Настроен автоматический запуск тестов при отправке
изменений в репозиторий. Эксперимент с намеренным
изменением ожидаемого результата позволяет проверить
обнаружение ошибок средствами непрерывной интеграции.

## Отчёт

[Отчёт по лабораторной работе № 6](./report.pdf)