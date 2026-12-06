/* 原型数据：真实节目名 + 演示用单集/文字稿/词条（文字稿与词条为原型自拟内容） */

const SHOWS = [
  { id: 'hwmym', name: 'How We Made Your Mother', host: 'Audacy', freq: '每周四', c1: '#C2410C', c2: '#6B2708', mono: 'HW', unread: 2, pinned: true,
    desc: '两位编剧回顾《老爸老妈的浪漫史》每一集是怎么写出来的：删掉的戏、改过的结局、演员的即兴。' },
  { id: 'office', name: 'Office Ladies', host: 'Audacy', freq: '每周三', c1: '#7C3AED', c2: '#3B0F8C', mono: 'OL', unread: 1,
    desc: '《办公室》两位演员逐集重看，从道具到台词，把拍摄现场的事重新讲一遍。' },
  { id: 'smartless', name: 'SmartLess', host: 'Simplecast', freq: '每周一', c1: '#0F766E', c2: '#063B36', mono: 'SL', unread: 0,
    desc: '三位主持人每期请一位神秘嘉宾，猜是谁、聊什么，全程即兴。' },
  { id: '99pi', name: '99% Invisible', host: 'Roman Mars', freq: '每周二', c1: '#1D4ED8', c2: '#0C2464', mono: '99', unread: 3,
    desc: '关于设计与我们视而不见的一切：字体、井盖、停车位、声音。' },
  { id: 'rest', name: 'The Rest Is History', host: 'Goalhanger', freq: '每周两次', c1: '#B45309', c2: '#5C2B04', mono: 'RH', unread: 1,
    desc: '两位历史学者用讲故事的方式讲历史，从古埃及到二十世纪。' },
  { id: 'prag', name: 'The Pragmatic Engineer', host: 'Gergely Orosz', freq: '每周四', c1: '#0E7490', c2: '#063644', mono: 'PE', unread: 0, pinned: true,
    desc: '软件工程行业内部：招聘、绩效、技术债、大厂与小公司的取舍。' },
  { id: 'algo', name: 'Algorithms + Data Structures = Programs', host: 'Buzzsprout', freq: '每周五', c1: '#4338CA', c2: '#1E1B63', mono: 'AD', unread: 0,
    desc: '把算法讲成能听懂的故事：动态规划、图论、哈希表，以及它们在真实系统里的样子。' },
  { id: 'throw', name: 'Programming Throwdown', host: 'Patrick Wheeler', freq: '每两周', c1: '#15803D', c2: '#083A1C', mono: 'PT', unread: 0,
    desc: '两位工程师聊编程语言、工具链和工程实践，不追热点。' },
  { id: 'hidden', name: 'Hidden Brain', host: 'Shankar Vedantam', freq: '每周一', c1: '#BE123C', c2: '#5E081D', mono: 'HB', unread: 2,
    desc: '心理学与行为科学：我们的想法、偏见和决定，是怎么被看不见的力量塑造的。' },
  { id: 'speak', name: 'Speaking of Psychology', host: 'APA', freq: '每月两期', c1: '#6D28D9', c2: '#30106B', mono: 'SP', unread: 0,
    desc: '美国心理学会的访谈节目，请研究者用日常语言讲他们的发现。' },
  { id: 'daily', name: 'The Daily', host: 'The New York Times', freq: '每个工作日', c1: '#334155', c2: '#0B1220', mono: 'TD', unread: 5,
    desc: '每天一集，二十多分钟讲清楚一件正在发生的新闻。' },
  { id: 'case', name: 'Casefile True Crime', host: 'Casefile', freq: '每周三', c1: '#991B1B', c2: '#470B0B', mono: 'CF', unread: 0,
    desc: '一个案件一集，叙事克制、不渲染，配音与音效极简。' },
  { id: 'twenties', name: 'The Psychology of Your 20s', host: 'Jemma Sbeg', freq: '每周一', c1: '#DB2777', c2: '#6B0F38', mono: 'P2', unread: 1,
    desc: '二十多岁的心理：身份、关系、职业选择，以及为什么这段时间这么难。' },
  { id: 'taproot', name: 'The Taproot Podcast', host: 'Eric Kort', freq: '每周二', c1: '#4D7C0F', c2: '#1F3606', mono: 'TR', unread: 0,
    desc: '植物学与生态：为什么树会这样长、种子怎么知道该发芽。' },
];

