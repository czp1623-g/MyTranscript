/* ============================================================
   MyTranscript · 封面染色 · 原型数据（?seed=demo 的 seed）
   ------------------------------------------------------------
   节目名取自仓库 feeds.json 的 14 个真实节目；
   电台取自 android-redesign-2026 的演示台（与播客同级）。
   art = 封面文件（covers/<id>.jpg，400×400，发行方原始封面）；
   c1 = 从这张封面离线算出的主色（亮度和饱和度都钳过，白字压得住），c2 = 同色相压深。
   取色脚本 fetch-covers.ps1 + apply-colors.mjs，可重跑。
   单集与文字稿为原型自拟内容。
   ============================================================ */

const SHOWS = [
  { id: 'hwmym', name: 'How We Made Your Mother', host: 'Audacy', freq: '每周四', cat: '科技', c1: '#1E3E59', c2: '#0B1F2E', art: 'covers/hwmym.jpg', mono: 'HW', unread: 2 },
  { id: 'office', name: 'Office Ladies', host: 'Audacy', freq: '每周三', cat: '喜剧', c1: '#523621', c2: '#29190C', art: 'covers/office.jpg', mono: 'OL', unread: 1 },
  { id: 'smartless', name: 'SmartLess', host: 'Simplecast', freq: '每周一', cat: '喜剧', c1: '#58340F', c2: '#2C1905', art: 'covers/smartless.jpg', mono: 'SL', unread: 0 },
  { id: '99pi', name: '99% Invisible', host: 'Roman Mars', freq: '每周二', cat: '设计', c1: '#433D0B', c2: '#201D04', art: 'covers/99pi.jpg', mono: '99', unread: 3 },
  { id: 'rest', name: 'The Rest Is History', host: 'Goalhanger', freq: '每周两次', cat: '历史', c1: '#682438', c2: '#370E19', art: 'covers/rest.jpg', mono: 'RH', unread: 1 },
  { id: 'prag', name: 'The Pragmatic Engineer', host: 'Gergely Orosz', freq: '每周四', cat: '科技', c1: '#B61E20', c2: '#55090A', art: 'covers/prag.jpg', mono: 'PE', unread: 0 },
  { id: 'algo', name: 'Algorithms + Data Structures = Programs', host: 'Buzzsprout', freq: '每周五', cat: '科技', c1: '#6E1F28', c2: '#3B0B10', art: 'covers/algo.jpg', mono: 'AD', unread: 0 },
  { id: 'throw', name: 'Programming Throwdown', host: 'Patrick Wheeler', freq: '每两周', cat: '科技', c1: '#0C460B', c2: '#042204', art: 'covers/throw.jpg', mono: 'PT', unread: 0 },
  { id: 'hidden', name: 'Hidden Brain', host: 'Shankar Vedantam', freq: '每周一', cat: '心理', c1: '#24396F', c2: '#0E1B3C', art: 'covers/hidden.jpg', mono: 'HB', unread: 2 },
  { id: 'speak', name: 'Speaking of Psychology', host: 'APA', freq: '每月两期', cat: '心理', c1: '#423D0B', c2: '#201E04', art: 'covers/speak.jpg', mono: 'SP', unread: 0 },
  { id: 'daily', name: 'The Daily', host: 'The New York Times', freq: '每个工作日', cat: '新闻', c1: '#0F3F5D', c2: '#051F2E', art: 'covers/daily.jpg', mono: 'TD', unread: 5 },
  { id: 'case', name: 'Casefile True Crime', host: 'Casefile', freq: '每周三', cat: '犯罪', c1: '#243E58', c2: '#0E1E2E', art: 'covers/case.jpg', mono: 'CF', unread: 0 },
  { id: 'twenties', name: 'The Psychology of Your 20s', host: 'Jemma Sbeg', freq: '每周一', cat: '心理', c1: '#533522', c2: '#2B190D', art: 'covers/twenties.jpg', mono: 'P2', unread: 1 },
  { id: 'taproot', name: 'The Taproot Podcast', host: 'Eric Kort', freq: '每周二', cat: '科学', c1: '#632931', c2: '#351016', art: 'covers/taproot.jpg', mono: 'TR', unread: 0 },
];

