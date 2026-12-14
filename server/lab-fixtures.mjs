import { moderatePublication } from "./moderation.mjs";

const action = (label, delta, result, from = 0, to = from) => ({
  label,
  delta,
  result,
  from,
  to,
});
export const samples = {
  "Хочу перевозить котят через реку.": {
    title: "Усатый паром",
    goal: "Переправь обоих котят на остров.",
    limit: "Реку пересекаем за ход. Можно возвращаться с пассажиром.",
    ending: "Котята на острове!",
    places: ["Берег", "Остров"],
    meters: ["На берегу", "В лодке", "Спасено"],
    initial: [2, 0, 0],
    target: [0, 0, 2],
    actions: [
      action("Взять котёнка и отплыть", [-1, 1, 0], "Причалили!", 0, 1),
      action("Высадить котёнка", [0, -1, 1], "Котёнок на острове", 1),
      action("Вернуться за котёнком", [0, 0, 0], "Снова у берега", 1, 0),
    ],
  },
  "Хочу настроить радугу светом.": {
    title: "Призма",
    goal: "Уравняй три луча на двух делениях.",
    limit: "Меняем яркость парами вместо настоящей оптики.",
    ending: "Радуга сияет!",
    places: ["Призма"],
    meters: ["Алый", "Лазурь", "Золото"],
    initial: [4, 1, 1],
    target: [2, 2, 2],
    actions: [
      action("Повернуть влево", [-1, 1, 0], "Лазурный луч ярче"),
      action("Повернуть вправо", [-1, 0, 1], "Золотой луч ярче"),
      action("Отразить в центр", [2, -1, -1], "Красный луч ярче"),
    ],
  },
  "Я строю мост из досок.": {
    title: "Мостик",
    goal: "Собери два пролёта, по две доски на каждый.",
    limit: "Строим по частям без симуляции тяжести.",
    ending: "Можно переходить!",
    places: ["Река"],
    meters: ["Брёвна", "Доски", "Пролёты"],
    initial: [0, 0, 0],
    target: [-1, -1, 2],
    actions: [
      action("Принести бревно", [1, 0, 0], "Есть бревно"),
      action("Распилить", [-1, 2, 0], "Готовы две доски"),
      action("Собрать пролёт", [0, -2, 1], "Мост стал длиннее"),
    ],
  },
};
// Synthetic second responses only. The first response below is deliberately impossible.
const command = (label, result, repeat = 1) => ({ label, result, repeat });
export const recovery = {
  "кот мяу собирает пирамиду": {
    title: "Кот Мяу",
    goal: "Помоги коту Мяу собрать пирамиду от большого кольца к маленькому.",
    limit: "Выбираем кольца кнопками.",
    ending: "Пирамида собрана!",
    mode: "order",
    actions: [
      command("Надеть большое кольцо", "Основание готово"),
      command("Надеть среднее кольцо", "Середина готова"),
      command("Надеть маленькое кольцо", "Вершина на месте"),
    ],
  },
  "Хочу сыграть ритм на барабане": {
    title: "Первый такт",
    goal: "Сыграй ритм на барабане — два удара, пауза и ещё удар.",
    limit: "Считаем удары без таймера.",
    ending: "Такт сыгран!",
    mode: "order",
    actions: [
      command("Ударить", "Бум", 2),
      command("Выдержать паузу", "Тишина"),
      command("Ударить", "Финальный удар"),
    ],
  },
  "Готовлю телескоп к наблюдению звёзд": {
    title: "Звёздная ночь",
    goal: "Подготовь телескоп и карту звёзд.",
    limit: "Только подготовка к наблюдению.",
    ending: "Можно смотреть на звёзды!",
    mode: "free",
    actions: [
      command("Снять крышку", "Объектив открыт"),
      command("Развернуть карту", "Карта готова"),
    ],
  },
};
const cmd = (label, result, count = 1) => ({ label, result, count });
export const intents = {
  "Кот собирает пирамиду": {
    mode: "transform",
    title: "Кот-строитель",
    ending: "Пирамида собрана!",
    actions: [
      cmd("Взять кирпич", "Взяли один кирпич.", 3),
      cmd("Собрать пирамиду", "Кирпичи сложены в пирамиду."),
    ],
  },
  "Кот готовит бургеры": {
    mode: "transform",
    title: "Кот-повар",
    ending: "Бургеры готовы!",
    actions: [
      cmd("Взять булочку", "Булочка на доске."),
      cmd("Приготовить начинку", "Начинка готова."),
      cmd("Приготовить бургер", "Бургер на тарелке.", 2),
    ],
  },
  "Лиса собирает 3 звезды": {
    mode: "collect",
    title: "Лиса и звёзды",
    ending: "Все звёзды собраны!",
    actions: [cmd("Подобрать звезду", "Звезда в лапках.", 3)],
  },
  "Пингвин хочет добраться до маяка": {
    mode: "reach",
    title: "Морской путь",
    ending: "Пингвин у маяка!",
    actions: [
      cmd("Прыгнуть на льдину", "Льдина качнулась."),
      cmd("Перейти мостик", "Берег рядом."),
      cmd("Дойти до маяка", "Мы у маяка."),
    ],
  },
  "Бобр чинит плот": {
    mode: "transform",
    title: "Мастер-бобр",
    ending: "Плот снова на воде!",
    actions: [
      cmd("Взять доску", "Доска под рукой."),
      cmd("Найти верёвку", "Верёвка нашлась."),
      cmd("Починить плот", "Доски связаны."),
    ],
  },
};
intents["кот мяу собирает пирамиду"] = intents["Кот собирает пирамиду"];
export const mock = {
  request: async (_, options) => {
    const { format, messages } = JSON.parse(options.body);
    const { idea } = JSON.parse(messages[1].content);
    const answer = Object.hasOwn(intents, idea) ? intents[idea] : null;
    return Response.json({
      done: true,
      message: { content: JSON.stringify(answer) },
    });
  },
  moderate: (fields) =>
    moderatePublication(fields, async (_, options) =>
      Response.json({
        allowed: true,
        results: JSON.parse(options.body).fields.map(({ path }) => ({
          path,
          decision: "allow",
        })),
      }),
    ),
};