const EPISODES = [
  { show: 'hwmym', title: 'S4E6 "Happily Ever After" — 那些被删掉的戏', date: '12月4日', ago: '2 小时前', dur: 3240, prog: 0.23, tr: true, dl: true },
  { show: 'hwmym', title: 'S4E5 "The Best Man" — 婚礼那场戏拍了十七条', date: '11月27日', ago: '上周', dur: 2880, prog: 1, tr: true, dl: false },
  { show: 'hwmym', title: 'S4E4 — 试播集里那个被换掉的角色', date: '11月20日', ago: '2 周前', dur: 3060, prog: 0, tr: true, dl: false },
  { show: '99pi', title: '第 482 集：红绿灯为什么是这三种颜色', date: '12月3日', ago: '昨天', dur: 2640, prog: 0.62, tr: true, dl: false },
  { show: '99pi', title: '第 481 集：一张地铁图的诞生', date: '11月26日', ago: '上周', dur: 2520, prog: 0, tr: true, dl: false },
  { show: 'hidden', title: '为什么我们总是记住没发生的事', date: '12月2日', ago: '3 天前', dur: 3420, prog: 0.4, tr: true, dl: true },
  { show: 'daily', title: '一场改了三十年的选举规则', date: '12月5日', ago: '5 小时前', dur: 1560, prog: 0, tr: true, dl: false },
  { show: 'daily', title: 'AI 走进小学课堂之后', date: '12月4日', ago: '昨天', dur: 1740, prog: 0, tr: false, dl: false },
  { show: 'office', title: 'S3E12 "The Grievance" — 拍完大家都笑了', date: '12月3日', ago: '昨天', dur: 3120, prog: 0, tr: true, dl: false },
  { show: 'prag', title: '第 91 期：技术面试正在变成什么', date: '12月4日', ago: '昨天', dur: 3960, prog: 0.15, tr: true, dl: false },
  { show: 'rest', title: '第 312 集：谁偷走了埃及的方尖碑', date: '12月2日', ago: '3 天前', dur: 4440, prog: 0, tr: true, dl: false },
  { show: 'twenties', title: '为什么「想清楚再开始」是个陷阱', date: '12月1日', ago: '4 天前', dur: 2700, prog: 0, tr: true, dl: false },
  { show: 'smartless', title: '第 218 集：一位不透露姓名的嘉宾', date: '12月1日', ago: '4 天前', dur: 3600, prog: 0, tr: false, dl: false },
  { show: 'algo', title: '第 64 集：为什么最短路问题这么难', date: '11月29日', ago: '6 天前', dur: 2400, prog: 0, tr: true, dl: false },
  { show: 'speak', title: '记忆可以被改写吗', date: '11月28日', ago: '上周', dur: 2100, prog: 0, tr: true, dl: false },
  { show: 'taproot', title: '第 40 集：种子怎么知道春天来了', date: '11月25日', ago: '2 周前', dur: 2280, prog: 0, tr: true, dl: false },
];

const CHAPTERS = [
  { t: 0, name: '开场：被删掉的那场戏' },
  { t: 420, name: '第一幕：排练厅里的即兴' },
  { t: 720, name: '楼梯间的两页争吵' },
  { t: 1980, name: '为什么它成了下载量最高的一集' },
  { t: 2760, name: '结尾：回到楼梯间' },
];