/* [show, title, 时长(秒), 发布, 进度 0..1] */
const EP_ROWS = [
  ['hwmym', 'S4E6 "Happily Ever After" — 那些被删掉的戏', 3240, '2 小时前', 0.23],
  ['hwmym', 'S4E5 "The Best Man" — 婚礼那场戏拍了十七条', 2880, '上周', 1],
  ['hwmym', 'S4E4 — 试播集里那个被换掉的角色', 3060, '2 周前', 0],
  ['hwmym', 'S4E3 — 酒吧那场戏的即兴是从哪来的', 2940, '3 周前', 0],
  ['hwmym', 'S4E2 — 为什么把结局改了三次', 3180, '上个月', 0],
  ['hwmym', 'S4E1 — 选角那天发生了什么', 3000, '上个月', 0],

  ['99pi', '第 482 集：红绿灯为什么是这三种颜色', 2640, '昨天', 0.62],
  ['99pi', '第 481 集：一张地铁图的诞生', 2520, '上周', 0],
  ['99pi', '第 480 集：停车位是谁发明的', 2400, '2 周前', 0],
  ['99pi', '第 479 集：声音设计师的地下室', 2760, '3 周前', 0],
  ['99pi', '第 478 集：字体里的那一点点倾斜', 2280, '上个月', 0],
  ['99pi', '第 477 集：井盖为什么是圆的', 2460, '上个月', 0],

  ['daily', '一场改了三十年的选举规则', 1560, '5 小时前', 0],
  ['daily', 'AI 走进小学课堂之后', 1740, '昨天', 0],
  ['daily', '为什么这条河的治理吵了十年', 1620, '前天', 0],
  ['daily', '一家关了门的社区医院', 1800, '3 天前', 0],
  ['daily', '房租为什么降不下来', 1500, '上周', 0],
  ['daily', '那个把整条街改成步行区的夜晚', 1680, '上周', 0],

  ['office', 'S3E12 "The Grievance" — 拍完大家都笑了', 3120, '昨天', 0],
  ['office', 'S3E11 — 复印机那场戏的意外', 2940, '上周', 0],
  ['office', 'S3E10 — 圣诞派对拍了两个通宵', 3300, '2 周前', 0],
  ['office', 'S3E9 — 那些没进正片的道具', 2820, '3 周前', 0],

  ['prag', '第 91 期：技术面试正在变成什么', 3960, '昨天', 0.15],
  ['prag', '第 90 期：大厂里的技术债是怎么还的', 3720, '上周', 0],
  ['prag', '第 89 期：为什么我不再写周报', 3480, '2 周前', 0],
  ['prag', '第 88 期：小团队怎么招到第一个人', 3840, '3 周前', 0],

  ['hidden', '为什么我们总是记住没发生的事', 3420, '3 天前', 0.4],
  ['hidden', '拖延不是懒，是情绪调节', 3180, '上周', 0],
  ['hidden', '我们为什么喜欢听坏消息', 3300, '2 周前', 0],
  ['hidden', '「我早就知道」是怎么被制造出来的', 3540, '3 周前', 0],

  ['rest', '第 312 集：谁偷走了埃及的方尖碑', 4440, '3 天前', 0],
  ['rest', '第 311 集：一场没打起来的战争', 4200, '上周', 0],
  ['rest', '第 310 集：罗马的混凝土为什么比现在的牢', 4560, '2 周前', 0],
  ['rest', '第 309 集：给国王写信的人', 4080, '3 周前', 0],

  ['smartless', '第 218 集：一位不透露姓名的嘉宾', 3600, '4 天前', 0],
  ['smartless', '第 217 集：猜猜这次是谁', 3420, '上周', 0],
  ['smartless', '第 216 集：录音棚里的三个小时', 3780, '2 周前', 0],

  ['algo', '第 64 集：为什么最短路问题这么难', 2400, '6 天前', 0],
  ['algo', '第 63 集：哈希表其实不讲道理', 2220, '2 周前', 0],
  ['algo', '第 62 集：动态规划的名字是骗人的', 2580, '3 周前', 0],

  ['speak', '记忆可以被改写吗', 2100, '上周', 0],
  ['speak', '为什么安慰剂会起效', 1980, '3 周前', 0],
  ['speak', '婴儿真的能听懂我们吗', 2220, '上个月', 0],

  ['throw', '第 142 集：我们该不该用 Rust 重写', 3900, '上周', 0],
  ['throw', '第 141 集：构建系统为什么总是慢', 3660, '3 周前', 0],
  ['throw', '第 140 集：类型系统到底买到了什么', 4020, '上个月', 0],

  ['case', '第 198 集：消失的房客', 3300, '上周', 0],
  ['case', '第 197 集：一封没有寄出的信', 3060, '3 周前', 0],
  ['case', '第 196 集：雪夜里的三辆车', 3420, '上个月', 0],

  ['twenties', '为什么「想清楚再开始」是个陷阱', 2700, '4 天前', 0],
  ['twenties', '二十多岁该攒钱还是该体验', 2520, '上周', 0],
  ['twenties', '和朋友的差距为什么突然变大', 2820, '3 周前', 0],

  ['taproot', '第 40 集：种子怎么知道春天来了', 2280, '2 周前', 0],
  ['taproot', '第 39 集：树为什么非要长这么高', 2160, '3 周前', 0],
  ['taproot', '第 38 集：年轮里的那场火灾', 2340, '上个月', 0],
];

