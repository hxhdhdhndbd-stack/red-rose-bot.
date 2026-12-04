const http = require('http');
const { Telegraf } = require('telegraf');

const token = process.env.BOT_TOKEN;
const ownerId = Number(process.env.OWNER_ID || 0);
const port = Number(process.env.PORT || 3000);

if (!token) {
  console.error('BOT_TOKEN is missing!');
  process.exit(1);
}

// فتح منفذ HTTP لتجاوز فحص المنفذ في Render Web Service
http
  .createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Red Rose bot is alive');
  })
  .listen(port, '0.0.0.0', () => {
    console.log(`HTTP server listening on port ${port}`);
  });

const bot = new Telegraf(token);

// المجموعات المفعّلة: chatId -> boolean
const activatedChats = new Set();

// تخزين المكتومين بشكل مستمر: chatId -> Set(userId)
const mutedUsers = new Map();

// تخزين عدد رسائل كل عضو في كل مجموعة: `${chatId}:${userId}` -> number
const messageCounts = new Map();

function getChatMuteSet(chatId) {
  if (!mutedUsers.has(chatId)) {
    mutedUsers.set(chatId, new Set());
  }
  return mutedUsers.get(chatId);
}

function isUserMuted(chatId, userId) {
  return getChatMuteSet(chatId).has(userId);
}

function incrementUserMessages(chatId, userId) {
  const key = `${chatId}:${userId}`;
  const nextCount = (messageCounts.get(key) || 0) + 1;
  messageCounts.set(key, nextCount);
  return nextCount;
}

