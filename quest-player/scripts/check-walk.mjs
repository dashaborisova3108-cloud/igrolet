import { readFile } from 'node:fs/promises';
import { validateWalkGame } from '../../shared/walk/validate-walk-game.ts';

const file = process.argv[2] ?? new URL('../../shared/walk/walk-example.json', import.meta.url);

try {
  const result = validateWalkGame(JSON.parse(await readFile(file, 'utf8')));
  if (result.ok) {
    console.log(`WalkGame: формат корректен, найден путь до финала. Сцен проверено: ${result.game.stages.length}.`);
  } else {
    console.error(`${result.code}: ${result.message}`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`Не удалось прочитать JSON: ${error.message}`);
  process.exitCode = 1;
}
