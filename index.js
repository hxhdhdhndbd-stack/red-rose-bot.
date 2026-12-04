const http = require('http');
const { Telegraf, Markup } = require('telegraf');

const token = process.env.BOT_TOKEN;
const ownerId = Number(process.env.OWNER_ID || 0);
const port = Number(process.env.PORT || 3000);
if (!token) process.exit(1);

http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Red Rose bot is alive');
}).listen(port, '0.0.0.0', () => console.log(`Port ${port}`));

const bot = new Telegraf(token);
let botCallName = 'وردة';
const nameReplies = ['نعم؟', 'تفضل؟', 'آمر؟', 'أسمعك؟', 'شنو تحتاجه؟'];
let replyIdx = 0;

const awaitingName = new Set();
const mutedUsers = new Map();
const msgCounts = new Map();
const warnCounts = new Map();
const strikeCounts = new Map();
const chatRanks = new Map();

const POWER = { عضو: 1, مميز: 2, مدير: 3, مشرف: 4, مالك: 5, مطور: 6 };
const isDev = (id) => Boolean(ownerId && Number(id) === ownerId);
const getMuteSet = (cid) => (mutedUsers.has(cid) ? mutedUsers.get(cid) : mutedUsers.set(cid, new Set()).get(cid));
const getRankMap = (cid) => (chatRanks.has(cid) ? chatRanks.get(cid) : chatRanks.set(cid, new Map()).get(cid));
const dispName = (u) => (!u ? 'مستخدم' : [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || (u.username ? `@${u.username}` : 'مستخدم'));

const rankAr = (k) => ({
  مطور: 'مطور البوت',
  مالك: 'المالك',
  مشرف: 'المشرف',
  مدير: 'المدير',
  مميز: 'العضو المميز',
  عضو: 'العضو',
}[k] || 'العضو');

const commandsKeyboard = Markup.keyboard([
  ['1', '2', '3'],
  ['اوامر Dev', 'اوامر التسليه'],
  ['اوامر خدميه'],
  ['التفعيل والتعطيل', 'القفل والفتح'],
]).resize();

function getCommandsSectionText(key) {
  switch (key) {
    case '1':
    case 'م 1':
    case 'اوامر الادمنيه':
      return '• أوامر الأدمنية والرتب:\n• كتم / إلغاء الكتم (بالرد)\n• طرد (بالرد)\n• تحذير / مسح التحذيرات (3 تحذيرات = إنذار)\n• إنذار / مسح الإنذارات (3 إنذارات = طرد)\n• رفع مدير / تنزيل مدير\n• رفع مميز / تنزيل مميز\n• رفع مشرف / تنزيل مشرف\n• رفع مالك / تنزيل مالك';
    case '2':
    case 'م 2':
    case 'اوامر الاعدادات':
      return '• أوامر الإعدادات:\n• حماية الروابط مفعلة للأعضاء\n• التفعيل التلقائي عند رفع البوت مشرفاً\n• احترام هرمية الرتب في جميع الأوامر';
    case '3':
    case 'م 3':
    case 'اوامر القفل - الفتح':
    case 'القفل والفتح':
      return '• أوامر القفل والفتح:\n• منع الروابط للأعضاء تلقائياً\n• الكتم الدائم وحذف رسائل المكتوم فوراً';
    case 'م 4':
    case 'اوامر التسليه':
      return `• أوامر التسلية والنداء:\n• نداء البوت بكتابة اسمه (${botCallName}) للرد المتغير\n• رتبتي (لعرض رتبتك الحالية)`;
    case 'م 5':
    case 'اوامر Dev':
      return '• أوامر المطور (Dev):\n• تغيير اسم البوت (متاح للمطور فقط)\n• إدارة رتب المجموعة بالكامل';
    case 'م 6':
    case 'اوامر خدميه':
      return '• الأوامر الخدمية:\n• ايدي (لعرض بطاقتك)\n• معلوماته (بالرد لعرض بطاقة الشخص)\n• الأوامر (لعرض قائمة الأوامر)';
    case 'التفعيل والتعطيل':
      return '• التفعيل والتعطيل:\n• ارفع البوت مشرفاً للتفعيل التلقائي أو أرسل: تفعيل\n• إلغاء الكتم (بالرد لإزالة الكتم)';
    default:
      return null;
  }
}

async function getRank(ctx, uid) {
  if (isDev(uid)) return 'مطور';
  const cid = ctx.chat && ctx.chat.id;
  const isGrp = ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup');
  if (!isGrp || !cid) return 'عضو';
  try {
    const m = await ctx.telegram.getChatMember(cid, uid);
    if (m && m.status === 'creator') return 'مالك';
    if (m && m.status === 'administrator') return 'مشرف';
  } catch {}
  return getRankMap(cid).get(uid) || 'عضو';
}

function setRank(ctx, uid, r) {
  const map = getRankMap(ctx.chat.id);
  if (r === 'عضو') map.delete(uid);
  else map.set(uid, r);
}

async function canAct(ctx, actorId, targetId, action) {
  if (Number(actorId) === Number(targetId)) {
    await ctx.reply(`ما تكدر تطبق (${action}) على نفسك.`, { reply_to_message_id: ctx.message.message_id });
    return false;
  }
  const aRank = await getRank(ctx, actorId);
  const tRank = await getRank(ctx, targetId);
  if (POWER[aRank] < POWER.مدير) {
    await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id });
    return false;
  }
  if (tRank === 'مطور' || tRank === 'مالك') {
    await ctx.reply(`لا يمكن تطبيق (${action}) على المالك أو مطور البوت.`, { reply_to_message_id: ctx.message.message_id });
    return false;
  }
  if (aRank === 'مدير' && POWER[tRank] >= POWER.مدير) {
    await ctx.reply(`المدير يقدر يطبق (${action}) على العضو المميز والعضو فقط.`, { reply_to_message_id: ctx.message.message_id });
    return false;
  }
  if (aRank === 'مشرف' && POWER[tRank] >= POWER.مشرف) {
    await ctx.reply(`المشرف يقدر يطبق (${action}) على المدير والعضو المميز والعضو فقط.`, { reply_to_message_id: ctx.message.message_id });
    return false;
  }
  return POWER[aRank] > POWER[tRank];
}

