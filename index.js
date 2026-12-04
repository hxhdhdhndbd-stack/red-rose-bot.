const http = require('http');
const { Telegraf } = require('telegraf');

const token = process.env.BOT_TOKEN;
const ownerId = Number(process.env.OWNER_ID || 0);
const port = Number(process.env.PORT || 3000);

if (!token) {
  console.error('BOT_TOKEN is missing!');
  process.exit(1);
}

http
  .createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Red Rose bot is alive');
  })
  .listen(port, '0.0.0.0', () => {
    console.log(`HTTP server listening on port ${port}`);
  });

const bot = new Telegraf(token);

let botCallName = 'وردة';
const nameCallReplies = ['نعم؟', 'تفضل؟', 'آمر؟', 'أسمعك؟', 'شنو تحتاجه؟'];
let nameCallReplyIndex = 0;

const awaitingNewBotName = new Set();
const mutedUsers = new Map();
const messageCounts = new Map();
const warnCounts = new Map();
const strikeCounts = new Map();

// رتب داخلية لكل مجموعة: chatId -> Map(userId -> 'مالك' | 'مشرف' | 'مدير' | 'مميز' | 'عضو')
const customRoles = new Map();

const RANK_LEVEL = {
  عضو: 1,
  مميز: 2,
  مدير: 3,
  مشرف: 4,
  مالك: 5,
  مطور: 6,
};

function isBotDeveloper(userId) {
  return Boolean(ownerId && Number(userId) === ownerId);
}

function getChatRoleMap(chatId) {
  if (!customRoles.has(chatId)) customRoles.set(chatId, new Map());
  return customRoles.get(chatId);
}

function getChatMuteSet(chatId) {
  if (!mutedUsers.has(chatId)) mutedUsers.set(chatId, new Set());
  return mutedUsers.get(chatId);
}

function isUserMuted(chatId, userId) {
  return getChatMuteSet(chatId).has(userId);
}

function incrementUserMessages(chatId, userId) {
  const key = `${chatId}:${userId}`;
  const next = (messageCounts.get(key) || 0) + 1;
  messageCounts.set(key, next);
  return next;
}

function getUserMessageCount(chatId, userId) {
  if (!chatId) return 0;
  return messageCounts.get(`${chatId}:${userId}`) || 0;
}

function formatUserDisplayName(user) {
  if (!user) return 'مستخدم';
  const full = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  return full || (user.username ? `@${user.username}` : 'مستخدم');
}

function getNextNameReply() {
  const reply = nameCallReplies[nameCallReplyIndex % nameCallReplies.length];
  nameCallReplyIndex += 1;
  return reply;
}

async function getTelegramMemberStatus(ctx, chatId, userId) {
  if (!chatId) return null;
  try {
    const member = await ctx.telegram.getChatMember(chatId, userId);
    return member ? member.status : null;
  } catch {
    return null;
  }
}

// تحديد الرتبة الدقيقة للشخص داخل المجموعة
async function resolveUserRank(ctx, userId) {
  if (isBotDeveloper(userId)) return 'مطور';

  const chatId = ctx.chat && ctx.chat.id;
  const isGroup = ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup');
  if (!isGroup || !chatId) return 'عضو';

  const tgStatus = await getTelegramMemberStatus(ctx, chatId, userId);
  if (tgStatus === 'creator') return 'مالك';
  if (tgStatus === 'administrator') return 'مشرف';

  const assigned = getChatRoleMap(chatId).get(userId);
  if (assigned && RANK_LEVEL[assigned]) return assigned;

  return 'عضو';
}

function formatRankLabelForCard(rankKey) {
  switch (rankKey) {
    case 'مطور':
      return 'مطور البوت';
    case 'مالك':
      return 'المالك';
    case 'مشرف':
      return 'مشرف';
    case 'مدير':
      return 'مدير';
    case 'مميز':
      return 'عضو مميز';
    default:
      return 'العضو';
  }
}

function formatRankLabelForMute(rankKey) {
  switch (rankKey) {
    case 'مطور':
      return 'مطور البوت';
    case 'مالك':
      return 'المالك';
    case 'مشرف':
      return 'المشرف';
    case 'مدير':
      return 'المدير';
    case 'مميز':
      return 'العضو المميز';
    default:
      return 'العضو';
  }
}

async function isBotAdmin(ctx, chatId) {
  try {
    const botInfo = await ctx.telegram.getMe();
    const member = await ctx.telegram.getChatMember(chatId, botInfo.id);
    return member.status === 'administrator' || member.status === 'creator';
  } catch {
    return false;
  }
}

