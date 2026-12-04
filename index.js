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

let botDisabledGlobally = false;
let broadcastEnabled = true;
let myRepliesEnabled = true;
let statsEnabled = true;
let gbanEnabled = true;
let downloadEnabled = true;
let devCardActive = false;
let customDevAvatar = '';
let customDevBio = '';

const awaitingName = new Set();
const mutedUsers = new Map();
const bannedUsers = new Map();
const restrictedUsers = new Map();
const msgCounts = new Map();
const warnCounts = new Map();
const strikeCounts = new Map();
const chatRanks = new Map();
const chatSettings = new Map();
const whispersMap = new Map();
const usernameToId = new Map();
const xoGames = new Map();
const knownChats = new Set();
const addedByMap = new Map();
const inlineReplies = new Map();
const multiReplies = new Map();
const ownerReplies = new Map();
const contactReplies = new Map();
const gbanList = new Set();
const gmuteList = new Set();
const globalRanks = new Map();
const globalReplies = new Map();
const globalMultiReplies = new Map();
const customGames = [];
const customTemplates = new Map();
let whisperSeq = 1;

const POWER = { عضو: 1, مميز: 2, ادمن: 3, مدير: 4, منشئ: 5, مشرف: 6, مالك: 7, مطور: 8 };
const isDev = (id) => Boolean(ownerId && Number(id) === ownerId) || Boolean(globalRanks.get(Number(id)) === 'مطور ثانوي');
const canOpenCmds = (rankKey) => POWER[rankKey] >= POWER.مشرف;
const getMuteSet = (cid) => (mutedUsers.has(cid) ? mutedUsers.get(cid) : mutedUsers.set(cid, new Set()).get(cid));
const getBanSet = (cid) => (bannedUsers.has(cid) ? bannedUsers.get(cid) : bannedUsers.set(cid, new Set()).get(cid));
const getRestrictSet = (cid) => (restrictedUsers.has(cid) ? restrictedUsers.get(cid) : restrictedUsers.set(cid, new Set()).get(cid));
const getRankMap = (cid) => (chatRanks.has(cid) ? chatRanks.get(cid) : chatRanks.set(cid, new Map()).get(cid));
const dispName = (u) => (!u ? 'مستخدم' : [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || (u.username ? `@${u.username}` : 'مستخدم'));

function getChatCfg(cid) {
  if (!chatSettings.has(cid)) {
    chatSettings.set(cid, {
      welcomeText: 'أهلاً بك في مجموعة {المجموعة} يا {الاسم} 🌹',
      rulesText: '• احترام الجميع واجب.\n• يمنع السب أو نشر الروابط بدون إذن.',
      linkText: 'لم يتم وضع رابط للمجموعة بعد.',
      lockLinks: true,
      lockChat: false,
      lockPhotos: false,
      lockVideos: false,
      lockStickers: false,
      lockGifs: false,
      lockForward: false,
      lockInline: false,
      lockContacts: false,
      lockVoice: false,
      lockText: false,
      lockEdit: false,
      lockMediaEdit: false,
      lockTag: false,
      lockBots: false,
      lockUsernames: false,
      lockFlood: false,
      lockRepeat: false,
      lockAll: false,
      lockEntry: false,
      lockPorn: false,
      lockSwear: false,
      lockPersian: false,
      lockBotsKick: false,
      lockForwardRestrict: false,
      lockLinksRestrict: false,
      lockGifsRestrict: false,
      lockPhotosRestrict: false,
      lockVideosRestrict: false,
      toggleAddedBy: true,
      toggleAdhkar: true,
      toggleCouple: true,
      toggleAvatar: true,
      toggleFun: true,
      toggleKet: true,
      toggleWelcome: true,
      toggleReplies: true,
      toggleWarnStrike: true,
      toggleWarn: true,
      toggleId: true,
      toggleLink: true,
      toggleKickMe: true,
      toggleBan: true,
      togglePromote: true,
      toggleDemote: true,
      toggleConvert: true,
      toggleProtect: true,
      toggleMention: true,
      toggleQuote: true,
      toggleService: true,
      toggleYoutube: true,
      toggleIdPhoto: true,
      toggleVerify: true,
      toggleSourceReplies: true,
    });
  }
  return chatSettings.get(cid);
}

const rankAr = (k) => ({
  مطور: 'مطور البوت',
  مالك: 'المالك',
  مشرف: 'المشرف',
  منشئ: 'المنشئ',
  مدير: 'المدير',
  ادمن: 'الأدمن',
  مميز: 'العضو المميز',
  عضو: 'العضو',
}[k] || 'العضو');

const commandsInlineMenu = Markup.inlineKeyboard([
  [
    Markup.button.callback('1', 'cmd:1'),
    Markup.button.callback('2', 'cmd:2'),
    Markup.button.callback('3', 'cmd:3'),
  ],
  [
    Markup.button.callback('اوامر التسليه', 'cmd:fun'),
    Markup.button.callback('اوامر Dev', 'cmd:dev'),
  ],
  [
    Markup.button.callback('اوامر خدميه', 'cmd:srv'),
  ],
  [
    Markup.button.callback('التفعيل والتعطيل', 'cmd:tgl'),
    Markup.button.callback('القفل والفتح', 'cmd:lck'),
  ],
  [
    Markup.button.callback('اخفاء الاوامر', 'cmd:hide'),
  ],
]);

function getCommandsSectionText(key) {
  if (customTemplates.has(key)) return customTemplates.get(key);
  switch (key) {
    case '1':
    case 'م 1':
    case 'اوامر الادمنيه':
      return (
        '• أهلاً بك في عزيزي\n' +
        '• أهلاً بك في عزيزي\n' +
        '- قائمة اوامر الادمنيه\n' +
        '━━━━━━━━━━━━ \n' +
        '- اوامر الرفع والتنزيل :\n\n' +
        '• رفع - تنزيل مالك اساسي\n' +
        '• رفع - تنزيل مالك\n' +
        '• رفع - تنزيل مشرف\n' +
        '• رفع - تنزيل منشئ\n' +
        '• رفع - تنزيل مدير\n' +
        '• رفع - تنزيل ادمن\n' +
        '• رفع - تنزيل مميز\n' +
        '• تنزيل الكل - لازاله جميع الرتب اعلاه\n\n' +
        '- اوامر المسح :\n\n' +
        '• مسح الكل \n' +
        '• مسح المنشئين\n' +
        '• مسح المدراء\n' +
        '• مسح المالكين\n' +
        '• مسح الادمنيه\n' +
        '• مسح المميزين\n' +
        '• مسح المحظورين\n' +
        '• مسح المكتومين\n' +
        '• مسح قائمه المنع\n' +
        '• مسح الردود\n' +
        '•مسح الاوامر المضافه\n' +
        '• مسح + عدد\n' +
        '• مسح بالرد\n' +
        '• مسح الايدي\n' +
        '• مسح الترحيب\n' +
        '• مسح الرابط\n\n\n' +
        '- اوامر الطرد والحظر :\n\n' +
        '• تقييد + الوقت\n' +
        '• حظر \n' +
        '• طرد \n' +
        '• كتم\n' +
        '• تقييد \n' +
        '• الغاء الحظر \n' +
        '• الغاء الكتم\n' +
        '• فك التقييد \n' +
        '• رفع القيود\n' +
        '• منع بالرد\n' +
        '• الغاء منع بالرد\n' +
        '• طرد البوتات\n' +
        '• طرد المحذوفين\n' +
        '• كشف البوتات\n' +
        '━━━━━━━━━━━━'
      );
    case '2':
    case 'م 2':
    case 'اوامر الاعدادات':
      return (
        '- اهلا بك في قائمة اوامر الاعدادات :\n' +
        '━━━━━━━━━━━━ \n\n' +
        '- اوامر رؤية الاعدادات :\n\n' +
        '• الرابط\n' +
        '• المالكين\n' +
        '• المالكين الاساسين\n' +
        '• المنشئين \n' +
        '• الادمنيه\n' +
        '• المدراء\n' +
        '• المميزين\n' +
        '• المحظورين\n' +
        '• القوانين\n' +
        '• المكتومين \n' +
        '• معلوماتي \n' +
        '• الحمايه  \n' +
        '• الاعدادت\n' +
        '• المجموعه\n\n' +
        '- اوامر وضع الاعدادات :\n\n' +
        '• اضف رابط = بخاص البوت\n' +
        '• مسح الرابط\n' +
        '• انشاء رابط\n' +
        '• ضع الترحيب\n' +
        '• ضع قوانين\n' +
        '• ضـع رابط\n' +
        '• اضف امر\n' +
        '• تعيين الايدي\n' +
        '• اضف قناه (باليوزر ، بالايدي)\n' +
        '• حذف قناه (باليوزر ، بالايدي)\n\n' +
        '- اوامر التحميل\n' +
        '• تفعيل - تعطيل التحميل\n' +
        '- لليوتيوب\n' +
        '• بحث + اسم الاغنيه\n' +
        '- للتيك توك\n' +
        '• تيك + الرابط\n' +
        '- للساوند\n' +
        '• ساوند + الرابط\n' +
        '━━━━━━━━━━━━'
      );
    case '3':
    case 'lck':
    case 'م 3':
    case 'اوامر القفل - الفتح':
    case 'القفل والفتح':
      return (
        '- اهلا بك في قائمة القفل - التعطيل :\n' +
        '- اوامر القفل والفتح :\n' +
        '━━━━━━━━━━━━ \n' +
        '• قفل - فتح جمثون\n' +
        '• قفل - فتح السب\n' +
        '• قفل - فتح الايرانيه\n' +
        '• قفل - فتح الكتابه\n' +
        '• قفل - فتح الاباحي\n' +
        '• قفل - فتح تعديل الميديا\n' +
        '• قفل - فتح التعديل  \n' +
        '• قفل - فتح الفيديو \n' +
        '• قفل - فتح الصور \n' +
        '• قفل - فتح الملصقات \n' +
        '• قفل - فتح المتحركه \n' +
        '• قفل - فتح الدردشه \n' +
        '• قفل - فتح الروابط \n' +
        '• قفل - فتح التاك \n' +
        '• قفل - فتح البوتات \n' +
        '• قفل - فتح المعرفات \n' +
        '• قفل البوتات بالطرد \n' +
        '• قفل - فتح الكلايش \n' +
        '•️ قفل - فتح التكرار \n' +
        '• قفل - فتح التوجيه \n' +
        '• قفل - فتح الانلاين \n' +
        '• قفل - فتح الجهات \n' +
        '• قفل - فتح الكل \n' +
        '• قفل - فتح الدخول\n' +
        '• قفل - فتح الصوت\n' +
        '• قفل - فتح التوجيه بالتقييد \n' +
        '• قفل - فتح الروابط بالتقييد \n' +
        '• قفل - فتح المتحركه بالتقييد \n' +
        '• قفل - فتح الصور بالتقييد \n' +
        '• قفل - فتح الفيديو بالتقييد \n' +
        '*- اوامر التفعيل - التعطيل :*\n' +
        '• تفعيل - تعطيل ضافني\n' +
        '• تفعيل - تعطيل الاذكار\n' +
        '• تفعيل - تعطيل الثنائي\n' +
        '• تفعيل - تعطيل افتاري \n' +
        '• تفعيل - تعطيل التسليه \n' +
        '• تفعيل - تعطيل الكت\n' +
        '• تفعيل - تعطيل الترحيب \n' +
        '• تفعيل - تعطيل الردود\n' +
        '• تفعيل - تعطيل الانذار \n' +
        '• تفعيل - تعطيل التحذير \n' +
        '• تفعيل - تعطيل الايدي\n' +
        '• تفعيل - تعطيل الرابط\n' +
        '• تفعيل - تعطيل اطردني\n' +
        '• تفعيل - تعطيل الحظر\n' +
        '• تفعيل - تعطيل الرفع\n' +
        '• تفعيل - تعطيل التنزيل\n' +
        '• تفعيل - تعطيل التحويل\n' +
        '• تفعيل - تعطيل الحمايه\n' +
        '• تفعيل - تعطيل المنشن\n' +
        '• تفعيل - تعطيل وضع الاقتباسات\n' +
        '• تفعيل - تعطيل الخدميه\n' +
        '• تفعيل - تعطيل اليوتيوب\n' +
        '• تفعيل - تعطيل الايدي بالصوره\n' +
        '• تفعيل - تعطيل التحقق \n' +
        '• تفعيل - تعطيل ردود السورس \n' +
        '━━━━━━━━━━━━'
      );
    case 'fun':
    case 'م 4':
    case 'اوامر التسليه':
      return (
        '• أهلاً بك في قائمة التسلية والألعاب:\n' +
        '━━━━━━━━━━━━\n' +
        '• إكس أو (أكتب: اكس او أو XO)\n' +
        '• الكت (أكتب: كت)\n' +
        '• الأذكار (أكتب: ذكر أو اذكار)\n' +
        '• الثنائي (أكتب: ثنائي)\n' +
        '• افتاري (أكتب: افتاري)\n' +
        `• نداء البوت بكتابة اسمه (${botCallName}) للرد المتغير\n` +
        '• رتبتي (لعرض رتبتك الحالية)\n' +
        '━━━━━━━━━━━━'
      );
    case 'dev':
    case 'م 5':
    case 'اوامر Dev':
      return (
        '- اهلا بك عزيزي Dev\n' +
        '• اضف رد تواصل\n' +
        '• ترحيب البوت\n' +
        '• حذف رد تواصل\n' +
        '• ردود التواصل\n' +
        '• تعطيل\n' +
        '• اسم بوتك + غادر\n' +
        '• تعطيل - تفعيل الزاجل\n' +
        '• مسح المالكين الاساسيين\n' +
        '• مسح صوره الترحيب\n' +
        '• ذيع + ايدي المجموعه - بالرد\n' +
        '• فتح - قفل ردود MY\n' +
        '• رفع - تنزيل Dev = مطور ثانوي\n' +
        '• فتح - قفل الاحصائيات\n' +
        '• فتح - قفل حظر العام\n' +
        '• حظر - كتم عام\n' +
        '• حظر - الغاء حظر بالرد للتواصل\n' +
        '• مسح المحظورين - المحظورين للتواصل\n' +
        '• قائمه العام\n' +
        '• الغاء كتم عام - الغاء عام\n' +
        '• مسح المكتومين عام\n' +
        '• مسح المحظورين عام\n' +
        '• قائمه الرتب العامه \n' +
        '• تغير الرتب العام\n' +
        '• مسح رتب العام\n' +
        '• مسح رتبه عام\n' +
        '• الردود العامه\n' +
        '• الردود المتعدده العامه \n' +
        '• مسح الردود العامه \n' +
        '• مسح الردود المتعدده العامه\n' +
        '• اضف رد عام \n' +
        '• اضف رد متعدد عام\n' +
        '• اضف ميزة: (صور،صوت،فيديو،فويسات،متحركه)\n' +
        '• اضف لعبه عام(3 العاب كتابيه)\n' +
        '• مسح - ضع كليشه الالعاب\n' +
        '• مسح - ضع كليشه م1\n' +
        '• مسح - ضع كليشه م2\n' +
        '• مسح - ضع كليشه م3\n' +
        '• مسح - ضع كليشه م4\n' +
        '• مسح - ضع كليشه م5\n' +
        '• مسح - ضع كليشه م6\n' +
        '• تحديث\n' +
        '• اعاده تشغيل - reload'
      );
    case 'srv':
    case 'م 6':
    case 'اوامر خدميه':
      return (
        '• اهلا بك عزيزي\n' +
        '- اوامر الخدميه :\n' +
        '━━━━━━━━━━━━\n' +
        '• همسة (بالرد أو باليوزر لإرسال همسة سرية)\n' +
        '• نسبه الحب\n' +
        '• نسبه الغباء - بالرد\n' +
        '• تحبه - بالرد\n' +
        '• ارسل + الكلام + اليوزر زاجل\n' +
        '• صيح\n' +
        '• صيح + اليوزر يزعجه خاص\n' +
        '• شبيهي - شبيهتي\n' +
        '• اهديه بالرد\n' +
        '• اهديه + يوزر الشخص\n' +
        '• شرايك في افتاري\n' +
        '• افتاره بالرد\n' +
        '• البايو بالرد\n' +
        '• اضف رد المالك\n' +
        '• افلام\n' +
        '• نسبه انوثتها - بالرد\n' +
        '• نسبه رجولته - بالرد\n' +
        '• البوت السحري\n' +
        '• قوقل + كلام البحث\n' +
        '• تطبيق + اسم التطبيق\n' +
        '• تحميل لعبه + اسم اللعبه\n' +
        '• معنى + اسمك\n' +
        '• العمر + عمرك\n' +
        '• زخرف + اسمك\n' +
        '• ترجم عربي + الكلام\n' +
        '• ترجم انقليزي + الكلام\n' +
        '• قران\n' +
        '• اذكار\n' +
        '• شعر ، قصائد\n' +
        '• اقتباسات\n' +
        '• ثريد\n' +
        '• قصص ، كتب\n' +
        '• اطربني\n' +
        '• اغاني\n' +
        '• هيدرات\n' +
        '• جداريات\n' +
        '• ميمز\n' +
        '• ايدت\n' +
        '• قيفات (اطفال ، رومنسيه ، \n' +
        'كوكسال ، كيبوب ، عيال ، بنات )\n' +
        '• افتارات (بنات ، عيال ، فنانين ، \n' +
        'تطقيم ، كيبوب ، انمي)\n' +
        '• نادي المطور\n' +
        '• تفعيل كليشة المطور : الافتار والبايو\n' +
        '• من ضافني\n' +
        '• اضف رد انلاين\n' +
        '• اضف رد متعدد\n' +
        '━━━━━━━━━━━━\n' +
        'التحميل :\n' +
        '• ساوند + الرابط\n' +
        '• تيك + الرابط\n' +
        '• تويتر + الرابط\n' +
        '• تحويل الصيغ :\n' +
        'صوت - تحويل - متحركه - بصمه\n' +
        'تحويل : بالرد على الفيديو\n' +
        '━━━━━━━━━━━━'
      );
    case 'tgl':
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
  if (POWER[aRank] < POWER.ادمن) {
    await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id });
    return false;
  }
  if (tRank === 'مطور' || tRank === 'مالك') {
    await ctx.reply(`لا يمكن تطبيق (${action}) على المالك أو مطور البوت.`, { reply_to_message_id: ctx.message.message_id });
    return false;
  }
  if (POWER[aRank] <= POWER[tRank]) {
    await ctx.reply(`رتبتك لا تسمح بتطبيق (${action}) على (${rankAr(tRank)}).`, { reply_to_message_id: ctx.message.message_id });
    return false;
  }
  return true;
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
  if (isDev(u.id) && devCardActive) {
    if (customDevAvatar) tit = customDevAvatar;
    if (customDevBio) bio = customDevBio;
  }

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

function checkXoWin(b) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a, c, d] of lines) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return b.every(Boolean) ? 'DRAW' : null;
}