async function kickUser(ctx, cid, uid) {
  await ctx.telegram.banChatMember(cid, uid);
  await ctx.telegram.unbanChatMember(cid, uid, { only_if_banned: true });
}

async function addStrike(ctx, cid, targetUser, src) {
  const key = `${cid}:${targetUser.id}`;
  const next = (strikeCounts.get(key) || 0) + 1;
  const name = dispName(targetUser);
  if (next >= 3) {
    strikeCounts.set(key, 0);
    warnCounts.set(key, 0);
    try {
      await kickUser(ctx, cid, targetUser.id);
      await ctx.reply(`تم إعطاء (${name}) الإنذار (3/3) ${src} وتم طرده تلقائياً.`, { reply_to_message_id: ctx.message.message_id });
    } catch (e) {
      await ctx.reply(`وصل (${name}) إلى (3/3) ${src} وتعذر الطرد: ${e && e.description ? e.description : 'تحقق من صلاحية الحظر'}`, { reply_to_message_id: ctx.message.message_id });
    }
    return;
  }
  strikeCounts.set(key, next);
  await ctx.reply(`تم إعطاء (${name}) إنذاراً (${next}/3) ${src}.`, { reply_to_message_id: ctx.message.message_id });
}

async function sendCard(ctx, u) {
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || 'بدون اسم';
  const use = u.username ? `@${u.username}` : 'لا يوجد';
  const msg = ctx.chat ? (msgCounts.get(`${ctx.chat.id}:${u.id}`) || 0) : 0;
  const sta = rankAr(await getRank(ctx, u.id));
  let tit = 'لا يوجد';
  let bio = 'لا توجد نبذة';
  if (ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup')) {
    try {
      const m = await ctx.telegram.getChatMember(ctx.chat.id, u.id);
      if (m && m.custom_title && m.custom_title.trim()) tit = m.custom_title.trim();
    } catch {}
  }
  try {
    const info = await ctx.telegram.getChat(u.id);
    if (info && info.bio && info.bio.trim()) bio = info.bio.trim();
  } catch {}

  const caption = `𝐍𝐀𝐌𝐄 ▹ ${name}\n𝐔𝐒𝐄 ▹ ${use}\n𝐌𝐒𝐆 ▹ ${msg}\n𝐈𝐃 ▹ ${u.id}\n𝐒𝐓𝐀 ▹ ${sta}\n𝐓𝐈𝐓 ▹ ${tit}\n𝐁𝐈𝐎 ▹ ${bio}`;
  try {
    const ph = await ctx.telegram.getUserProfilePhotos(u.id, 0, 1);
    const sz = ph && ph.photos && ph.photos[0];
    if (sz && sz.length) {
      await ctx.replyWithPhoto(sz[sz.length - 1].file_id, { caption, reply_to_message_id: ctx.message.message_id });
      return;
    }
  } catch {}
  await ctx.reply(caption, { reply_to_message_id: ctx.message.message_id });
}
bot.on('my_chat_member', async (ctx) => {
  const chat = ctx.chat;
  const upd = ctx.myChatMember;
  if (!chat || !upd || (chat.type !== 'group' && chat.type !== 'supergroup')) return;
  if (upd.new_chat_member && upd.new_chat_member.status === 'administrator' && upd.old_chat_member?.status !== 'administrator') {
    let cnt = 0;
    try { const a = await ctx.telegram.getChatAdministrators(chat.id); cnt = a.length; } catch {}
    await ctx.telegram.sendMessage(chat.id, `• المجموعه تم تفعيلها تلقائي\n• بواسطة ↤︎ ${dispName(upd.from)}\n• عدد الادمنيه ↤︎ ${cnt}\n-\n(${chat.title || 'المجموعة'})`);
  }
});