const TRANSCRIPT = [
  { t: 720, en: 'Welcome back to the show. Today we are talking about the moments that never made it into the script.', zh: '欢迎回来。今天我们聊聊那些从没写进剧本的瞬间。' },
  { t: 734, en: 'Every season has a few scenes that get written, rehearsed, and then cut at the last minute.', zh: '每一季都有几场戏，写好了、排练过了，最后一刻却被删掉。' },
  { t: 749, en: 'The strange thing is that the actors still remember those scenes better than the ones that aired.', zh: '奇怪的是，演员们对那些戏的记忆，比播出的那些还要深。' },
  { t: 765, en: 'When you lose a scene, you keep the feeling of it.', zh: '当你失去一场戏，你留下的是它的感觉。' },
  { t: 776, en: 'We asked the writers to bring back the pages they were most sorry to lose.', zh: '我们请编剧们把他们最舍不得扔的稿子带回来。' },
  { t: 789, en: 'One of them was a two-page argument in a stairwell that never got filmed.', zh: '其中一份是楼梯间里两页长的争吵戏，从来没拍过。' },
  { t: 803, en: 'It reads like a play. It has no jokes, and it explains everything about the characters.', zh: '它读起来像一出话剧。没有笑话，却把人物解释得清清楚楚。' },
  { t: 818, en: 'So we recorded it. Just the two of us, at a table, with a microphone between us.', zh: '所以我们把它录了下来。就我们两个人，坐在桌边，中间一支麦克风。' },
  { t: 832, en: 'And it became the most downloaded episode of the entire series.', zh: '它成了整部剧下载量最高的一集。' },
  { t: 844, en: 'Which tells you something about what people actually want from a story.', zh: '这说明了一些事：人们真正想从一个故事里得到什么。' },
  { t: 857, en: 'They do not want the polished version. They want the part that was left behind.', zh: '他们不要打磨过的版本。他们要的是被留下的那一部分。' },
  { t: 870, en: 'Let us go back to the stairwell.', zh: '我们回到那个楼梯间吧。' },
];