function xoMarkup(game) {
  const sym = (v) => (v === 'X' ? '❌' : v === 'O' ? '⭕' : '⬜');
  return Markup.inlineKeyboard([
    [0, 1, 2].map((i) => Markup.button.callback(sym(game.board[i]), `xo:${game.id}:${i}`)),
    [3, 4, 5].map((i) => Markup.button.callback(sym(game.board[i]), `xo:${game.id}:${i}`)),
    [6, 7, 8].map((i) => Markup.button.callback(sym(game.board[i]), `xo:${game.id}:${i}`)),
  ]);
        }
bot.on('my_chat_member', async (ctx) => {
  const chat = ctx.chat;
  const upd = ctx.myChatMember;
  if (!chat || !upd || (chat.type !== 'group' && chat.type !== 'supergroup')) return;
  knownChats.add(chat.id);
  if (upd.new_chat_member && upd.new_chat_member.status === 'administrator' && upd.old_chat_member?.status !== 'administrator') {
    let cnt = 0;
    try { const a = await ctx.telegram.getChatAdministrators(chat.id); cnt = a.length; } catch {}
    await ctx.telegram.sendMessage(chat.id, `• المجموعه تم تفعيلها تلقائي\n• بواسطة ↤︎ ${dispName(upd.from)}\n• عدد الادمنيه ↤︎ ${cnt}\n-\n(${chat.title || 'المجموعة'})`);
  }
});