const EPISODES = EP_ROWS.map(([show, title, dur, ago, prog], i) => ({ show, title, dur, ago, prog, id: show + '-ep' + i }));

/* 电台：与播客同级的另一个内容源（直播）。sched = 今天节目单 [开始, 节目名] */
const STATIONS = [
  { id: 'bbc', name: 'BBC World Service', city: '伦敦', country: '英国', freq: 'DAB · 网络', cat: 'news', tags: ['news'], c1: '#781212', c2: '#3D0808', mark: 'marks/bbc.svg', mono: 'BBC',
    desc: '英国广播公司国际频道，24 小时全球新闻与纪实节目。',
    sched: [['05:00', 'The Newsroom'], ['06:00', 'Global News'], ['07:00', 'World Business Report'], ['08:00', 'The Documentary'], ['09:00', 'Newshour'], ['10:00', 'The Big Debate'], ['11:00', 'Global News']] },
  { id: 'npr', name: 'NPR News', city: '华盛顿', country: '美国', freq: '90.5 FM · 网络', cat: 'news', tags: ['news', 'talk'], c1: '#13348C', c2: '#081947', mark: 'marks/npr.svg', mono: 'NPR',
    desc: '美国国家公共电台的新闻与访谈，全天滚动播出。',
    sched: [['05:00', 'Morning Edition'], ['06:00', 'Morning Edition'], ['07:00', 'All Things Considered'], ['08:00', 'All Things Considered'], ['09:00', 'Here & Now'], ['10:00', 'On Point'], ['11:00', 'Fresh Air']] },
  { id: 'kexp', name: 'KEXP 90.3', city: '西雅图', country: '美国', freq: '90.3 FM', cat: 'music', tags: ['music', 'rock'], c1: '#09443F', c2: '#03211E', mark: 'marks/kexp.svg', mono: 'KEX',
    desc: '西雅图独立音乐电台，DJ 手工选曲，不播广告。',
    sched: [['05:00', 'Early Birds'], ['06:00', 'Drive Time'], ['07:00', 'Drive Time'], ['08:00', 'Drive Time'], ['09:00', 'Sound Opinions'], ['10:00', 'Late Night'], ['11:00', 'Electronic Highway']] },
  { id: 'm24', name: 'Monocle 24', city: '伦敦', country: '英国', freq: 'DAB · 网络', cat: 'talk', tags: ['talk', 'culture'], c1: '#2F3D50', c2: '#111D32', mono: 'M24',
    desc: '《Monocle》杂志的电台：设计、城市、全球事务的深度访谈。',
    sched: [['05:00', 'The Briefing'], ['06:00', 'The Globalist'], ['07:00', 'The Globalist'], ['08:00', 'Midori House'], ['09:00', 'The Entrepreneurs'], ['10:00', 'Monocle on Design'], ['11:00', 'The Stack']] },
  { id: 'abc', name: 'ABC Radio National', city: '悉尼', country: '澳大利亚', freq: '576 AM · 网络', cat: 'talk', tags: ['talk'], c1: '#622D05', c2: '#301602', mono: 'ABC',
    desc: '澳大利亚广播公司国家电台，谈话、纪实与长篇访谈。',
    sched: [['05:00', 'AM'], ['06:00', 'AM'], ['07:00', 'Late Night Live'], ['08:00', 'Late Night Live'], ['09:00', 'The World Today'], ['10:00', 'RN Drive'], ['11:00', 'Big Ideas']] },
  { id: 'fip', name: 'FIP', city: '巴黎', country: '法国', freq: '105.1 FM · 网络', cat: 'music', tags: ['music', 'jazz'], c1: '#470FA7', c2: '#240C4E', mono: 'FIP',
    desc: '法国电台的音乐频道，跨风格混播，几乎不重复。',
    sched: [['05:00', 'Fip autour du monde'], ['06:00', 'Fip autour du monde'], ['07:00', 'Fip après-midi'], ['08:00', 'Fip après-midi'], ['09:00', 'Fip jazz'], ['10:00', 'Fip groove'], ['11:00', 'Fip rock']] },
];

