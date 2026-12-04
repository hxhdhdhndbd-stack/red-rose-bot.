const { Telegraf } = require('telegraf');

const token = process.env.BOT_TOKEN;
const ownerId = Number(process.env.OWNER_ID || 0);

if (!token) {
  console.error('BOT_TOKEN is missing!');
  process.exit(1);
}

const bot = new Telegraf(token);

// تخزين المكتومين مؤقتاً: chatId -> Map(userId -> untilTimestampMs)
const mutedUsers = new Map();

function getChatMuteMap(chatId) {
  if (!mutedUsers.has(chatId)) {
    mutedUsers.set(chatId, new Map());
  }
  return mutedUsers.get(chatId);
}

function isUserMuted(chatId, userId) {
  const map = getChatMuteMap(chatId);
  const until = map.get(userId);
  if (!until) return false;
  if (Date.now() >= until) {
    map.delete(userId);
    return false;
  }
  return true;
}

async function getMemberRoleLabel(ctx, userId) {
  if (ownerId && userId === ownerId) return 'مالك البوت';
  if (!ctx.chat || (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup')) {
    return 'مستخدم';
  }
  try {
    const member = await ctx.telegram.getChatMember(ctx.chat.id, userId);
    if (member.status === 'creator') return 'مالك المجموعة';
    if (member.status === 'administrator') return 'مشرف';
    return 'عضو';
  } catch {
    return 'عضو';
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

async function sendUserIdCard(ctx, targetUser) {
  const fullName =
    [targetUser.first_name, targetUser.last_name].filter(Boolean).join(' ') || 'بدون اسم';
  const usernameText = targetUser.username ? `@${targetUser.username}` : 'لا يوجد';
  const roleLabel = await getMemberRoleLabel(ctx, targetUser.id);
  const mutedNow =
    ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup')
      ? isUserMuted(ctx.chat.id, targetUser.id)
        ? 'مكتوم'
        : 'غير مكتوم'
      : 'غير متاح';

  const caption =
    `معلومات الحساب:\n` +
    `• الاسم: ${fullName}\n` +
    `• المعرف: ${usernameText}\n` +
    `• الآيدي: ${targetUser.id}\n` +
    `• الرتبة: ${roleLabel}\n` +
    `• الحالة: ${mutedNow}`;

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

  await ctx.reply(`${caption}\n• الصورة: لا توجد صورة شخصية متاحة`, {
    reply_to_message_id: ctx.message.message_id,
  });
}

bot.start(async (ctx) => {
  await ctx.reply(
    'أهلاً بك في بوت الحماية Red Rose الخاص بمجتمع Silver Palace | ArabVerse.\n\n' +
      'الأوامر المتاحة:\n' +
      '• ايدي — عرض صورة ومعلومات الحساب (أو الشخص المردود عليه)\n' +
      '• كتم — كتم العضو بالرد على رسالته (افتراضياً 10 دقائق، أو اكتب: كتم 30)\n' +
      '• فك الكتم — إزالة الكتم بالرد على رسالة العضو\n' +
      '• رسائل العضو المكتوم تُحذف تلقائياً.'
  );
});

bot.on('message', async (ctx, next) => {
  const chat = ctx.chat;
  const from = ctx.from;
  if (!chat || !from) return next();

  const isGroup = chat.type === 'group' || chat.type === 'supergroup';
  const text = ctx.message.text ? ctx.message.text.trim() : '';

  // 1) أمر "ايدي" لعرض صورة ومعلومات الحساب
  if (text === 'ايدي') {
    const replyTarget =
      ctx.message.reply_to_message && ctx.message.reply_to_message.from
        ? ctx.message.reply_to_message.from
        : from;
    await sendUserIdCard(ctx, replyTarget);
    return;
  }

  // 2) أمر "كتم" أو "كتم <دقائق>" بالرد على رسالة
  if (isGroup && /^كتم(\s+\d+)?$/u.test(text)) {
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

    const targetId = replyMsg.from.id;
    const targetName = replyMsg.from.first_name || 'المستخدم';

    if (ownerId && targetId === ownerId) {
      await ctx.reply('لا يمكن كتم مالك البوت.', {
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

    const match = text.match(/^كتم(?:\s+(\d+))?$/u);
    const minutes = match && match[1] ? Math.max(1, parseInt(match[1], 10)) : 10;
    const untilMs = Date.now() + minutes * 60 * 1000;

    getChatMuteMap(chat.id).set(targetId, untilMs);

    try {
      await ctx.telegram.restrictChatMember(chat.id, targetId, {
        until_date: Math.floor(untilMs / 1000),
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

    await ctx.reply(`تم كتم ${targetName} لمدة ${minutes} دقيقة، وسيتم حذف رسائله تلقائياً.`, {
      reply_to_message_id: ctx.message.message_id,
    });
    return;
  }

  // 3) أمر "فك الكتم" بالرد على رسالة
  if (isGroup && text === 'فك الكتم') {
    const allowed = await isAdminOrOwner(ctx, from.id);
    if (!allowed) {
      await ctx.reply('هذا الأمر متاح للإدارة فقط.', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }

    const replyMsg = ctx.message.reply_to_message;
    if (!replyMsg || !replyMsg.from) {
      await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: فك الكتم', {
        reply_to_message_id: ctx.message.message_id,
      });
      return;
    }

    const targetId = replyMsg.from.id;
    const targetName = replyMsg.from.first_name || 'المستخدم';
    getChatMuteMap(chat.id).delete(targetId);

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

    await ctx.reply(`تم فك الكتم عن ${targetName}.`, {
      reply_to_message_id: ctx.message.message_id,
    });
    return;
  }

  // 4) حذف أي رسالة يرسلها مستخدم مكتوم فوراً
  if (isGroup && isUserMuted(chat.id, from.id)) {
    try {
      await ctx.deleteMessage(ctx.message.message_id);
    } catch {
      // تأكد من تفعيل صلاحية حذف الرسائل للبوت
    }
    return;
  }

  // 5) حماية الروابط للأعضاء العاديين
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

bot.launch().then(() => {
  console.log('Red Rose bot is running...');
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
                      