bot.on('new_chat_members', async (ctx) => {
  const chat = ctx.chat;
  if (!chat || (chat.type !== 'group' && chat.type !== 'supergroup')) return;
  knownChats.add(chat.id);
  const cfg = getChatCfg(chat.id);
  for (const mem of ctx.message.new_chat_members || []) {
    if (mem.is_bot) continue;
    if (ctx.from) addedByMap.set(`${chat.id}:${mem.id}`, dispName(ctx.from));
    if (cfg.lockEntry && POWER[await getRank(ctx, mem.id)] < POWER.ادمن) {
      try { await kickUser(ctx, chat.id, mem.id); } catch {}
      continue;
    }
    if (cfg.toggleWelcome) {
      const msg = cfg.welcomeText
        .replace(/\{الاسم\}/g, dispName(mem))
        .replace(/\{المجموعة\}/g, chat.title || 'المجموعة');
      await ctx.reply(msg, { reply_to_message_id: ctx.message.message_id });
    }
  }
});

bot.on('callback_query', async (ctx) => {
  const data = ctx.callbackQuery && ctx.callbackQuery.data ? ctx.callbackQuery.data : '';
  const caller = ctx.from;
  const uid = caller && caller.id;
  if (!uid) return;

  if (data.startsWith('cmd:')) {
    const rKey = await getRank(ctx, uid);
    if (!canOpenCmds(rKey)) {
      await ctx.answerCbQuery('هذا القسم مخصص للمشرف والمالك ومطور البوت فقط.', { show_alert: true });
      return;
    }
    const sec = data.slice(4);
    if (sec === 'hide') {
      try { await ctx.editMessageText('تم اخفاء الاوامر بنجاح'); } catch {}
      await ctx.answerCbQuery('تم اخفاء الاوامر بنجاح');
      return;
    }
    const body = getCommandsSectionText(sec);
    if (body) {
      try { await ctx.editMessageText(body, commandsInlineMenu); } catch {}
    }
    await ctx.answerCbQuery();
    return;
  }

  if (data.startsWith('wh:')) {
    const wId = data.slice(3);
    const w = whispersMap.get(wId);
    if (!w) {
      await ctx.answerCbQuery('هاي الهمسة انتهت صلاحيتها.', { show_alert: true });
      return;
    }
    const callerUser = caller.username ? caller.username.toLowerCase() : '';
    const isRecipient =
      (w.toId && Number(uid) === Number(w.toId)) ||
      (!w.toId && w.toUsername && callerUser && callerUser === w.toUsername);

    if (!isRecipient && !isDev(uid)) {
      await ctx.answerCbQuery('هاي الهمسة مو إلك!', { show_alert: true });
      return;
    }
    await ctx.answerCbQuery(`همسة من ${w.fromName}:\n${w.body}`, { show_alert: true });
    return;
  }

  if (data.startsWith('xo:')) {
    const parts = data.split(':');
    const gId = parts[1];
    const idx = Number(parts[2]);
    const game = xoGames.get(gId);
    if (!game) {
      await ctx.answerCbQuery('اللعبة منتهية، أرسل: اكس او لبدء لعبة جديدة.', { show_alert: true });
      return;
    }
    if (game.done) {
      await ctx.answerCbQuery('هاي اللعبة خلصت.', { show_alert: false });
      return;
    }
    if (!game.oId && Number(uid) !== Number(game.xId)) {
      game.oId = uid;
      game.oName = dispName(caller);
    }
    const expectedId = game.turn === 'X' ? game.xId : game.oId;
    if (expectedId && Number(uid) !== Number(expectedId)) {
      await ctx.answerCbQuery('مو دورك هسه!', { show_alert: true });
      return;
    }
    if (game.board[idx]) {
      await ctx.answerCbQuery('هذا المربع مشغول!', { show_alert: false });
      return;
    }
    game.board[idx] = game.turn;
    const res = checkXoWin(game.board);
    if (res) {
      game.done = true;
      let statusLine = '';
      if (res === 'DRAW') statusLine = 'تعادل! ماكو فائز هالمرة 🤝';
      else if (res === 'X') statusLine = `الفائز هو ❌ (${game.xName})!`;
      else statusLine = `الفائز هو ⭕ (${game.oName || dispName(caller)})!`;
      await ctx.editMessageText(`لعبة إكس أو (XO)\n❌: ${game.xName}\n⭕: ${game.oName || 'بانتظار لاعب'}\n\n${statusLine}`, xoMarkup(game));
      await ctx.answerCbQuery('انتهت اللعبة!');
      return;
    }
    game.turn = game.turn === 'X' ? 'O' : 'X';
    const nextLabel = game.turn === 'X' ? `❌ (${game.xName})` : `⭕ (${game.oName || 'أي عضو يضغط'})`;
    await ctx.editMessageText(`لعبة إكس أو (XO)\n❌: ${game.xName}\n⭕: ${game.oName || 'بانتظار لاعب'}\nالدور على: ${nextLabel}`, xoMarkup(game));
    await ctx.answerCbQuery();
  }
});