/* 词条：只覆盖文字稿里出现的实词；功能词走 STOP 兜底 */
const DICT = {
  welcome: ['/ˈwel.kəm/', '感叹词', ['欢迎', '不客气']],
  back: ['/bæk/', '副词', ['回来；向后', '回原处']],
  show: ['/ʃoʊ/', '名词', ['节目；演出', '展示']],
  today: ['/təˈdeɪ/', '副词', ['今天']],
  talking: ['/ˈtɔː.kɪŋ/', '动词', ['谈论；说话']],
  moments: ['/ˈmoʊ.mənts/', '名词', ['瞬间；片刻', '重要时刻']],
  never: ['/ˈnev.ər/', '副词', ['从不；从来没有']],
  made: ['/meɪd/', '动词', ['make 的过去式：做；制作', '使成为']],
  script: ['/skrɪpt/', '名词', ['剧本；脚本', '手稿']],
  every: ['/ˈev.ri/', '限定词', ['每一个']],
  season: ['/ˈsiː.zən/', '名词', ['季；（电视）季', '季节']],
  few: ['/fjuː/', '限定词', ['少数；几个']],
  scenes: ['/siːnz/', '名词', ['场景；场次']],
  written: ['/ˈrɪt.ən/', '动词', ['write 的过去分词：写', '写成']],
  rehearsed: ['/rɪˈhɜːrst/', '动词', ['排练；彩排', '预演']],
  cut: ['/kʌt/', '动词', ['删掉；剪掉', '切']],
  last: ['/læst/', '形容词', ['最后的', '上一个']],
  minute: ['/ˈmɪn.ɪt/', '名词', ['分钟', '片刻']],
  strange: ['/streɪndʒ/', '形容词', ['奇怪的；出人意料的']],
  thing: ['/θɪŋ/', '名词', ['事情；东西']],
  actors: ['/ˈæk.tərz/', '名词', ['演员']],
  still: ['/stɪl/', '副词', ['仍然；依旧']],
  remember: ['/rɪˈmem.bər/', '动词', ['记得；记住']],
  better: ['/ˈbet.ər/', '副词', ['更好地；更']],
  ones: ['/wʌnz/', '代词', ['那些（指代前面提到的人或物）']],
  aired: ['/erd/', '动词', ['播出；播放']],
  lose: ['/luːz/', '动词', ['失去；丢掉']],
  scene: ['/siːn/', '名词', ['一场戏；场景']],
  keep: ['/kiːp/', '动词', ['保留；留下', '保持']],
  feeling: ['/ˈfiː.lɪŋ/', '名词', ['感觉；感受']],
  asked: ['/æskt/', '动词', ['ask 的过去式：要求；请']],
  writers: ['/ˈraɪ.tərz/', '名词', ['编剧；作者']],
  bring: ['/brɪŋ/', '动词', ['带来；带回']],
  pages: ['/peɪdʒɪz/', '名词', ['页；稿纸']],
  most: ['/moʊst/', '副词', ['最；极其']],
  sorry: ['/ˈsɑː.ri/', '形容词', ['遗憾的；抱歉的']],
  argument: ['/ˈɑːr.gjə.mənt/', '名词', ['争吵；争论', '论点']],
  stairwell: ['/ˈster.wel/', '名词', ['楼梯间；楼梯井']],
  filmed: ['/fɪlmd/', '动词', ['拍摄；拍成影片']],
  reads: ['/riːdz/', '动词', ['读起来；阅读']],
  play: ['/pleɪ/', '名词', ['话剧；戏剧', '比赛']],
  jokes: ['/dʒoʊks/', '名词', ['笑话；玩笑']],
  explains: ['/ɪkˈspleɪnz/', '动词', ['解释；说明']],
  everything: ['/ˈev.ri.θɪŋ/', '代词', ['一切；所有事']],
  characters: ['/ˈkær.ək.tərz/', '名词', ['人物；角色', '性格']],
  recorded: ['/rɪˈkɔːr.dɪd/', '动词', ['录制；录音']],
  table: ['/ˈteɪ.bəl/', '名词', ['桌子；台面']],
  microphone: ['/ˈmaɪ.krə.foʊn/', '名词', ['麦克风；话筒']],
  between: ['/bɪˈtwiːn/', '介词', ['在……之间']],
  became: ['/bɪˈkeɪm/', '动词', ['become 的过去式：成为']],
  downloaded: ['/ˌdaʊnˈloʊ.dɪd/', '动词', ['下载']],
  episode: ['/ˈep.ɪ.soʊd/', '名词', ['（一）集；片段']],
  entire: ['/ɪnˈtaɪ.ər/', '形容词', ['整个的；全部的']],
  series: ['/ˈsɪr.iːz/', '名词', ['剧集；系列']],
  tells: ['/telz/', '动词', ['告诉；说明']],
  something: ['/ˈsʌm.θɪŋ/', '代词', ['某事；某些东西']],
  people: ['/ˈpiː.pəl/', '名词', ['人们；人']],
  actually: ['/ˈæk.tʃu.ə.li/', '副词', ['实际上；真正地']],
  want: ['/wɑːnt/', '动词', ['想要；希望']],
  story: ['/ˈstɔːr.i/', '名词', ['故事']],
  polished: ['/ˈpɑː.lɪʃt/', '形容词', ['打磨过的；精修的']],
  version: ['/ˈvɜːr.ʒən/', '名词', ['版本']],
  part: ['/pɑːrt/', '名词', ['部分；片段']],
  left: ['/left/', '动词', ['leave 的过去分词：留下；遗留']],
  behind: ['/bɪˈhaɪnd/', '副词', ['在后面；被留下']],
  go: ['/ɡoʊ/', '动词', ['去；回到']],
};

const STOP = new Set(['the', 'a', 'an', 'to', 'of', 'and', 'in', 'that', 'it', 'we', 'you', 'is', 'was', 'are', 'at', 'with', 'on', 'for', 'they', 'us', 'them', 'our', 'so', 'which', 'when', 'one', 'two', 'just', 'do', 'not', 'let', 'from', 'into', 'than', 'then', 'no', 'or', 'as', 'by']);

const NOTES = [
  { q: 'When you lose a scene, you keep the feeling of it.', zh: '当你失去一场戏，你留下的是它的感觉。', my: '这句可以做这一期的标题。写「失去」比写「删掉」更准。', ep: 'S4E6 "Happily Ever After"', at: '12:45', when: '昨天' },
  { q: 'It reads like a play. It has no jokes, and it explains everything about the characters.', zh: '它读起来像一出话剧。没有笑话，却把人物解释得清清楚楚。', my: 'read like + 名词：读起来像…… 用来描述文本气质很地道。', ep: 'S4E6 "Happily Ever After"', at: '13:23', when: '3 天前' },
  { q: 'They do not want the polished version. They want the part that was left behind.', zh: '他们不要打磨过的版本。他们要的是被留下的那一部分。', my: '', ep: 'S4E6 "Happily Ever After"', at: '14:17', when: '上周' },
];