/* 电台分类分段：真机是 ['all','fav','news','music','talk']（21-mobile-shell.js） */
const RADIO_CATS = [['all', '全部'], ['fav', '收藏'], ['news', '新闻'], ['music', '音乐'], ['talk', '谈话']];
/* 播客库分段：真机是 ['all','recent','unread','cat']（data-libchip） */
const LIB_CHIPS = [['all', '全部'], ['recent', '最近更新'], ['unread', '有未读'], ['cat', '按分类']];
/* 发现页分类 chip：真机写死这 8 个（paintDiscoverMobile） */
const DISC_CHIPS = ['科技', '设计', '心理', '历史', '犯罪', '商业', '科学', '音乐'];
/* 搜索作用域：真机是 ['all','podcasts','episodes','transcripts','library']（data-ms-tab） */
const SEARCH_TABS = [['all', '全部'], ['podcasts', '节目'], ['episodes', '单集'], ['transcripts', '文字稿'], ['library', '文字稿库']];
/* 阅读页 5 标签：真机 MT_RD_TABS */
const RD_TABS = [['text', '文字稿'], ['notes', '笔记'], ['marks', '书签'], ['vocab', '生词'], ['series', '章节']];
/* 播放页 8 芯片：真机 mtEnsurePlayerCover 里的 data-mtpc-action */
const PC_CHIPS = [['rate', 'speed', '速度'], ['sleep', 'sleep', '睡眠'], ['chapter', 'chapter', '章节'], ['queue', 'queue', '队列'],
  ['translate', 'translate', '译文'], ['download', 'download', '下载'], ['share', 'share', '分享'], ['star', 'star', '收藏']];
/* 播放速度档：真机 MT_PC_RATES */
const PC_RATES = [0.8, 1, 1.2, 1.5, 1.8, 2];
/* 睡眠档：真机 mtPcAction('sleep') 的选项 */
const SLEEP_OPTS = [['off', '关'], ['15', '15 分钟'], ['30', '30 分钟'], ['60', '1 小时'], ['end', '播完本集']];

/* 文字稿：t = 句首秒，d = 句长秒；词级时间在渲染时按词均分（原型够用） */
const TRANSCRIPT = [
  { t: 0, d: 6, en: 'So the scene that everyone remembers is the one we cut.', zh: '所以所有人记得的那场戏，其实是我们删掉的。' },
  { t: 6, d: 6, en: 'We had it in the table read and it played fine.', zh: '围读的时候它在，演得也还行。' },
  { t: 12, d: 7, en: 'But it made the ending land in the wrong place.', zh: '但它让结尾落在了错的位置上。' },
  { t: 19, d: 6, en: 'You can still find the footage if you look hard enough.', zh: '你要是真去找，素材还是能找到。' },
  { t: 25, d: 7, en: 'And people ask us about it more than anything else in the episode.', zh: '而这一集里，被问得最多的就是它。' },
  { t: 32, d: 6, en: 'The truth is nobody planned to cut it.', zh: '事实是没人打算删它。' },
  { t: 38, d: 7, en: 'It just stopped being the scene the show needed.', zh: '它只是不再是这部剧需要的那场戏了。' },
  { t: 45, d: 6, en: 'That is how most of these decisions get made.', zh: '大多数这种决定都是这么做的。' },
  { t: 51, d: 7, en: 'Not in a room with a whiteboard, but in the edit.', zh: '不是在会议室的白板上，而是在剪辑台前。' },
  { t: 58, d: 6, en: 'We shot seventeen takes of the wedding.', zh: '婚礼那场我们拍了十七条。' },
  { t: 64, d: 7, en: 'Take four is the one that made it in, and it was an accident.', zh: '进正片的是第四条，而那是个意外。' },
  { t: 71, d: 6, en: 'Somebody dropped a glass and nobody stopped.', zh: '有人打碎了一个杯子，没人喊停。' },
  { t: 77, d: 7, en: 'That is the version you have watched a hundred times.', zh: '你看过一百遍的就是那一版。' },
];