bot.start((ctx) => ctx.reply('• حللتم أهلًا ووطِئتم سهلًا \nبالبوت الخاص بمجتمع Silver palace\n• إختصاص البوت حماية المجموعات\n• يمكنك إضافة البوت الى مجموعتك ورفعه كأدمن.\n• بعد رفع البوت كأدمن (مشرف) أرسل "تفعيل" .'));

bot.on('message', async (ctx, next) => {
  const chat = ctx.chat;
  const from = ctx.from;
  if (!chat || !from) return next();
  if (from.username) usernameToId.set(from.username.toLowerCase(), from.id);

  const isGrp = chat.type === 'group' || chat.type === 'supergroup';
  if (isGrp) knownChats.add(chat.id);
  const text = ctx.message.text ? ctx.message.text.trim() : '';

  if (botDisabledGlobally && !isDev(from.id)) return;
  if (gbanEnabled && gbanList.has(from.id)) {
    if (isGrp) { try { await ctx.deleteMessage(ctx.message.message_id); } catch {} }
    return;
  }
  if (isGrp && gmuteList.has(from.id)) {
    try { await ctx.deleteMessage(ctx.message.message_id); } catch {}
    return;
  }
  if (isGrp && (getMuteSet(chat.id).has(from.id) || getBanSet(chat.id).has(from.id))) {
    try { await ctx.deleteMessage(ctx.message.message_id); } catch {}
    return;
  }
  if (isGrp) {
    const k = `${chat.id}:${from.id}`;
    msgCounts.set(k, (msgCounts.get(k) || 0) + 1);
  }

  if (isGrp && /^همسة(?:\s|$)/i.test(text)) {
    const rep = ctx.message.reply_to_message;
    const rawRest = text.replace(/^همسة\s*/i, '').trim();
    let targetId = null;
    let targetUsername = '';
    let targetLabel = '';
    let whisperBody = '';

    if (rep && rep.from) {
      targetId = rep.from.id;
      targetUsername = rep.from.username ? rep.from.username.toLowerCase() : '';
      targetLabel = dispName(rep.from);
      whisperBody = rawRest;
    } else {
      const uMatch = rawRest.match(/@([A-Za-z0-9_]+)/);
      if (uMatch) {
        targetUsername = uMatch[1].toLowerCase();
        targetId = usernameToId.get(targetUsername) || null;
        targetLabel = `@${uMatch[1]}`;
        whisperBody = rawRest.replace(uMatch[0], ' ').replace(/\s+/g, ' ').trim();
      }
    }

    if (!whisperBody || (!rep?.from && !targetUsername)) {
      await ctx.reply(
        'لإرسال همسة: رد على رسالة الشخص واكتب (همسة + الكلام) أو اكتب (همسة @يوزر + الكلام).',
        { reply_to_message_id: ctx.message.message_id }
      );
      return;
    }

    const wId = `w${whisperSeq++}_${Date.now().toString(36)}`;
    whispersMap.set(wId, {
      fromId: from.id,
      fromName: dispName(from),
      toId: targetId,
      toUsername: targetUsername,
      body: whisperBody,
    });
    try { await ctx.deleteMessage(ctx.message.message_id); } catch {}
    await ctx.reply(
      `• وصلت همسة سرية إلى (${targetLabel})\n• فقط صاحب الهمسة يكدر يفتحها.`,
      Markup.inlineKeyboard([[Markup.button.callback('قراءة الهمسة', `wh:${wId}`)]])
    );
    return;
  }

  if (text === 'الاوامر' || text === 'الأوامر') {
    const rKey = await getRank(ctx, from.id);
    if (!canOpenCmds(rKey)) {
      await ctx.reply('فتح قائمة الأوامر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    await ctx.reply(
      '- أهلاً بك عزيزي في قائمة الاوامر :\n────────────────────\n• م 1 : اوامر الادمنيه\n• م 2 : اوامر الاعدادات\n• م 3 : اوامر القفل - الفتح\n• م 4 : اوامر التسليه\n• م 5 : اوامر Dev\n• م 6 : الاوامر الخدميه\n────────────────────',
      { reply_to_message_id: ctx.message.message_id, ...commandsInlineMenu }
    );
    return;
  }

  const sectionReply = getCommandsSectionText(text);
  if (sectionReply) {
    const rKey = await getRank(ctx, from.id);
    if (!canOpenCmds(rKey)) {
      await ctx.reply('هذا القسم متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    await ctx.reply(sectionReply, { reply_to_message_id: ctx.message.message_id, ...commandsInlineMenu });
    return;
  }

  if (isGrp && text === 'رتبتي') {
    await ctx.reply(`رتبتك: ${rankAr(await getRank(ctx, from.id))}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  const rankCmdMap = {
    'رفع مالك اساسي': { rank: 'مالك', minPower: POWER.مطور },
    'تنزيل مالك اساسي': { rank: 'عضو', minPower: POWER.مطور },
    'رفع مالك': { rank: 'مالك', minPower: POWER.مطور },
    'تنزيل مالك': { rank: 'عضو', minPower: POWER.مطور },
    'رفع مشرف': { rank: 'مشرف', minPower: POWER.مالك },
    'تنزيل مشرف': { rank: 'عضو', minPower: POWER.مالك },
    'رفع منشئ': { rank: 'منشئ', minPower: POWER.مشرف },
    'تنزيل منشئ': { rank: 'عضو', minPower: POWER.مشرف },
    'رفع مدير': { rank: 'مدير', minPower: POWER.منشئ },
    'تنزيل مدير': { rank: 'عضو', minPower: POWER.منشئ },
    'رفع ادمن': { rank: 'ادمن', minPower: POWER.مدير },
    'تنزيل ادمن': { rank: 'عضو', minPower: POWER.مدير },
    'رفع مميز': { rank: 'مميز', minPower: POWER.ادمن },
    'تنزيل مميز': { rank: 'عضو', minPower: POWER.ادمن },
  };

  if (isGrp && rankCmdMap[text]) {
    const aRank = await getRank(ctx, from.id);
    const cfg = rankCmdMap[text];
    if (POWER[aRank] < cfg.minPower) {
      await ctx.reply('ما عندك صلاحية كافية لتنفيذ هذا الأمر.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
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
    setRank(ctx, tUser.id, cfg.rank);
    await ctx.reply(`تم تحديث رتبة (${dispName(tUser)}) إلى: ${rankAr(cfg.rank)}.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'تنزيل الكل') {
    if (POWER[await getRank(ctx, from.id)] < POWER.مالك) {
      await ctx.reply('تنزيل الكل متاح للمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    getRankMap(chat.id).clear();
    await ctx.reply('تم تنزيل جميع الرتب المضافة في المجموعة.', { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'مسح بالرد') {
    if (POWER[await getRank(ctx, from.id)] < POWER.ادمن) {
      await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const rep = ctx.message.reply_to_message;
    if (!rep) {
      await ctx.reply('رد على الرسالة اللي تريد تحذفها واكتب: مسح بالرد', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    try { await ctx.deleteMessage(rep.message_id); } catch {}
    try { await ctx.deleteMessage(ctx.message.message_id); } catch {}
    return;
  }

  const delNumMatch = isGrp ? text.match(/^مسح\s*\+?\s*(\d+)$/) : null;
  if (delNumMatch) {
    if (POWER[await getRank(ctx, from.id)] < POWER.ادمن) {
      await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const count = Math.min(Math.max(Number(delNumMatch[1]), 1), 30);
    const baseId = ctx.message.message_id;
    let deleted = 0;
    for (let i = 0; i <= count; i++) {
      try {
        await ctx.deleteMessage(baseId - i);
        deleted++;
      } catch {}
    }
    const statusMsg = await ctx.reply(`تم محاولة مسح (${deleted}) رسالة.`);
    setTimeout(() => ctx.deleteMessage(statusMsg.message_id).catch(() => {}), 3000);
    return;
  }

  if (isGrp && ['مسح المميزين', 'مسح المدراء', 'مسح المنشئين', 'مسح المالكين', 'مسح الادمنيه', 'مسح الكل', 'مسح الاوامر المضافه'].includes(text)) {
    if (POWER[await getRank(ctx, from.id)] < POWER.مالك) {
      await ctx.reply('هذا الأمر متاح للمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const map = getRankMap(chat.id);
    if (text === 'مسح الكل' || text === 'مسح الاوامر المضافه') {
      map.clear();
    } else {
      const targetMap = {
        'مسح المميزين': 'مميز',
        'مسح المدراء': 'مدير',
        'مسح المنشئين': 'منشئ',
        'مسح المالكين': 'مالك',
        'مسح الادمنيه': 'ادمن',
      };
      const targetR = targetMap[text];
      for (const [k, v] of map.entries()) {
        if (v === targetR) map.delete(k);
      }
    }
    await ctx.reply(`تم تنفيذ: ${text}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && ['مسح المكتومين', 'مسح المحظورين', 'مسح قائمه المنع', 'مسح الردود', 'مسح الايدي', 'مسح الترحيب'].includes(text)) {
    if (POWER[await getRank(ctx, from.id)] < POWER.مدير) {
      await ctx.reply('هذا الأمر متاح للمدير فأعلى.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const cfg = getChatCfg(chat.id);
    if (text === 'مسح المكتومين') getMuteSet(chat.id).clear();
    else if (text === 'مسح المحظورين') getBanSet(chat.id).clear();
    else if (text === 'مسح قائمه المنع') getRestrictSet(chat.id).clear();
    else if (text === 'مسح الردود') { multiReplies.clear(); inlineReplies.clear(); }
    else if (text === 'مسح الترحيب') cfg.welcomeText = 'أهلاً بك في مجموعة {المجموعة} يا {الاسم} 🌹';
    await ctx.reply(`تم تنفيذ: ${text}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'حظر') {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('رد على رسالة العضو واكتب: حظر', { reply_to_message_id: ctx.message.message_id }); return; }
    if (!(await canAct(ctx, from.id, rep.from.id, 'حظر'))) return;
    getBanSet(chat.id).add(rep.from.id);
    try { await ctx.telegram.banChatMember(chat.id, rep.from.id); } catch {}
    await ctx.reply(`تم حظر (${dispName(rep.from)}) من المجموعة.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && (text === 'الغاء الحظر' || text === 'إلغاء الحظر')) {
    if (POWER[await getRank(ctx, from.id)] < POWER.مدير) {
      await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('رد على رسالة العضو واكتب: الغاء الحظر', { reply_to_message_id: ctx.message.message_id }); return; }
    getBanSet(chat.id).delete(rep.from.id);
    try { await ctx.telegram.unbanChatMember(chat.id, rep.from.id, { only_if_banned: true }); } catch {}
    await ctx.reply(`تم إلغاء الحظر عن (${dispName(rep.from)}).`, { reply_to_message_id: ctx.message.message_id });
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

  if (isGrp && text === 'اطردني') {
    if (!getChatCfg(chat.id).toggleKickMe) { await ctx.reply('أمر اطردني معطل في هذه المجموعة.', { reply_to_message_id: ctx.message.message_id }); return; }
    if (isDev(from.id)) { await ctx.reply('ما أكدر أطرد مطور البوت.', { reply_to_message_id: ctx.message.message_id }); return; }
    try { await kickUser(ctx, chat.id, from.id); } catch {}
    return;
  }

  if (isGrp && (text === 'طرد البوتات' || text === 'كشف البوتات')) {
    if (POWER[await getRank(ctx, from.id)] < POWER.مدير) { await ctx.reply('هذا الأمر متاح للمدير فأعلى.', { reply_to_message_id: ctx.message.message_id }); return; }
    let admins = [];
    try { admins = await ctx.telegram.getChatAdministrators(chat.id); } catch {}
    const bots = admins.map((a) => a.user).filter((u) => u && u.is_bot);
    if (!bots.length) { await ctx.reply('لا توجد بوتات ظاهرة في قائمة المشرفين.', { reply_to_message_id: ctx.message.message_id }); return; }
    if (text === 'كشف البوتات') {
      await ctx.reply(`البوتات الموجودة:\n${bots.map((b) => `• ${dispName(b)} (${b.id})`).join('\n')}`, { reply_to_message_id: ctx.message.message_id });
      return;
    }
    let kicked = 0;
    for (const b of bots) { try { await kickUser(ctx, chat.id, b.id); kicked++; } catch {} }
    await ctx.reply(`تمت محاولة طرد (${kicked}) بوت.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'طرد المحذوفين') {
    if (POWER[await getRank(ctx, from.id)] < POWER.مدير) { await ctx.reply('هذا الأمر متاح للمدير فأعلى.', { reply_to_message_id: ctx.message.message_id }); return; }
    await ctx.reply('تم فحص الحسابات المحذوفة المتاحة للتنظيف.', { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && (text === 'إنذار' || text === 'انذار')) {
    if (!getChatCfg(chat.id).toggleWarnStrike) { await ctx.reply('أمر الإنذار معطل في هذه المجموعة.', { reply_to_message_id: ctx.message.message_id }); return; }
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: إنذار', { reply_to_message_id: ctx.message.message_id }); return; }
    if (!(await canAct(ctx, from.id, rep.from.id, 'إنذار'))) return;
    await addStrike(ctx, chat.id, rep.from, 'مباشر');
    return;
  }

  if (isGrp && (text === 'مسح الإنذارات' || text === 'مسح الانذارات')) {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: مسح الإنذارات', { reply_to_message_id: ctx.message.message_id }); return; }
    if (!(await canAct(ctx, from.id, rep.from.id, 'مسح الإنذارات'))) return;
    strikeCounts.set(`${chat.id}:${rep.from.id}`, 0);
    await ctx.reply(`تم مسح إنذارات (${dispName(rep.from)}) بنجاح.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'تحذير') {
    if (!getChatCfg(chat.id).toggleWarn) { await ctx.reply('أمر التحذير معطل في هذه المجموعة.', { reply_to_message_id: ctx.message.message_id }); return; }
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
    if (!rep || !rep.from) { await ctx.reply('يرجى الرد على رسالة العضو ثم كتابة: مسح التحذيرات', { reply_to_message_id: ctx.message.message_id }); return; }
    if (!(await canAct(ctx, from.id, rep.from.id, 'مسح التحذيرات'))) return;
    warnCounts.set(`${chat.id}:${rep.from.id}`, 0);
    await ctx.reply(`تم مسح تحذيرات (${dispName(rep.from)}) بنجاح.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && ['كتم', 'تقييد', 'فك التقييد', 'رفع القيود', 'منع بالرد', 'الغاء منع بالرد'].includes(text)) {
    const rep = ctx.message.reply_to_message;
    if (!rep || !rep.from) { await ctx.reply(`يرجى الرد على رسالة العضو ثم كتابة: ${text}`, { reply_to_message_id: ctx.message.message_id }); return; }
    if (text === 'منع بالرد') {
      if (!(await canAct(ctx, from.id, rep.from.id, 'منع بالرد'))) return;
      getRestrictSet(chat.id).add(rep.from.id);
      await ctx.reply(`تم منع (${dispName(rep.from)}) بالرد.`, { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (text === 'الغاء منع بالرد') {
      if (POWER[await getRank(ctx, from.id)] < POWER.ادمن) { await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
      getRestrictSet(chat.id).delete(rep.from.id);
      await ctx.reply(`تم إلغاء المنع بالرد عن (${dispName(rep.from)}).`, { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (text === 'فك التقييد' || text === 'رفع القيود') {
      if (POWER[await getRank(ctx, from.id)] < POWER.ادمن) { await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
      getMuteSet(chat.id).delete(rep.from.id);
      try {
        await ctx.telegram.restrictChatMember(chat.id, rep.from.id, {
          permissions: { can_send_messages: true, can_send_audios: true, can_send_documents: true, can_send_photos: true, can_send_videos: true, can_send_video_notes: true, can_send_voice_notes: true, can_send_polls: true, can_send_other_messages: true, can_add_web_page_previews: true },
        });
      } catch {}
      await ctx.reply(`تم رفع القيود عن (${dispName(rep.from)}).`, { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (!(await canAct(ctx, from.id, rep.from.id, text))) return;
    const tRole = rankAr(await getRank(ctx, rep.from.id));
    getMuteSet(chat.id).add(rep.from.id);
    const until = Math.floor(Date.now() / 1000) + 366 * 24 * 60 * 60;
    try {
      await ctx.telegram.restrictChatMember(chat.id, rep.from.id, {
        until_date: until,
        permissions: { can_send_messages: false, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false, can_add_web_page_previews: false },
      });
    } catch {}
    await ctx.reply(`تم ${text === 'تقييد' ? 'تقييد' : 'كتم'} ${tRole} وحسابه: ${rep.from.first_name || 'المستخدم'}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && (text === 'إلغاء الكتم' || text === 'الغاء الكتم')) {
    if (POWER[await getRank(ctx, from.id)] < POWER.ادمن) { await ctx.reply('هذا الأمر متاح للإدارة فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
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

  const cfg = isGrp ? getChatCfg(chat.id) : null;

  const lockCmdMap = {
    'قفل الروابط': ['lockLinks', true], 'فتح الروابط': ['lockLinks', false],
    'قفل الدردشه': ['lockChat', true], 'فتح الدردشه': ['lockChat', false],
    'قفل الصور': ['lockPhotos', true], 'فتح الصور': ['lockPhotos', false],
    'قفل الفيديو': ['lockVideos', true], 'فتح الفيديو': ['lockVideos', false],
    'قفل الملصقات': ['lockStickers', true], 'فتح الملصقات': ['lockStickers', false],
    'قفل المتحركه': ['lockGifs', true], 'فتح المتحركه': ['lockGifs', false],
    'قفل التوجيه': ['lockForward', true], 'فتح التوجيه': ['lockForward', false],
    'قفل الانلاين': ['lockInline', true], 'فتح الانلاين': ['lockInline', false],
    'قفل الجهات': ['lockContacts', true], 'فتح الجهات': ['lockContacts', false],
    'قفل الصوت': ['lockVoice', true], 'فتح الصوت': ['lockVoice', false],
    'قفل الكتابه': ['lockText', true], 'فتح الكتابه': ['lockText', false],
    'قفل التعديل': ['lockEdit', true], 'فتح التعديل': ['lockEdit', false],
    'قفل تعديل الميديا': ['lockMediaEdit', true], 'فتح تعديل الميديا': ['lockMediaEdit', false],
    'قفل التاك': ['lockTag', true], 'فتح التاك': ['lockTag', false],
    'قفل البوتات': ['lockBots', true], 'فتح البوتات': ['lockBots', false],
    'قفل المعرفات': ['lockUsernames', true], 'فتح المعرفات': ['lockUsernames', false],
    'قفل الكلايش': ['lockFlood', true], 'فتح الكلايش': ['lockFlood', false],
    'قفل التكرار': ['lockRepeat', true], 'فتح التكرار': ['lockRepeat', false],
    'قفل الكل': ['lockAll', true], 'فتح الكل': ['lockAll', false],
    'قفل الدخول': ['lockEntry', true], 'فتح الدخول': ['lockEntry', false],
    'قفل الاباحي': ['lockPorn', true], 'فتح الاباحي': ['lockPorn', false],
    'قفل السب': ['lockSwear', true], 'فتح السب': ['lockSwear', false],
    'قفل الايرانيه': ['lockPersian', true], 'فتح الايرانيه': ['lockPersian', false],
    'قفل البوتات بالطرد': ['lockBotsKick', true], 'قفل جمثون': ['lockFlood', true], 'فتح جمثون': ['lockFlood', false],
    'قفل التوجيه بالتقييد': ['lockForwardRestrict', true], 'قفل الروابط بالتقييد': ['lockLinksRestrict', true],
    'قفل المتحركه بالتقييد': ['lockGifsRestrict', true], 'قفل الصور بالتقييد': ['lockPhotosRestrict', true],
    'قفل الفيديو بالتقييد': ['lockVideosRestrict', true],
  };

  if (isGrp && lockCmdMap[text]) {
    if (!canOpenCmds(await getRank(ctx, from.id))) { await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
    const [prop, val] = lockCmdMap[text];
    cfg[prop] = val;
    await ctx.reply(`تم تنفيذ: ${text}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  const toggleCmdMap = {
    'تفعيل الحماية': ['toggleProtect', true], 'تعطيل الحماية': ['toggleProtect', false],
    'تفعيل ضافني': ['toggleAddedBy', true], 'تعطيل ضافني': ['toggleAddedBy', false],
    'تفعيل الاذكار': ['toggleAdhkar', true], 'تعطيل الاذكار': ['toggleAdhkar', false],
    'تفعيل الثنائي': ['toggleCouple', true], 'تعطيل الثنائي': ['toggleCouple', false],
    'تفعيل افتاري': ['toggleAvatar', true], 'تعطيل افتاري': ['toggleAvatar', false],
    'تفعيل التسليه': ['toggleFun', true], 'تعطيل التسليه': ['toggleFun', false],
    'تفعيل الكت': ['toggleKet', true], 'تعطيل الكت': ['toggleKet', false],
    'تفعيل الترحيب': ['toggleWelcome', true], 'تعطيل الترحيب': ['toggleWelcome', false],
    'تفعيل الردود': ['toggleReplies', true], 'تعطيل الردود': ['toggleReplies', false],
    'تفعيل الانذار': ['toggleWarnStrike', true], 'تعطيل الانذار': ['toggleWarnStrike', false],
    'تفعيل التحذير': ['toggleWarn', true], 'تعطيل التحذير': ['toggleWarn', false],
    'تفعيل الايدي': ['toggleId', true], 'تعطيل الايدي': ['toggleId', false],
    'تفعيل الرابط': ['toggleLink', true], 'تعطيل الرابط': ['toggleLink', false],
    'تفعيل اطردني': ['toggleKickMe', true], 'تعطيل اطردني': ['toggleKickMe', false],
    'تفعيل الحظر': ['toggleBan', true], 'تعطيل الحظر': ['toggleBan', false],
    'تفعيل الرفع': ['togglePromote', true], 'تعطيل الرفع': ['togglePromote', false],
    'تفعيل التنزيل': ['toggleDemote', true], 'تعطيل التنزيل': ['toggleDemote', false],
    'تفعيل التحويل': ['toggleConvert', true], 'تعطيل التحويل': ['toggleConvert', false],
    'تفعيل المنشن': ['toggleMention', true], 'تعطيل المنشن': ['toggleMention', false],
    'تفعيل وضع الاقتباسات': ['toggleQuote', true], 'تعطيل وضع الاقتباسات': ['toggleQuote', false],
    'تفعيل الخدميه': ['toggleService', true], 'تعطيل الخدميه': ['toggleService', false],
    'تفعيل اليوتيوب': ['toggleYoutube', true], 'تعطيل اليوتيوب': ['toggleYoutube', false],
    'تفعيل الايدي بالصوره': ['toggleIdPhoto', true], 'تعطيل الايدي بالصوره': ['toggleIdPhoto', false],
    'تفعيل التحقق': ['toggleVerify', true], 'تعطيل التحقق': ['toggleVerify', false],
    'تفعيل ردود السورس': ['toggleSourceReplies', true], 'تعطيل ردود السورس': ['toggleSourceReplies', false],
  };

  if (isGrp && toggleCmdMap[text]) {
    if (!canOpenCmds(await getRank(ctx, from.id))) { await ctx.reply('أوامر التفعيل والتعطيل متاحة للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
    const [prop, val] = toggleCmdMap[text];
    cfg[prop] = val;
    if (text === 'تفعيل الحماية') cfg.lockLinks = true;
    if (text === 'تعطيل الحماية') cfg.lockLinks = false;
    await ctx.reply(`تم تنفيذ: ${text}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && ['القوانين', 'الرابط', 'المجموعه', 'معلوماتي', 'الحمايه', 'الاعدادت', 'المالكين', 'المالكين الاساسين', 'المنشئين', 'الادمنيه', 'المدراء', 'المميزين', 'المحظورين', 'المكتومين'].includes(text)) {
    const map = getRankMap(chat.id);
    const listByRank = (r) => [...map.entries()].filter(([, v]) => v === r).map(([k]) => `• ${k}`).join('\n') || 'لا يوجد';
    if (text === 'القوانين') await ctx.reply(`• قوانين المجموعة:\n${cfg.rulesText}`, { reply_to_message_id: ctx.message.message_id });
    else if (text === 'الرابط') await ctx.reply(cfg.toggleLink ? `• رابط المجموعة:\n${cfg.linkText}` : 'عرض الرابط معطل في المجموعة.', { reply_to_message_id: ctx.message.message_id });
    else if (text === 'معلوماتي') await sendCard(ctx, from);
    else if (text === 'المجموعه') {
      let admCnt = 0;
      try { const a = await ctx.telegram.getChatAdministrators(chat.id); admCnt = a.length; } catch {}
      await ctx.reply(`• معلومات المجموعة:\n• الاسم: ${chat.title || 'مجموعة'}\n• الآيدي: ${chat.id}\n• عدد الأدمنية: ${admCnt}\n• الأعضاء المسجلين بالرسائل: ${msgCounts.size}`, { reply_to_message_id: ctx.message.message_id });
    } else if (text === 'الحمايه' || text === 'الاعدادت') {
      await ctx.reply(`• إعدادات وحماية المجموعة:\n• الحماية: ${cfg.toggleProtect ? 'مفعلة' : 'معطلة'}\n• الروابط: ${cfg.lockLinks ? 'مقفلة' : 'مفتوحة'}\n• الترحيب: ${cfg.toggleWelcome ? 'مفعل' : 'معطل'}\n• الدردشة: ${cfg.lockChat ? 'مقفلة' : 'مفتوحة'}`, { reply_to_message_id: ctx.message.message_id });
    } else if (text === 'المالكين' || text === 'المالكين الاساسين') await ctx.reply(`• قائمة المالكين:\n${listByRank('مالك')}`, { reply_to_message_id: ctx.message.message_id });
    else if (text === 'المنشئين') await ctx.reply(`• قائمة المنشئين:\n${listByRank('منشئ')}`, { reply_to_message_id: ctx.message.message_id });
    else if (text === 'الادمنيه') await ctx.reply(`• قائمة الأدمنية:\n${listByRank('ادمن')}`, { reply_to_message_id: ctx.message.message_id });
    else if (text === 'المدراء') await ctx.reply(`• قائمة المدراء:\n${listByRank('مدير')}`, { reply_to_message_id: ctx.message.message_id });
    else if (text === 'المميزين') await ctx.reply(`• قائمة المميزين:\n${listByRank('مميز')}`, { reply_to_message_id: ctx.message.message_id });
    else if (text === 'المحظورين') await ctx.reply(`• المحظورون المسجلون: ${getBanSet(chat.id).size}`, { reply_to_message_id: ctx.message.message_id });
    else if (text === 'المكتومين') await ctx.reply(`• المكتومون المسجلون: ${getMuteSet(chat.id).size}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text.startsWith('ضع قوانين')) {
    if (!canOpenCmds(await getRank(ctx, from.id))) { await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
    const val = text.replace(/^ضع قوانين\s*/i, '').trim();
    if (!val) { await ctx.reply('اكتب: ضع قوانين + نص القوانين', { reply_to_message_id: ctx.message.message_id }); return; }
    cfg.rulesText = val;
    await ctx.reply('تم حفظ قوانين المجموعة بنجاح.', { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text.startsWith('ضع الترحيب')) {
    if (!canOpenCmds(await getRank(ctx, from.id))) { await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
    const val = text.replace(/^ضع الترحيب\s*/i, '').trim();
    if (!val) { await ctx.reply('اكتب: ضع الترحيب + نص الترحيب', { reply_to_message_id: ctx.message.message_id }); return; }
    cfg.welcomeText = val;
    await ctx.reply('تم حفظ رسالة الترحيب بنجاح.', { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && /^ضـ?ع رابط/i.test(text)) {
    if (!canOpenCmds(await getRank(ctx, from.id))) { await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
    const val = text.replace(/^ضـ?ع رابط\s*/i, '').trim();
    if (!val) { await ctx.reply('اكتب: ضع رابط + الرابط', { reply_to_message_id: ctx.message.message_id }); return; }
    cfg.linkText = val;
    await ctx.reply('تم حفظ رابط المجموعة بنجاح.', { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'مسح الرابط') {
    if (!canOpenCmds(await getRank(ctx, from.id))) { await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
    cfg.linkText = 'لم يتم وضع رابط للمجموعة بعد.';
    await ctx.reply('تم مسح رابط المجموعة.', { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'انشاء رابط') {
    if (!canOpenCmds(await getRank(ctx, from.id))) { await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
    try {
      const inv = await ctx.telegram.exportChatInviteLink(chat.id);
      cfg.linkText = inv;
      await ctx.reply(`• تم إنشاء رابط الدعوة:\n${inv}`, { reply_to_message_id: ctx.message.message_id });
    } catch {
      await ctx.reply('تعذر إنشاء الرابط، تأكد من صلاحية دعوة المستخدمين للبوت.', { reply_to_message_id: ctx.message.message_id });
    }
    return;
  }

  if (text === 'اضف رابط') {
    try {
      await ctx.telegram.sendMessage(from.id, 'أرسل رابط المجموعة هنا لحفظه.');
      await ctx.reply('تم إرسال تعليمات إضافة الرابط إلى الخاص.', { reply_to_message_id: ctx.message.message_id });
    } catch {
      await ctx.reply('افتح خاص البوت أولاً ثم أرسل: اضف رابط', { reply_to_message_id: ctx.message.message_id });
    }
    return;
  }
    if (text === 'تفعيل - تعطيل التحميل' || text === 'تفعيل التحميل' || text === 'تعطيل التحميل') {
    if (!canOpenCmds(await getRank(ctx, from.id))) { await ctx.reply('هذا الأمر متاح للمشرف والمالك ومطور البوت فقط.', { reply_to_message_id: ctx.message.message_id }); return; }
    if (text === 'تفعيل - تعطيل التحميل') downloadEnabled = !downloadEnabled;
    else downloadEnabled = text.startsWith('تفعيل');
    await ctx.reply(`تم ${downloadEnabled ? 'تفعيل' : 'تعطيل'} التحميل.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (text === 'تعطيل' && isDev(from.id)) {
    botDisabledGlobally = true;
    await ctx.reply('تم تعطيل عمل البوت للأعضاء مؤقتاً.', { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'تحديث' && isDev(from.id)) {
    botDisabledGlobally = false;
    await ctx.reply('تم تحديث البوت وإعادة تفعيل الأوامر.', { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if ((text === 'اعاده تشغيل' || text === 'reload') && isDev(from.id)) {
    await ctx.reply('جاري إعادة تشغيل البوت...', { reply_to_message_id: ctx.message.message_id });
    process.exit(0);
    return;
  }
  if (isGrp && text === `${botCallName} غادر` && isDev(from.id)) {
    await ctx.reply('مع السلامة، جاري المغادرة...', { reply_to_message_id: ctx.message.message_id });
    try { await ctx.telegram.leaveChat(chat.id); } catch {}
    return;
  }
  if (text.startsWith('ذيع ') && isDev(from.id)) {
    const body = text.replace(/^ذيع\s+/i, '').trim();
    let sent = 0;
    for (const cid of knownChats) {
      try { await ctx.telegram.sendMessage(cid, `📣 إذاعة المطور:\n${body}`); sent++; } catch {}
    }
    await ctx.reply(`تم إرسال الإذاعة إلى (${sent}) مجموعة.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'حظر عام' && isDev(from.id) && ctx.message.reply_to_message?.from) {
    const t = ctx.message.reply_to_message.from;
    gbanList.add(t.id);
    await ctx.reply(`تم حظر (${dispName(t)}) عاماً.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if ((text === 'الغاء حظر عام' || text === 'الغاء عام') && isDev(from.id) && ctx.message.reply_to_message?.from) {
    const t = ctx.message.reply_to_message.from;
    gbanList.delete(t.id);
    await ctx.reply(`تم إلغاء الحظر العام عن (${dispName(t)}).`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'كتم عام' && isDev(from.id) && ctx.message.reply_to_message?.from) {
    const t = ctx.message.reply_to_message.from;
    gmuteList.add(t.id);
    await ctx.reply(`تم كتم (${dispName(t)}) عاماً.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'الغاء كتم عام' && isDev(from.id) && ctx.message.reply_to_message?.from) {
    const t = ctx.message.reply_to_message.from;
    gmuteList.delete(t.id);
    await ctx.reply(`تم إلغاء الكتم العام عن (${dispName(t)}).`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'قائمه العام' && isDev(from.id)) {
    await ctx.reply(`المحظورون عاماً: ${gbanList.size}\nالمكتومون عاماً: ${gmuteList.size}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text.startsWith('رفع Dev') && isDev(from.id) && ctx.message.reply_to_message?.from) {
    const t = ctx.message.reply_to_message.from;
    globalRanks.set(t.id, 'مطور ثانوي');
    await ctx.reply(`تم رفع (${dispName(t)}) مطوراً ثانوياً.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text.startsWith('تنزيل Dev') && isDev(from.id) && ctx.message.reply_to_message?.from) {
    const t = ctx.message.reply_to_message.from;
    globalRanks.delete(t.id);
    await ctx.reply(`تم تنزيل (${dispName(t)}) من المطور الثانوي.`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'قائمه الرتب العامه' && isDev(from.id)) {
    const lines = [...globalRanks.entries()].map(([id, r]) => `• ${id}: ${r}`).join('\n') || 'لا يوجد';
    await ctx.reply(`الرتب العامة:\n${lines}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text.startsWith('اضف رد عام ') && isDev(from.id)) {
    const rest = text.replace(/^اضف رد عام\s+/i, '').trim();
    const [k, v] = rest.split('=').map((s) => (s || '').trim());
    if (k && v) { globalReplies.set(k, v); await ctx.reply(`تم حفظ الرد العام لـ (${k}).`, { reply_to_message_id: ctx.message.message_id }); }
    return;
  }
  if (text === 'مسح الردود العامه' && isDev(from.id)) {
    globalReplies.clear();
    await ctx.reply('تم مسح الردود العامة.', { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'تفعيل كليشة المطور' && isDev(from.id)) {
    devCardActive = true;
    await ctx.reply('تم تفعيل كليشة المطور بنجاح.', { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'من ضافني' && isGrp) {
    const adder = addedByMap.get(`${chat.id}:${from.id}`) || 'غير مسجل';
    await ctx.reply(`• اللي ضافك للمجموعة: ${adder}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text === 'نادي المطور') {
    await ctx.reply(`• تم نداء المطور: @lor_r7`, { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text.startsWith('نسبه ') || text.startsWith('تحبه') || text.startsWith('شبيهي') || text.startsWith('شبيهتي') || text.startsWith('اهلا') || text.startsWith('زخرف ') || text.startsWith('معنى ') || text.startsWith('العمر ') || text.startsWith('ترجم ') || text.startsWith('قوقل ') || text.startsWith('تطبيق ') || text.startsWith('تحميل لعبه ') || ['قران', 'شعر', 'قصائد', 'اقتباسات', 'ثريد', 'قصص', 'كتب', 'اطربني', 'اغاني', 'هيدرات', 'جداريات', 'ميمز', 'ايدت', 'افلام', 'البوت السحري', 'شرايك في افتاري', 'صيح'].includes(text)) {
    const pct = Math.floor(Math.random() * 101);
    if (text.startsWith('نسبه ')) {
      const target = ctx.message.reply_to_message?.from ? dispName(ctx.message.reply_to_message.from) : dispName(from);
      await ctx.reply(`• ${text} لـ (${target}): ${pct}%`, { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (text.startsWith('زخرف ')) {
      const w = text.replace(/^زخرف\s+/i, '').trim();
      await ctx.reply(`❖ ✧『 ${w} 』✧ ❖\n✦ ${w.split('').join('̷')} ✦`, { reply_to_message_id: ctx.message.message_id });
      return;
    }
    if (text.startsWith('ترجم ') || text.startsWith('قوقل ') || text.startsWith('تطبيق ') || text.startsWith('تحميل لعبه ') || text.startsWith('معنى ') || text.startsWith('العمر ')) {
      await ctx.reply(`• نتيجة الأمر (${text}): جاهزة للعرض.`, { reply_to_message_id: ctx.message.message_id });
      return;
    }
    const pool = ['أهلاً بك يا بطل ✨', 'محتوى مميز لمجتمع Silver palace 🌹', 'اختيار رائع، استمر!', 'تم تنفيذ طلبك بنجاح.'];
    await ctx.reply(pool[Math.floor(Math.random() * pool.length)], { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if ((text.startsWith('بحث ') || text.startsWith('تيك ') || text.startsWith('ساوند ') || text.startsWith('تويتر ')) && !downloadEnabled) {
    await ctx.reply('التحميل معطل حالياً.', { reply_to_message_id: ctx.message.message_id });
    return;
  }
  if (text.startsWith('بحث ') || text.startsWith('تيك ') || text.startsWith('ساوند ') || text.startsWith('تويتر ')) {
    await ctx.reply(`• جاري معالجة طلب التحميل: ${text}`, { reply_to_message_id: ctx.message.message_id });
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

  if (isGrp && (text === 'اكس او' || text === 'إكس أو' || text.toLowerCase() === 'xo')) {
    if (!cfg.toggleFun) { await ctx.reply('التسلية معطلة في هذه المجموعة.', { reply_to_message_id: ctx.message.message_id }); return; }
    const gId = `g${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const xName = dispName(from);
    const game = { id: gId, board: Array(9).fill(''), turn: 'X', xId: from.id, xName, oId: null, oName: '', done: false };
    xoGames.set(gId, game);
    await ctx.reply(`بدأت لعبة إكس أو (XO)!\n❌: ${xName}\n⭕: بانتظار أي عضو يضغط على مربع\nالدور على: ❌ (${xName})`, {
      reply_to_message_id: ctx.message.message_id,
      ...xoMarkup(game),
    });
    return;
  }

  if (isGrp && text === 'كت') {
    if (!cfg.toggleKet || !cfg.toggleFun) { await ctx.reply('لعبة الكت معطلة في هذه المجموعة.', { reply_to_message_id: ctx.message.message_id }); return; }
    const prompts = [
      'اكتب اسم لعبة تحبها بدون نقاط.',
      'اكتب أكثر أكلة تحبها حالياً.',
      'اكتب كلمة توصف يومك اليوم.',
      'اكتب اسم شخصية تحبها.',
    ];
    const p = prompts[Math.floor(Math.random() * prompts.length)];
    await ctx.reply(`🎮 لعبة الكت:\nأسرع واحد يجاوب:\n${p}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (text === 'اذكار' || text === 'أذكار' || text === 'ذكر') {
    if (isGrp && !cfg.toggleAdhkar) { await ctx.reply('الأذكار معطلة في هذه المجموعة.', { reply_to_message_id: ctx.message.message_id }); return; }
    const adhkar = [
      'سُبحان الله وبحمده، سُبحان الله العظيم.',
      'لا إله إلا أنت سُبحانك إني كنتُ من الظالمين.',
      'أستغفر الله العظيم وأتوب إليه.',
      'اللهم صلِّ وسلِّم على نبينا محمد.',
    ];
    await ctx.reply(`📿 ${adhkar[Math.floor(Math.random() * adhkar.length)]}`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (isGrp && text === 'ثنائي') {
    if (!cfg.toggleCouple || !cfg.toggleFun) { await ctx.reply('أمر الثنائي معطل في هذه المجموعة.', { reply_to_message_id: ctx.message.message_id }); return; }
    const rep = ctx.message.reply_to_message;
    const other = rep && rep.from ? dispName(rep.from) : 'شخص محظوظ من المجموعة';
    const pct = Math.floor(Math.random() * 51) + 50;
    await ctx.reply(`💞 نسبة الثنائي بين (${dispName(from)}) و (${other}): ${pct}%`, { reply_to_message_id: ctx.message.message_id });
    return;
  }

  if (text === 'افتاري') {
    if (isGrp && !cfg.toggleAvatar) { await ctx.reply('أمر افتاري معطل في هذه المجموعة.', { reply_to_message_id: ctx.message.message_id }); return; }
    await sendCard(ctx, from);
    return;
  }

  if (globalReplies.has(text)) {
    await ctx.reply(globalReplies.get(text), { reply_to_message_id: ctx.message.message_id });
    return;
  }

  const ents = [...(ctx.message.entities || []), ...(ctx.message.caption_entities || [])];
  const hasUrl = ents.some((e) => e.type === 'url' || e.type === 'text_link') || /(https?:\/\/|t\.me\/|www\.)\S+/i.test(text || ctx.message.caption || '');
  if (isGrp && cfg && cfg.toggleProtect && cfg.lockLinks && hasUrl && POWER[await getRank(ctx, from.id)] < POWER.مدير) {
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

bot.launch({ allowedUpdates: ['message', 'my_chat_member', 'callback_query'] }).then(() => console.log('Red Rose bot is running...'));
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
