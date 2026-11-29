/** The web bot's fixed numbers, shared by its rules (lib/demo/bot.ts) and the page. */
export const BOT_MAX_OPEN = 3;
export const BOT_SAME_DIR_MUL = 0.5;
export const BOT_DAILY_LOSS_PCT = 5;
export const BOT_DD_PCT = 15;
export const BOT_RISK = { min: 0.1, max: 5, default: 1 } as const;
