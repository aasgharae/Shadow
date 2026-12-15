import type { Context, MiddlewareFn } from "grammy";
import { env } from "../../config/env.js";

export function isBotAdmin(userId: number): boolean {
  return env.ownerIds.has(userId) || env.adminIds.has(userId);
}

export function requirePrivateBotAdmin(): MiddlewareFn<Context> {
  return async (ctx, next) => {
    if (ctx.chat?.type !== "private" || !ctx.from || !isBotAdmin(ctx.from.id)) {
      await ctx.reply("این دستور فقط در گفت‌وگوی خصوصی و برای مدیران مجاز ربات در دسترس است.");
      return;
    }
    await next();
  };
}