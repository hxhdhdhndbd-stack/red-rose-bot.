const { Telegraf } = require('telegraf');

const token = process.env.BOT_TOKEN;
const ownerId = Number(process.env.OWNER_ID || '5805097001');

if (!token) {
  console.error('Missing BOT_TOKEN environment variable');
  process.exit(1);
}

const bot = new Telegraf(token);
const warns = new Map();

async function isPrivileged(ctx) {
  if (ctx.from && ctx.from.id === ownerId) return true;
  if (!ctx.chat || (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup')) {
    return true;
  }
  const member = await ctx.telegram.getChatMember(ctx.chat.id, ctx.from.id);
  return member.status === 'administrator' || member.status === 'creator';
}

bot.command('start', (ctx) => {
  ctx.reply('بوت حماية Red Rose لـ Silver Palace | ArabVerse جاهز ويعمل.');
});

bot.command('myid', async (ctx) => {
  if (!ctx.from || ctx.from.id !== ownerId) return;
  await ctx.reply(`Owner ID: ${ownerId} | Chat ID: ${ctx.chat ? ctx.chat.id : 'private'}`);
});

bot.command('mute', async (ctx) => {
  if (!ctx.chat || (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup')) return;
  if (!(await isPrivileged(ctx))) return;

  const replyMsg = ctx.message && ctx.message.reply_to_message;
  if (!replyMsg || !replyMsg.from) {
    return ctx.reply('رد على رسالة العضو واكتب /mute [دقائق]، مثلاً: /mute 10');
  }

  const targetId = replyMsg.from.id;
  if (targetId === ownerId) {
    return ctx.reply('لا يمكن كتم حساب المالك.');
  }

  const targetMember = await ctx.telegram.getChatMember(ctx.chat.id, targetId);
  if (targetMember.status === 'administrator' || targetMember.status === 'creator') {
    return ctx.reply('لا يمكن كتم المشرفين.');
  }

  const parts = ctx.message.text.trim().split(/\s+/);
  const minutes = Math.max(1, Math.min(1440, Number(parts[1]) || 10));
  const untilDate = Math.floor(Date.now() / 1000) + minutes * 60;

  try {
    await ctx.telegram.restrictChatMember(ctx.chat.id, targetId, {
      until_date: untilDate,
      permissions: {
        can_send_messages: false,
        can_send_audios: false,
        can_send_documents: false,
        can_send_photos: false,
        can_send_videos: false,
        can_send_video_notes: false,
        can_send_voice_notes: false,
        can_send_polls: false,
        can_send_other_messages: false,
        can_add_web_page_previews: false
      }
    });
    await ctx.reply(`تم كتم @${replyMsg.from.username || replyMsg.from.first_name} لمدة ${minutes} دقيقة.`);
  } catch (err) {
    await ctx.reply('تأكد أن البوت مشرف ويمتلك صلاحية تقييد الأعضاء.');
  }
});

bot.on('message', async (ctx, next) => {
  const text = ctx.message.text || ctx.message.caption || '';
  const hasLink = /(https?:\/\/|t\.me\/|telegram\.me\/|www\.)\S+/i.test(text);

  if (hasLink && ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup')) {
    if (await isPrivileged(ctx)) return next();

    try {
      await ctx.deleteMessage();
    } catch (_) {}

    const key = `${ctx.chat.id}:${ctx.from.id}`;
    const count = (warns.get(key) || 0) + 1;
    warns.set(key, count);

    await ctx.reply(`@${ctx.from.username || ctx.from.first_name} يُمنع نشر الروابط. تحذير رقم (${count}).`);
    return;
  }
  return next();
});

bot.launch();
console.log('Red Rose bot is running...');

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
