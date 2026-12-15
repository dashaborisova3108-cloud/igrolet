// Director runs a fixed 100 ms simulation. This is a design estimate, not a human play time.
export const targetMs=15*60_000;
export const minSteps=targetMs/100*.8;
export const maxSteps=targetMs/100*1.2;
export const chapterCount={minimum:6,maximum:12};
export const paceBrief=`Ориентир — ${targetMs/60000} минут интересной игры. Цель для bot — ${targetMs/100} шагов суммарно по всем главам. Допустимо ${minSteps}–${maxSteps} активных шагов и до ${maxSteps} шагов вместе с паузами. Бюджет на одну главу до 2400 шагов. Глав от ${chapterCount.minimum} до ${chapterCount.maximum}.`;

// Current authoring target. Old archives continue to use their original budget.
export const compactChapters={minimum:3,maximum:6};
export const compactMinActiveSteps=5*60*10;
export const compactMaxSteps=15*60*10;
export const compactChapterSteps=1800;
export const compactBrief='Новая игра: 3–6 содержательных глав. Начни с 3, добавляй только если этого требует идея. Цель: примерно 6–9 минут. Минимум '+compactMinActiveSteps+' активных шагов (5 минут), в том числе перемещение и действия; паузы не считаются. Не более 15 минут контрольного прохождения. Не добавляй ожидания, пустые переходы, механические повторы и шаги для заполнения времени. Не более '+compactChapterSteps+' шагов на главу и '+compactMaxSteps+' на игру. Сначала спроектируй реальное прохождение, потом bot, затем графику. Выбирай только механики, которые нужны этой идее.';
