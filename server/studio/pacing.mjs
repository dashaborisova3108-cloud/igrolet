// Director runs a fixed 100 ms simulation. This is a design estimate, not a human play time.
export const targetMs=15*60_000;
export const minSteps=targetMs/100*.8;
export const maxSteps=targetMs/100*1.2;
export const chapterCount={minimum:6,maximum:12};
export const paceBrief=`Ориентир — ${targetMs/60000} минут интересной игры. Цель для bot — ${targetMs/100} шагов суммарно по всем главам. Допустимо ${minSteps}–${maxSteps} активных шагов и до ${maxSteps} шагов вместе с паузами. Бюджет на одну главу до 2400 шагов. Глав от ${chapterCount.minimum} до ${chapterCount.maximum}.`;