async function getAdminsCount(ctx, chatId) {
  try {
    const admins = await ctx.telegram.getChatAdministrators(chatId);
    return Array.isArray(admins) ? admins.length : 0;
  } catch {
    return 0;
  }
}

function buildActivationMessage({ auto, actorName, adminsCount, chatTitle }) {
  const head = auto ? '• المجموعه تم تفعيلها تلقائي' : '• المجموعه تم تفعيلها';
  return `${head}\n• بواسطة ↤︎ ${actorName}\n• عدد الادمنيه ↤︎ ${adminsCount}\n-\n(${chatTitle})`;
}

async function getUserTitleTit(ctx, userId) {
  if (!ctx.chat || (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup')) {
    return 'لا يوجد';
  }
  try {
    const member = await ctx.telegram.getChatMember(ctx.chat.id, userId);
    if (member.custom_title && member.custom_title.trim()) {
      return member.custom_title.trim();
    }
    return 'لا يوجد';
  } catch {
    return 'لا يوجد';
  }
}

async function getUserBioText(ctx, userId) {
  try {
    const info = await ctx.telegram.getChat(userId);
    if (info && info.bio && info.bio.trim()) return info.bio.trim();
  } catch {}
  return 'لا توجد نبذة';
}

async function sendUserIdCard(ctx, targetUser) {
  const fullName =
    [targetUser.first_name, targetUser.last_name].filter(Boolean).join(' ') || 'بدون اسم';
  const usernameText = targetUser.username ? `@${targetUser.username}` : 'لا يوجد';
  const msgCount = getUserMessageCount(ctx.chat && ctx.chat.id, targetUser.id);
  const rankKey = await resolveUserRank(ctx, targetUser.id);
  const staValue = formatRankLabelForCard(rankKey);
  const titValue = await getUserTitleTit(ctx, targetUser.id);
  const bioText = await getUserBioText(ctx, targetUser.id);

  const caption =
    `𝐍𝐀𝐌𝐄 ▹ ${fullName}\n` +
    `𝐔𝐒𝐄 ▹ ${usernameText}\n` +
    `𝐌𝐒𝐆 ▹ ${msgCount}\n` +
    `𝐈𝐃 ▹ ${targetUser.id}\n` +
    `𝐒𝐓𝐀 ▹ ${staValue}\n` +
    `𝐓𝐈𝐓 ▹ ${titValue}\n` +
    `𝐁𝐈𝐎 ▹ ${bioText}`;

  try {
    const photos = await ctx.telegram.getUserProfilePhotos(targetUser.id, 0, 1);
    const sizes = photos && photos.photos && photos.photos[0];
    if (sizes && sizes.length > 0) {
      await ctx.replyWithPhoto(sizes[sizes.length - 1].file_id, {
        caption,
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }
  } catch {}

  await ctx.reply(caption, { reply_to_message_id: ctx.message.message_id });
}

// التحقق من صلاحية تنفيذ الأوامر الإدارية حسب الرتبة
async function canActorActOnTarget(ctx, actorId, targetId, actionName) {
  if (Number(actorId) === Number(targetId)) {
    await ctx.reply(`ما تكدر تطبق (${actionName}) على نفسك.`, {
      reply_to_message_id: ctx.message.message_id,
    });
    return false;
  }

  const actorRank = await resolveUserRank(ctx, actorId);
  const targetRank = await resolveUserRank(ctx, targetId);

  // العضو المميز والعضو العادي بدون أي صلاحيات في البوت
  if (RANK_LEVEL[actorRank] < RANK_LEVEL['مدير']) {
    await ctx.reply('هذا الأمر متاح للإدارة فقط (المدير، المشرف، المالك، مطور البوت).', {
      reply_to_message_id: ctx.message.message_id,
    });
    return false;
  }

  // المالك والمطور لا يمكن كتمهما أو طردهما أو إنذارهما أو تحذيرهما أبداً
  if (targetRank === 'مطور' || targetRank === 'مالك') {
    await ctx.reply(`لا يمكن ${actionName} المالك أو مطور البوت.`, {
      reply_to_message_id: ctx.message.message_id,
    });
    return false;
  }

  // المدير يكتم/يطرد/ينذر/يحذر فقط العضو المميز والعضو العادي
  if (actorRank === 'مدير') {
    if (RANK_LEVEL[targetRank] >= RANK_LEVEL['مدير']) {
      await ctx.reply(`المدير يقدر يطبق (${actionName}) على العضو المميز والعضو فقط.`, {
        reply_to_message_id: ctx.message.message_id,
      });
      return false;
    }
    return true;
  }

  // المشرف يكتم/يطرد/ينذر/يحذر المدير والعضو المميز والعضو (وليس مشرفاً مثله ولا المالك ولا المطور)
  if (actorRank === 'مشرف') {
    if (RANK_LEVEL[targetRank] >= RANK_LEVEL['مشرف']) {
      await ctx.reply(`المشرف يقدر يطبق (${actionName}) على المدير والعضو المميز والعضو فقط.`, {
        reply_to_message_id: ctx.message.message_id,
      });
      return false;
    }
    return true;
  }

  // المالك ومطور البوت يطبقان على الكل (أدنى من رتبتهما)
  return RANK_LEVEL[actorRank] > RANK_LEVEL[targetRank];
}

async function kickUserFromChat(ctx, chatId, targetId) {
  await ctx.telegram.banChatMember(chatId, targetId);
  await ctx.telegram.unbanChatMember(chatId, targetId, { only_if_banned: true });
}

async function applyStrike(ctx, chatId, targetUser, sourceLabel) {
  const key = `${chatId}:${targetUser.id}`;
  const nextStrikes = (strikeCounts.get(key) || 0) + 1;
  const targetName = formatUserDisplayName(targetUser);

  if (nextStrikes >= 3) {
    strikeCounts.set(key, 0);
    warnCounts.set(key, 0);
    try {
      await kickUserFromChat(ctx, chatId, targetUser.id);
      await ctx.reply(
        `تم إعطاء (${targetName}) الإنذار (3/3) ${sourceLabel} وتم طرده من المجموعة تلقائياً.`,
        { reply_to_message_id: ctx.message.message_id }
      );
    } catch (err) {
      await ctx.reply(
        `وصل (${targetName}) إلى الإنذار (3/3) ${sourceLabel}، لكن تعذر طرده: ${
          err && err.description ? err.description : 'تأكد من صلاحية الحظر للبوت'
        }`,
        { reply_to_message_id: ctx.message.message_id }
      );
    }
    return;
  }

  strikeCounts.set(key, nextStrikes);
  await ctx.reply(
    `تم إعطاء (${targetName}) إنذاراً (${nextStrikes}/3) ${sourceLabel}.`,
    { reply_to_message_id: ctx.message.message_id }
  );
}

bot.on('my_chat_member', async (ctx) => {
  const chat = ctx.chat;
  const update = ctx.myChatMember;
  if (!chat || !update) return;
  if (chat.type !== 'group' && chat.type !== 'supergroup') return;

  const oldStatus = update.old_chat_member && update.old_chat_member.status;
  const newStatus = update.new_chat_member && update.new_chat_member.status;

  if (newStatus === 'administrator' && oldStatus !== 'administrator') {
    const adminsCount = await getAdminsCount(ctx, chat.id);
    const actorName = formatUserDisplayName(update.from);
    await ctx.telegram.sendMessage(
      chat.id,
      buildActivationMessage({
        auto: true,
        actorName,
        adminsCount,
        chatTitle: chat.title || 'المجموعة',
      })
    );
  }
});

bot.start(async (ctx) => {
  await ctx.reply(
    '• حللتم أهلًا ووطِئتم سهلًا \n' +
      'بالبوت الخاص بمجتمع Silver palace\n' +
      '• إختصاص البوت حماية المجموعات\n' +
      '• يمكنك إضافة البوت الى مجموعتك ورفعه كأدمن.\n' +
      '• بعد رفع البوت كأدمن (مشرف) أرسل "تفعيل" .'
  );
});

bot.on('message', async (ctx, next) => {
  const chat = ctx.chat;
  const from = ctx.from;
  if (!chat || !from) return next();

  const isGroup = chat.type === 'group' || chat.type === 'supergroup';
  const text = ctx.message.text ? ctx.message.text.trim() : '';

  if (isGroup && isUserMuted(chat.id, from.id)) {
    try {
      await ctx.deleteMessage(ctx.message.message_id);
    } catch {}
    return;
  }

  if (isGroup) incrementUserMessages(chat.id, from.id);

  // إدارة الرتب الداخلية (مدير / مميز) بالرد على رسالة العضو
  if (
    isGroup &&
    ['رفع مدير', 'تنزيل مدير', 'رفع مميز', 'تنزيل مميز'].includes(text)
  ) {
    const actorRank = await resolveUserRank(ctx, from.id);
    if (RANK_LEVEL[actorRank] < RANK_LEVEL['مشرف']) {
      await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }

    const replyMsg = ctx.message.reply_to_message;
    if (!replyMsg || !replyMsg.from) {
      await ctx.reply(`يرجى الرد على رسالة العضو ثم كتابة: ${text}`, {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }

    const targetUser = replyMsg.from;
    const targetRank = await resolveUserRank(ctx, targetUser.id);
    if (targetRank === 'مطور' || targetRank === 'مالك' || targetRank === 'مشرف') {
      await ctx.reply('لا يمكن تغيير رتبة المطور أو المالك أو المشرف بأوامر الرتب الداخلية.', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }

    const roleMap = getChatRoleMap(chat.id);
    const targetName = formatUserDisplayName(targetUser);

    if (text === 'رفع مدير') {
      roleMap.set(targetUser.id, 'مدير');
      await ctx.reply(`تم رفع (${targetName}) إلى رتبة: مدير.`, {
        reply_to_message_id: ctx.message.message_id,
      });
    } else if (text === 'تنزيل مدير') {
      roleMap.set(targetUser.id, 'عضو');
      await ctx.reply(`تم تنزيل (${targetName}) من رتبة مدير إلى: عضو.`, {
        reply_to_message_id: ctx.message.message_id,
      });
    } else if (text === 'رفع مميز') {
      if (roleMap.get(targetUser.id) !== 'مدير') {
        roleMap.set(targetUser.id, 'مميز');
      }
      await ctx.reply(`تم رفع (${targetName}) إلى رتبة: عضو مميز.`, {
        reply_to_message_id: ctx.message.message_id,
      });
    } else if (text === 'تنزيل مميز') {
      if (roleMap.get(targetUser.id) === 'مميز') {
        roleMap.delete(targetUser.id);
      }
      await ctx.reply(`تم تنزيل (${targetName}) من رتبة عضو مميز إلى: عضو.`, {
        reply_to_message_id: ctx.message.message_id,
      });
    }
    return;
  }

  if (awaitingNewBotName.has(from.id) && isBotDeveloper(from.id) && text) {
    if (text === 'إلغاء' || text === 'الغاء') {
      awaitingNewBotName.delete(from.id);
      await ctx.reply('تم إلغاء تغيير اسم البوت.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    botCallName = text;
    nameCallReplyIndex = 0;
    awaitingNewBotName.delete(from.id);
    await ctx.reply(
      `تم تغيير اسم نداء البوت إلى: ${botCallName}\nالآن من يكتب "${botCallName}" سأرد عليه بردود متغيرة.`,
      { reply_to_message_id: ctx.message.message_id }
    );
    return;
  }

  if (text === 'تغيير اسم البوت') {
    if (!isBotDeveloper(from.id)) {
      await ctx.reply('هذا الأمر متاح لمطور البوت فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    awaitingNewBotName.add(from.id);
    await ctx.reply(
      `الاسم الحالي للبوت هو: ${botCallName}\nأرسل الآن الاسم الجديد للبوت (أو اكتب "إلغاء").`,
      { reply_to_message_id: ctx.message.message_id }
    );
    return;
  }

  if (isGroup && text === 'تفعيل') {
    const okAdmin = await isBotAdmin(ctx, chat.id);
    if (!okAdmin) {
      await ctx.reply(
        'لم يتم تفعيل المجموعة الرجاء رفع البوت الى المشرف وكتابه تفعيل',
        { reply_to_message_id: ctx.message.message_id }
      );
      return;
    }
    const adminsCount = await getAdminsCount(ctx, chat.id);
    await ctx.reply(
      buildActivationMessage({
        auto: false,
        actorName: formatUserDisplayName(from),
        adminsCount,
        chatTitle: chat.title || 'المجموعة',
      }),
      { reply_to_message_id: ctx.message.message_id }
    );
    return;
  }

  if (text === 'ايدي') {
    await sendUserIdCard(ctx, from);
    return;
  }

  if (text === 'معلوماته') {
    const replyMsg = ctx.message.reply_to_message;
    if (!replyMsg || !replyMsg.from) {
      await ctx.reply('يرجى الرد على رسالة الشخص ثم كتابة: معلوماته', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }
    await sendUserIdCard(ctx, replyMsg.from);
    return;
  }

  if (isGroup && text === 'طرد') {
    const replyMsg = ctx.message.reply_to_message;
    if (!replyMsg || !replyMsg.from) {
      await ctx.reply('يرجى الرد على رسالة العضو المطلوب طرده ثم كتابة: طرد', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }
    const targetUser = replyMsg.from;
    if (!(await canActorActOnTarget(ctx, from.id, targetUser.id, 'طرد'))) return;

    try {
      await kickUserFromChat(ctx, chat.id, targetUser.id);
      await ctx.reply(`تم طرد (${formatUserDisplayName(targetUser)}) من المجموعة.`, {
        reply_to_message_id: ctx.message.message_id,
      });
    } catch (err) {
      await ctx.reply(
        `تعذر طرد العضو: ${err && err.description ? err.description : 'تأكد من صلاحية الحظر للبوت'}`,
        { reply_to_message_id: ctx.message.message_id }
      );
    }
    return;
  }

  if (isGroup && (text === 'إنذار' || text === 'انذار')) {
    const replyMsg = ctx.message.reply_to_message;
    if (!replyMsg || !replyMsg.from) {
      await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: إنذار', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }
    const targetUser = replyMsg.from;
    if (!(await canActorActOnTarget(ctx, from.id, targetUser.id, 'إنذار'))) return;

    await applyStrike(ctx, chat.id, targetUser, 'مباشر');
    return;
  }

  if (isGroup && text === 'تحذير') {
    const replyMsg = ctx.message.reply_to_message;
    if (!replyMsg || !replyMsg.from) {
      await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: تحذير', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }
    const targetUser = replyMsg.from;
    if (!(await canActorActOnTarget(ctx, from.id, targetUser.id, 'تحذير'))) return;

    const warnKey = `${chat.id}:${targetUser.id}`;
    const nextWarns = (warnCounts.get(warnKey) || 0) + 1;
    const targetName = formatUserDisplayName(targetUser);

    if (nextWarns >= 3) {
      warnCounts.set(warnKey, 0);
      await ctx.reply(`أكمل (${targetName}) 3 تحذيرات وتم تحويلها إلى إنذار واحد.`, {
        reply_to_message_id: ctx.message.message_id,
      });
      await applyStrike(ctx, chat.id, targetUser, 'ناتج عن 3 تحذيرات');
      return;
    }

    warnCounts.set(warnKey, nextWarns);
    await ctx.reply(
      `تم إعطاء (${targetName}) تحذيراً (${nextWarns}/3) — كل 3 تحذيرات تتحول إلى إنذار.`,
      { reply_to_message_id: ctx.message.message_id }
    );
    return;
  }

  if (isGroup && text === 'كتم') {
    const replyMsg = ctx.message.reply_to_message;
    if (!replyMsg || !replyMsg.from) {
      await ctx.reply('يرجى الرد على رسالة العضو المطلوب كتمه ثم كتابة: كتم', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }
    const targetUser = replyMsg.from;
    const targetId = targetUser.id;
    const targetName = targetUser.first_name || 'المستخدم';
    const targetRankKey = await resolveUserRank(ctx, targetId);
    const targetRoleLabel = formatRankLabelForMute(targetRankKey);

    if (!(await canActorActOnTarget(ctx, from.id, targetId, 'كتم'))) return;

    getChatMuteSet(chat.id).add(targetId);
    const farFutureUnix = Math.floor(Date.now() / 1000) + 366 * 24 * 60 * 60;
    try {
      await ctx.telegram.restrictChatMember(chat.id, targetId, {
        until_date: farFutureUnix,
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
          can_add_web_page_previews: false,
        },
      });
    } catch {}

    await ctx.reply(`تم كتم ${targetRoleLabel} وحسابه: ${targetName}`, {
      reply_to_message_id: ctx.message.message_id,
    });
    return;
  }

  if (isGroup && (text === 'إلغاء الكتم' || text === 'الغاء الكتم')) {
    const actorRank = await resolveUserRank(ctx, from.id);
    if (RANK_LEVEL[actorRank] < RANK_LEVEL['مدير']) {
      await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const replyMsg = ctx.message.reply_to_message;
    if (!replyMsg || !replyMsg.from) {
      await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: إلغاء الكتم', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }
    const targetId = replyMsg.from.id;
    const targetName = replyMsg.from.first_name || 'المستخدم';
    getChatMuteSet(chat.id).delete(targetId);
    try {
      await ctx.telegram.restrictChatMember(chat.id, targetId, {
        permissions: {
          can_send_messages: true,
          can_send_audios: true,
          can_send_documents: true,
     