/* 单集章节：真机读 ep.chapters（[{title, start}]），这里是演示数据 */
const CHAPTERS = [
  { title: '开场：被删掉的那场戏', start: 0 },
  { title: '围读的时候它在', start: 380 },
  { title: '结尾为什么落在错的位置', start: 920 },
  { title: '素材还能找到吗', start: 1540 },
  { title: '十七条婚礼戏', start: 2180 },
  { title: '第四条是个意外', start: 2760 },
];

/* 演示用的「我的」数据：真机分别存在 myt-subs / myt-queue / myt-fav / myt-inbox /
   myt-notes / myt-bookmarks / myt-study-vocab / myt-progress */
const ME = {
  inbox: [
    { key: '99pi', ep: '99pi-ep6', title: '第 482 集：红绿灯为什么是这三种颜色', show: '99% Invisible', ago: '昨天', unread: true },
    { key: 'daily', ep: 'daily-ep12', title: '一场改了三十年的选举规则', show: 'The Daily', ago: '5 小时前', unread: true },
    { key: 'office', ep: 'office-ep18', title: 'S3E12 "The Grievance" — 拍完大家都笑了', show: 'Office Ladies', ago: '昨天', unread: false },
  ],
  notes: [
    { id: 'n1', title: '「它只是不再是这部剧需要的那场戏了」', body: '剪辑台前的决定，不是会议室里的。', at: '12月4日', show: 'How We Made Your Mother' },
    { id: 'n2', title: '十七条婚礼戏', body: '第四条进正片，因为有人打碎了杯子没人喊停。', at: '12月2日', show: 'How We Made Your Mother' },
  ],
  bookmarks: [
    { text: 'So the scene that everyone remembers is the one we cut.', show: 'How We Made Your Mother', t: 2 },
    { text: 'We shot seventeen takes of the wedding.', show: 'How We Made Your Mother', t: 58 },
  ],
  vocab: [
    { word: 'table read', meaning: '围读；剧本朗读会', status: 'learning', due: '12月8日' },
    { word: 'footage', meaning: '（拍好的）素材、镜头', status: 'known', due: '' },
    { word: 'take', meaning: '（一条）拍摄；一次尝试', status: 'learning', due: '12月7日' },
  ],
  /* 本月收听记录：真机是 myt-progress 的 {t, d, at, show, title, key, feed} */
  progress: [
    { key: 'hwmym', title: 'S4E6 "Happily Ever After"', t: 745, d: 3240, at: 0, show: 'How We Made Your Mother' },
    { key: '99pi', title: '第 482 集：红绿灯', t: 1637, d: 2640, at: 1, show: '99% Invisible' },
    { key: 'hidden', title: '为什么我们总是记住没发生的事', t: 1368, d: 3420, at: 2, show: 'Hidden Brain' },
    { key: 'prag', title: '第 91 期：技术面试', t: 594, d: 3960, at: 3, show: 'The Pragmatic Engineer' },
    { key: 'hwmym', title: 'S4E5 "The Best Man"', t: 2880, d: 2880, at: 4, show: 'How We Made Your Mother' },
    { key: 'daily', title: 'AI 走进小学课堂之后', t: 1740, d: 1740, at: 5, show: 'The Daily' },
    { key: '99pi', title: '第 481 集：一张地铁图的诞生', t: 2520, d: 2520, at: 6, show: '99% Invisible' },
  ],
};

window.MYT_DATA = {
  SHOWS, EPISODES, STATIONS, RADIO_CATS, LIB_CHIPS, DISC_CHIPS, SEARCH_TABS,
  RD_TABS, PC_CHIPS, PC_RATES, SLEEP_OPTS, TRANSCRIPT, CHAPTERS, ME,
};