const BOOKMARKS = [
  { q: 'Every season has a few scenes that get written, rehearsed, and then cut at the last minute.', ep: 'S4E6', at: '12:14', when: '昨天' },
  { q: 'So we recorded it. Just the two of us, at a table, with a microphone between us.', ep: 'S4E6', at: '13:38', when: '3 天前' },
  { q: 'And it became the most downloaded episode of the entire series.', ep: 'S4E6', at: '13:52', when: '上周' },
];

const VOCAB = [
  { w: 'rehearsed', p: '/rɪˈhɜːrst/', d: '排练；彩排', n: 1, due: '今天' },
  { w: 'stairwell', p: '/ˈster.wel/', d: '楼梯间；楼梯井', n: 2, due: '今天' },
  { w: 'polished', p: '/ˈpɑː.lɪʃt/', d: '打磨过的；精修的', n: 1, due: '明天' },
  { w: 'aired', p: '/erd/', d: '播出；播放', n: 1, due: '明天' },
  { w: 'microphone', p: '/ˈmaɪ.krə.foʊn/', d: '麦克风；话筒', n: 1, due: '3 天后' },
  { w: 'entire', p: '/ɪnˈtaɪ.ər/', d: '整个的；全部的', n: 1, due: '3 天后' },
  { w: 'argument', p: '/ˈɑːr.gjə.mənt/', d: '争吵；争论', n: 1, due: '5 天后' },
];

const STATIONS = [
  { id: 'bbc', name: 'BBC World Service', city: '伦敦', freq: 'DAB · 网络', cat: 'news', fav: true, c1: '#B91C1C', c2: '#5A0B0B', mono: 'BBC',
    desc: '英国广播公司国际频道，24 小时全球新闻与纪实节目。',
    sched: [['05:00', 'The Newsroom'], ['06:00', 'Global News'], ['07:00', 'World Business Report'], ['08:00', 'The Documentary'], ['09:00', 'Newshour'], ['10:00', 'The Big Debate'], ['11:00', 'Global News']] },
  { id: 'npr', name: 'NPR News', city: '华盛顿', freq: '90.5 FM · 网络', cat: 'news', fav: true, c1: '#1D4ED8', c2: '#0C2464', mono: 'NPR',
    desc: '美国国家公共电台的新闻与访谈，全天滚动播出。',
    sched: [['05:00', 'Morning Edition'], ['06:00', 'Morning Edition'], ['07:00', 'All Things Considered'], ['08:00', 'All Things Considered'], ['09:00', 'Here & Now'], ['10:00', 'On Point'], ['11:00', 'Fresh Air']] },
  { id: 'kexp', name: 'KEXP 90.3', city: '西雅图', freq: '90.3 FM', cat: 'music', fav: true, c1: '#0F766E', c2: '#063B36', mono: 'KEX',
    desc: '西雅图独立音乐电台，DJ 手工选曲，不播广告。',
    sched: [['05:00', 'Early Birds'], ['06:00', 'Drive Time'], ['07:00', 'Drive Time'], ['08:00', 'Drive Time'], ['09:00', 'Sound Opinions'], ['10:00', 'Late Night'], ['11:00', 'Electronic Highway']] },
  { id: 'm24', name: 'Monocle 24', city: '伦敦', freq: 'DAB · 网络', cat: 'talk', fav: false, c1: '#334155', c2: '#0B1220', mono: 'M24',
    desc: '《Monocle》杂志的电台：设计、城市、全球事务的深度访谈。',
    sched: [['05:00', 'The Briefing'], ['06:00', 'The Globalist'], ['07:00', 'The Globalist'], ['08:00', 'Midori House'], ['09:00', 'The Entrepreneurs'], ['10:00', 'Monocle on Design'], ['11:00', 'The Stack']] },
  { id: 'abc', name: 'ABC Radio National', city: '悉尼', freq: '576 AM · 网络', cat: 'talk', fav: false, c1: '#B45309', c2: '#5C2B04', mono: 'ABC',
    desc: '澳大利亚广播公司国家电台，谈话、纪实与长篇访谈。',
    sched: [['05:00', 'AM'], ['06:00', 'AM'], ['07:00', 'Late Night Live'], ['08:00', 'Late Night Live'], ['09:00', 'The World Today'], ['10:00', 'RN Drive'], ['11:00', 'Big Ideas']] },
  { id: 'fip', name: 'FIP', city: '巴黎', freq: '105.1 FM · 网络', cat: 'music', fav: false, c1: '#7C3AED', c2: '#2E1065', mono: 'FIP',
    desc: '法国电台的音乐频道，跨风格混播，几乎不重复。',
    sched: [['05:00', 'Fip autour du monde'], ['06:00', 'Fip autour du monde'], ['07:00', 'Fip après-midi'], ['08:00', 'Fip après-midi'], ['09:00', 'Fip jazz'], ['10:00', 'Fip groove'], ['11:00', 'Fip rock']] },
];