function getUserMessageCount(chatId, userId) {
  if (!chatId) return 0;
  return messageCounts.get(`${chatId}:${userId}`) || 0;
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

function formatUserDisplayName(user) {
  if (!user) return 'مستخدم';
  const full = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  return full || (user.username ? `@${user.username}` : 'مستخدم');
}

function buildActivationMessage({ auto, actorName, adminsCount, chatTitle }) {
  const titleLine = auto ? '• المجموعه تم تفعيلها تلقائي' : '• المجموعه تم تفعيلها';
  return (
    `${titleLine}\n` +
    `• بواسطة ↤︎ ${actorName}\n` +
    `• عدد الادمنيه ↤︎ ${adminsCount}\n` +
    `-\n` +
    `(${chatTitle})`
  );
}

// STA: الرتبة (مطور البوت / المالك / مشرف / العضو)
async function getUserRankSta(ctx, userId) {
  if (ownerId && userId === ownerId) return 'مطور البوت';
  if (!ctx.chat || (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup')) {
    return 'العضو';
  }
  try {
    const member = await ctx.telegram.getChatMember(ctx.chat.id, userId);
    if (member.status === 'creator') return 'المالك';
    if (member.status === 'administrator') return 'مشرف';
    return 'العضو';
  } catch {
    return 'العضو';
  }
}

// TIT: اللقب المخصص أو "لا يوجد"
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

async function getMemberRoleLabel(ctx, userId) {
  if (ownerId && userId === ownerId) return 'مطور البوت';
  if (!ctx.chat || (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup')) {
    return 'العضو';
  }
  try {
    const member = await ctx.telegram.getChatMember(ctx.chat.id, userId);
    if (member.status === 'creator') return 'المالك';
    if (member.status === 'administrator') return 'مشرف';
    return 'العضو';
  } catch {
    return 'العضو';
  }
}

async function isAdminOrOwner(ctx, userId) {
  if (ownerId && userId === ownerId) return true;
  if (!ctx.chat || (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup')) {
    return false;
  }
  try {
    const member = await ctx.telegram.getChatMember(ctx.chat.id, userId);
    return ['creator', 'administrator'].includes(member.status);
  } catch {
    return false;
  }
}

async function getUserBioText(ctx, userId) {
  try {
    const chatInfo = await ctx.telegram.getChat(userId);
    if (chatInfo && chatInfo.bio && chatInfo.bio.trim()) {
      return chatInfo.bio.trim();
    }
  } catch {
    // في حال عدم إتاحة النبذة
  }
  return 'لا توجد نبذة';
}

async function sendUserIdCard(ctx, targetUser) {
  const fullName =
    [targetUser.first_name, targetUser.last_name].filter(Boolean).join(' ') || 'بدون اسم';
  const usernameText = targetUser.username ? `@${targetUser.username}` : 'لا يوجد';
  const msgCount = getUserMessageCount(ctx.chat && ctx.chat.id, targetUser.id);
  const staValue = await getUserRankSta(ctx, targetUser.id);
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
    const firstPhotoSizes = photos && photos.photos && photos.photos[0];
    if (firstPhotoSizes && firstPhotoSizes.length > 0) {
      const bestPhoto = firstPhotoSizes[firstPhotoSizes.length - 1];
      await ctx.replyWithPhoto(bestPhoto.file_id, {
        caption,
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }
  } catch {
    // إذا لم تتوفر صورة البروفايل نرسل المعلومات كنص
  }

  await ctx.reply(caption, {
    reply_to_message_id: ctx.message.message_id,
  });
}

// تفعيل تلقائي عند رفع البوت إلى مشرف
bot.on('my_chat_member', async (ctx) => {
  const chat = ctx.chat;
  const update = ctx.myChatMember;
  if (!chat || !update) return;
  if (chat.type !== 'group' && chat.type !== 'supergroup') return;

  const oldStatus = update.old_chat_member && update.old_chat_member.status;
  const newStatus = update.new_chat_member && update.new_chat_member.status;

  if (newStatus === 'administrator' && oldStatus !== 'administrator') {
    activatedChats.add(chat.id);
    const adminsCount = await getAdminsCount(ctx, chat.id);
    const actorName = formatUserDisplayName(update.from);
    const chatTitle = chat.title || 'المجموعة';

    await ctx.telegram.sendMessage(
      chat.id,
      buildActivationMessage({
        auto: true,
        actorName,
        adminsCount,
        chatTitle,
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

  // 1) حذف أي رسالة يرسلها مستخدم مكتوم فوراً
  if (isGroup && isUserMuted(chat.id, from.id)) {
    try {
      await ctx.deleteMessage(ctx.message.message_id);
    } catch {
      // تأكد من تفعيل صلاحية حذف الرسائل للبوت
    }
    return;
  }

  // احتساب رسائل العضو في المجموعة
  if (isGroup) {
    incrementUserMessages(chat.id, from.id);
  }

  // 2) أمر "تفعيل"
  if (isGroup && text === 'تفعيل') {
    const botAdminNow = await isBotAdmin(ctx, chat.id);
    if (!botAdminNow) {
      await ctx.reply(
        'لم يتم تفعيل المجموعة الرجاء رفع البوت الى المشرف وكتابه تفعيل',
        { reply_to_message_id: ctx.message.message_id }
      );
      return;
    }

    activatedChats.add(chat.id);
    const adminsCount = await getAdminsCount(ctx, chat.id);
    const actorName = formatUserDisplayName(from);
    const chatTitle = chat.title || 'المجموعة';

    await ctx.reply(
      buildActivationMessage({
        auto: false,
        actorName,
        adminsCount,
        chatTitle,
      }),
      { reply_to_message_id: ctx.message.message_id }
    );
    return;
  }

  // 3) أمر "ايدي" يطلع معلومات الشخص الذي كتب الأمر
  if (text === 'ايدي') {
    await sendUserIdCard(ctx, from);
    return;
  }

  // 4) أمر "معلوماته" بالرد على رسالة شخص يطلع معلومات الشخص المردود عليه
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

  // 5) أمر "كتم" بالرد على رسالة (مستمر حتى كتابة "إلغاء الكتم")
  if (isGroup && text === 'كتم') {
    const allowed = await isAdminOrOwner(ctx, from.id);
    if (!allowed) {
      await ctx.reply('هذا الأمر متاح للإدارة فقط.', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }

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
    const targetRole = await getMemberRoleLabel(ctx, targetId);

    if (ownerId && targetId === ownerId) {
      await ctx.reply('لا يمكن كتم مطور البوت.', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }

    const targetIsAdmin = await isAdminOrOwner(ctx, targetId);
    if (targetIsAdmin) {
      await ctx.reply('لا يمكن كتم مشرف في المجموعة.', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }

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
    } catch {
      // يعتمد البوت أيضاً على الحذف الفوري لرسائل المكتوم
    }

    await ctx.reply(`تم كتم ${targetRole} وحسابه: ${targetName}`, {
      reply_to_message_id: ctx.message.message_id,
    });
    return;
  }

  // 6) أمر "إلغاء الكتم" بالرد على رسالة
  if (isGroup && (text === 'إلغاء الكتم' || text === 'الغاء الكتم')) {
    const allowed = await isAdminOrOwner(ctx, from.id);
    if (!allowed) {
      await ctx.reply('هذا الأمر متاح للإدارة فقط.', {
        reply_to_message_id: ctx.message.message_id,
      });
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
          can_send_photos: true,
          can_send_videos: true,
          can_send_video_notes: true,
          can_send_voice_notes: true,
          can_send_polls: true,
          can_send_other_messages: true,
          can_add_web_page_previews: true,
        },
      });
    } catch {
      // تجاهل إذا لم يكن مقيداً على مستوى تليجرام
    }

    await ctx.reply(`تم إلغاء الكتم عن ${targetName}.`, {
      reply_to_message_id: ctx.message.message_id,
    });
    return;
  }

  // 7) حماية الروابط للأعضاء العاديين
  const entities = [
    ...(ctx.message.entities || []),
    ...(ctx.message.caption_entities || []),
  ];
  const hasLinkEntity = entities.some((e) => e.type === 'url' || e.type === 'text_link');
  const hasPlainUrl = /(https?:\/\/|t\.me\/|www\.)\S+/i.test(
    text || ctx.message.caption || ''
  );

  if (isGroup && (hasLinkEntity || hasPlainUrl)) {
    const exempt = await isAdminOrOwner(ctx, from.id);
    if (!exempt) {
      try {
        await ctx.deleteMessage(ctx.message.message_id);
      } catch {
        // تأكد من تفعيل صلاحية حذف الرسائل للبوت
      }
      await ctx.reply(
        `عذراً ${from.first_name || 'عزيزي'}، يُمنع إرسال الروابط في المجموعة.`,
        { reply_to_message_id: ctx.message.message_id }
      );
    }
    return;
  }

  return next();
});

bot.launch({ allowedUpdates: ['message', 'my_chat_member'] }).then(() => {
  console.log('Red Rose bot is running...');
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
