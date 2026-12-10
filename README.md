# Игролёт

Хакатонный прототип мобильного генератора игр для детей 6–13 лет. Текущий игровой экран — горизонтальная 2D-бродилка с ходьбой, прыжками и применением предметов из рюкзака.

## Запуск 2D-демо

Используйте Node.js 24 или новее. Из корня репозитория запустите:

```powershell
npm --prefix quest-player ci
npm --prefix quest-player run dev
```

Откройте адрес из вывода Vite. В демо две сцены. Подойдите к кадке, найдите ключ, откройте дверь и войдите в лес. Там соберите огонёк и перетащите его к костру.

```powershell
npm --prefix quest-player test
npm --prefix quest-player run build
```

## Где что лежит

- [`quest-player/`](quest-player/) — актуальный проигрыватель, изображения и тесты.
- [`quest-player/src/walk-example.json`](quest-player/src/walk-example.json) — рабочий пример 2D-игры для интеграции с сервером.
- [`quest-player/src/walk-format.ts`](quest-player/src/walk-format.ts) — типы данных для этого примера.
- [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) — контекст хакатона, требования и задачи по интеграции.
- [`mobile-game/`](mobile-game/) — ранний Expo-прототип. Для текущего демо запускайте `quest-player/`.

Два уровня пока читаются из локального JSON. Генерация, общий каталог и публикация — следующий этап интеграции.