const MODES = [
  { id: 'focus', name: '专注', desc: '只留播放页与文字稿，通知静音，屏幕常亮。', ic: 'i-book', tags: ['隐藏封面动效', '屏幕常亮', '自动下一集 关'], on: true },
  { id: 'commute', name: '通勤', desc: '大控件、单手可达，自动跳过片头片尾。', ic: 'i-headphones', tags: ['跳过片头 30″', '大进度条', '蓝牙键映射'], on: false },
  { id: 'sleep', name: '睡眠', desc: '音量渐弱、定时停止，界面降到最暗。', ic: 'i-moon', tags: ['30 分钟后停', '渐弱 60″', '屏幕关闭'], on: false },
  { id: 'read', name: '朗读', desc: '把文字稿当书读：逐句高亮，译文点按显示。', ic: 'i-eye', tags: ['译文 点按', '字号 +2', '自动滚动'], on: false },
];

const WEEK = [
  { d: '一', v: 0.35 }, { d: '二', v: 0.6 }, { d: '三', v: 0.85 }, { d: '四', v: 0.4 },
  { d: '五', v: 1 }, { d: '六', v: 0.7 }, { d: '日', v: 0.25 },
];

const YEAR = [
  { m: '12 月', v: '3 小时 12 分', l: '最爱节目 <b>How We Made Your Mother</b>，最常在 <b>晚上 10 点</b> 收听。' },
  { m: '11 月', v: '11 小时 40 分', l: '听完 <b>14 集</b>，最长的一次是 <b>99% Invisible</b> 的第 481 集。' },
  { m: '10 月', v: '9 小时 05 分', l: '新增订阅 <b>3 个</b>，最常在 <b>通勤路上</b> 收听。' },
];

const SETTINGS = [
  { id: 'play', name: '播放', ic: 'i-play', val: '1.0× · 睡眠 关' },
  { id: 'text', name: '文字稿与字幕', ic: 'i-book', val: '双语并排 · 衬线' },
  { id: 'look', name: '外观', ic: 'i-sun', val: '跟随系统' },
  { id: 'subs', name: '订阅与 RSS', ic: 'i-link', val: '14 个节目' },
  { id: 'dl', name: '下载与存储', ic: 'i-download', val: '已用 1.2 GB' },
  { id: 'ai', name: 'AI 接口', ic: 'i-spark', val: '已配置' },
  { id: 'plug', name: '插件', ic: 'i-plug', val: '3 个已启用' },
  { id: 'data', name: '数据管理', ic: 'i-db', val: '自动备份 开' },
  { id: 'about', name: '关于', ic: 'i-info', val: '1.2.0' },
];

window.MYT_DATA = { SHOWS, EPISODES, CHAPTERS, TRANSCRIPT, DICT, STOP, NOTES, BOOKMARKS, VOCAB, STATIONS, MODES, WEEK, YEAR, SETTINGS };