bot.start((ctx) => ctx.reply('• حللتم أهلًا ووطِئتم سهلًا \nبالبوت الخاص بمجتمع Silver palace\n• إختصاص البوت حماية المجموعات\n• يمكنك إضافة البوت الى مجموعتك ورفعه كأدمن.\n• بعد رفع البوت كأدمن (مشرف) أرسل "تفعيل" .'));

bot.on('message', async (ctx, next) => {
  const chat = ctx.chat;
  const from = ctx.from;
  if (!chat || !from) return next();
  const isGrp = chat.type === 'group' || chat.type === 'supergroup';
  const text = ctx.message.text ? ctx.message.text.trim() : '';

  if (isGrp && getMuteSet(chat.id).has(from.id)) {
    try { await ctx.deleteMessage(ctx.message.message_id); } catch {}
    return;
  }
  if (isGrp) {
    const k = `${chat.id}:${from.id}`;
    msgCounts.set(k, (msgCounts.get(k) || 0) + 1);
  }

  if (text === 'الاوامر' || text === 'الأوامر') {
    await ctx.reply(
      '- أهلاً بك عزيزي في قائمة الاوامر :\n────────────────────\n• م 1 : اوامر الادمنيه\n• م 2 : اوامر الاعدادات\n• م 3 : اوامر القفل - الفتح\n• م 4 : اوامر التسليه\n• م 5 : اوامر Dev\n• م 6 : الاوامر الخدميه\n────────────────────',
      { reply_to_message_id: ctx.message.message_id, ...commandsKeyboard }
    );
    return;
  }

  const sectionReply = getCommandsSectionText(text);
  if (sectionReply) {
    await ctx.reply(sectionReply, { reply_to_message_id: ctx.message.message_id, ...commandsKeyboard });
    return;
  }

  if (isGrp && text === 'رتبتي') {
    await ctx.reply(`رتبتك: ${rankAr(await getRank(ctx, from.id))}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && ['رفع مدير', 'تنزيل مدير', 'رفع مميز', 'تنزيل مميز', 'رفع مشرف', 'تنزيل مشرف', 'رفع مالك', 'تنزيل مالك'].includes(text)) {
    const aRank = await getRank(ctx, from.id);
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) {
      await ctx.reply(`يرجى الرد على رسالة العضو ثم كتابة: ${text}`, { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const tUser = rep.from;
    const tRank = await getRank(ctx, tUser.id);
    if (tRank === 'مطور') {
      await ctx.reply('لا يمكن تغيير رتبة مطور البوت.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (['رفع مدير', 'تنزيل مدير', 'رفع مميز', 'تنزيل مميز'].includes(text)) {
      if (POWER[aRank] < POWER.مشرف) {
        await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id });
        return;
      }
      if (tRank === 'مالك' || tRank === 'مشرف') {
        await ctx.reply('لا يمكن تغيير رتبة المالك أو المشرف.', { reply_to_message_id: ctx.message.message_id });
        return;
      }
      if (text === 'رفع مدير') { setRank(ctx, tUser.id, 'مدير'); await ctx.reply(`تم رفع (${dispName(tUser)}) إلى رتبة: المدير.`, { reply_to_message_id: ctx.message.message_id }); }
      else if (text === 'تنزيل مدير') { setRank(ctx, tUser.id, 'عضو'); await ctx.reply(`تم تنزيل (${dispName(tUser)}) من رتبة المدير إلى: العضو.`, { reply_to_message_id: ctx.message.message_id }); }
      else if (text === 'رفع مميز') { if (getRankMap(chat.id).get(tUser.id) !== 'مدير') setRank(ctx, tUser.id, 'مميز'); await ctx.reply(`تم رفع (${dispName(tUser)}) إلى رتبة: العضو المميز.`, { reply_to_message_id: ctx.message.message_id }); }
      else if (text === 'تنزيل مميز') { if (getRankMap(chat.id).get(tUser.id) === 'مميز') setRank(ctx, tUser.id, 'عضو'); await ctx.reply(`تم تنزيل (${dispName(tUser)}) من رتبة العضو المميز إلى: العضو.`, { reply_to_message_id: ctx.message.message_id }); }
      return;
    }
    if (POWER[aRank] < POWER.مالك) {
      await ctx.reply('هذا الأمر متاح للمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (text === 'رفع مشرف') { setRank(ctx, tUser.id, 'مشرف'); await ctx.reply(`تم رفع (${dispName(tUser)}) إلى رتبة: المشرف.`, { reply_to_message_id: ctx.message.message_id }); }
    else if (text === 'تنزيل مشرف') { setRank(ctx, tUser.id, 'عضو'); await ctx.reply(`تم تنزيل (${dispName(tUser)}) من رتبة المشرف إلى: العضو.`, { reply_to_message_id: ctx.message.message_id }); }
    else if (text === 'رفع مالك') { setRank(ctx, tUser.id, 'مالك'); await ctx.reply(`تم رفع (${dispName(tUser)}) إلى رتبة: المالك.`, { reply_to_message_id: ctx.message.message_id }); }
    else if (text === 'تنزيل مالك') { setRank(ctx, tUser.id, 'عضو'); await ctx.reply(`تم تنزيل (${dispName(tUser)}) من رتبة المالك إلى: العضو.`, { reply_to_message_id: ctx.message.message_id }); }
    return;
  }

  if (awaitingName.has(from.id) && isDev(from.id) && text) {
    if (text === 'إلغاء' || text === 'الغاء') {
      awaitingName.delete(from.id);
      await ctx.reply('تم إلغاء تغيير اسم البوت.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    botCallName = text;
    replyIdx = 0;
    awaitingName.delete(from.id);
    await ctx.reply(`تم تغيير اسم نداء البوت إلى: ${botCallName}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (text === 'تغيير اسم البوت') {
    if (!isDev(from.id)) {
      await ctx.reply('هذا الأمر متاح لمطور البوت فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    awaitingName.add(from.id);
    await ctx.reply(`الاسم الحالي: ${botCallName}\nأرسل الاسم الجديد أو "إلغاء".`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'تفعيل') {
    let ok = false;
    try {
      const me = await ctx.telegram.getMe();
      const m = await ctx.telegram.getChatMember(chat.id, me.id);
      ok = m.status === 'administrator' || m.status === 'creator';
    } catch {}
    if (!ok) {
      await ctx.reply('لم يتم تفعيل المجموعة الرجاء رفع البوت الى المشرف وكتابه تفعيل', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    let cnt = 0;
    try { const a = await ctx.telegram.getChatAdministrators(chat.id); cnt = a.length; } catch {}
    await ctx.reply(`• المجموعه تم تفعيلها\n• بواسطة ↤︎ ${dispName(from)}\n• عدد الادمنيه ↤︎ ${cnt}\n-\n(${chat.title || 'المجموعة'})`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (text === 'ايدي') { await sendCard(ctx, from); return; }
  if (text === 'معلوماته') {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) {
      await ctx.reply('يرجى الرد على رسالة الشخص ثم كتابة: معلوماته', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    await sendCard(ctx, rep.from);
    return;
  }

  if (isGrp && text === 'طرد') {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('يرجى الرد على رسالة العضو المطلوب طرده ثم كتابة: طرد', { reply_to_message_id: ctx.message.message_id }); return; }
    if (!(await canAct(ctx, from.id, rep.from.id, 'طرد'))) return;
    try {
      await kickUser(ctx, chat.id, rep.from.id);
      await ctx.reply(`تم طرد (${dispName(rep.from)}) من المجموعة.`, { reply_to_message_id: ctx.message.message_id });
    } catch (e) {
      await ctx.reply(`تعذر الطرد: ${e && e.description ? e.description : 'تحقق من صلاحية الحظر'}`, { reply_to_message_id: ctx.message.message_id });
    }
    return;
  }

  if (isGrp && (text === 'إنذار' || text === 'انذار')) {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: إنذار', { reply_to_message_id: ctx.message.message_id }); return; }
    if (!(await canAct(ctx, from.id, rep.from.id, 'إنذار'))) return;
    await addStrike(ctx, chat.id, rep.from, 'مباشر');
    return;
  }

  if (isGrp && (text === 'مسح الإنذارات' || text === 'مسح الانذارات')) {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) {
      await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: مسح الإنذارات', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (!(await canAct(ctx, from.id, rep.from.id, 'مسح الإنذارات'))) return;
    strikeCounts.set(`${chat.id}:${rep.from.id}`, 0);
    await ctx.reply(`تم مسح إنذارات (${dispName(rep.from)}) بنجاح.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'تحذير') {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: تحذير', { reply_to_message_id: ctx.message.message_id }); return; }
    if (!(await canAct(ctx, from.id, rep.from.id, 'تحذير'))) return;
    const key = `${chat.id}:${rep.from.id}`;
    const next = (warnCounts.get(key) || 0) + 1;
    if (next >= 3) {
      warnCounts.set(key, 0);
      await ctx.reply(`أكمل (${dispName(rep.from)}) 3 تحذيرات وتم تحويلها إلى إنذار واحد.`, { reply_to_message_id: ctx.message.message_id });
      await addStrike(ctx, chat.id, rep.from, 'ناتج عن 3 تحذيرات');
      return;
    }
    warnCounts.set(key, next);
    await ctx.reply(`تم إعطاء (${dispName(rep.from)}) تحذيراً (${next}/3).`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'مسح التحذيرات') {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) {
      await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: مسح التحذيرات', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (!(await canAct(ctx, from.id, rep.from.id, 'مسح التحذيرات'))) return;
    warnCounts.set(`${chat.id}:${rep.from.id}`, 0);
    await ctx.reply(`تم مسح تحذيرات (${dispName(rep.from)}) بنجاح.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'كتم') {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('يرجى الرد على رسالة العضو المطلوب كتمه ثم كتابة: كتم', { reply_to_message_id: ctx.message.message_id }); return; }
    if (!(await canAct(ctx, from.id, rep.from.id, 'كتم'))) return;
    const tRole = rankAr(await getRank(ctx, rep.from.id));
    getMuteSet(chat.id).add(rep.from.id);
    const until = Math.floor(Date.now() / 1000) + 366 * 24 * 60 * 60;
    try {
      await ctx.telegram.restrictChatMember(chat.id, rep.from.id, {
        until_date: until,
        permissions: { can_send_messages: false, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false, can_add_web_page_previews: false },
      });
    } catch {}
    await ctx.reply(`تم كتم ${tRole} وحسابه: ${rep.from.first_name || 'المستخدم'}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && (text === 'إلغاء الكتم' || text === 'الغاء الكتم')) {
    if (POWER[await getRank(ctx, from.id)] < POWER.مدير) {
      await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: إلغاء الكتم', { reply_to_message_id: ctx.message.message_id }); return; }
    getMuteSet(chat.id).delete(rep.from.id);
    try {
      await ctx.telegram.restrictChatMember(chat.id, rep.from.id, {
        permissions: { can_send_messages: true, can_send_audios: true, can_send_documents: true, can_send_photos: true, can_send_videos: true, can_send_video_notes: true, can_send_voice_notes: true, can_send_polls: true, can_send_other_messages: true, can_add_web_page_previews: true },
      });
    } catch {}
    await ctx.reply(`تم إلغاء الكتم عن ${rep.from.first_name || 'المستخدم'}.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  const ents = [...(ctx.message.entities || []), ...(ctx.message.caption_entities || [])];
  const hasUrl = ents.some((e) => e.type === 'url' || e.type === 'text_link') || /(https?:\/\/|t\.me\/|www\.)\S+/i.test(text || ctx.message.caption || '');
  if (isGrp && hasUrl && POWER[await getRank(ctx, from.id)] < POWER.مدير) {
    try { await ctx.deleteMessage(ctx.message.message_id); } catch {}
    await ctx.reply(`عذراً ${from.first_name || 'عزيزي'}، يُمنع إرسال الروابط في المجموعة.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (text && botCallName && text === botCallName) {
    await ctx.reply(nameReplies[replyIdx++ % nameReplies.length], { reply_to_message_id: ctx.message.message_id });
    return;
  }

  return next();
});

bot.launch({ allowedUpdates: ['message', 'my_chat_member'] }).then(() => console.log('Red Rose bot is running...'));
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
  
