// Static site builder — 和装本 · bilingual (zh/ja) edition.
import fs from 'node:fs';
import path from 'node:path';

const zhData = JSON.parse(fs.readFileSync('data/yokai.json', 'utf8'));
const jaData = JSON.parse(fs.readFileSync('data/yokai-ja.json', 'utf8'));

const SITE_URL = 'https://magatamastudio.github.io/AyakashiZukan';

/* furigana dictionary: book titles and hard proper nouns, longest key first */
const FURIGANA = JSON.parse(fs.readFileSync('data/furigana.json', 'utf8'));
const FURIGANA_KEYS = Object.keys(FURIGANA);

/* slugs referenced by relations but no longer published under that name */
const SLUG_ALIAS = {
  'ibuta-seoi-nekojishi': 'manhole-seoi-neko-inoshishi'
};

/* ---------------------------------------------------------------- helpers */
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const hasImg = (slug, size) => fs.existsSync(path.join('assets/img/yokai', slug + (size || '') + '.webp'));
const img = (slug, size) => 'assets/img/yokai/' + slug + (size || '') + '.webp';
const hasCJK = (s) => /[\u3400-\u9fff]/.test(s || '');

/* annotate prose: wrap dictionary hits in ruby, leaving tags untouched */
const FURIGANA_RE = new RegExp(
  '(' + FURIGANA_KEYS.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')',
  'g'
);

function annotate(text) {
  if (!text) return '';
  const safe = esc(text);

  // split on tags so we never land inside markup, then scan each text run
  // left to right, preferring the longest dictionary key at each position
  return safe
    .split(/(<[^>]+>)/)
    .map((chunk) => {
      if (chunk.startsWith('<')) return chunk;

      let out = '';
      let i = 0;
      while (i < chunk.length) {
        let matched = '';
        for (const key of FURIGANA_KEYS) {
          if (key.length <= matched.length) continue;
          if (chunk.startsWith(key, i)) matched = key;
        }
        if (matched) {
          out += `<ruby class="rb">${matched}<rt>${esc(FURIGANA[matched])}</rt></ruby>`;
          i += matched.length;
        } else {
          out += chunk[i];
          i += 1;
        }
      }
      return out;
    })
    .join('');
}

/* whole-word furigana; the data only carries a reading for the full name,
   so the ruby sits over the word rather than over each character */
function ruby(name, kana) {
  const nm = String(name || '');
  const kn = String(kana || '');
  if (!nm || !kn) return esc(nm);
  if (!hasCJK(nm)) return esc(nm);
  return `<ruby class="rb">${esc(nm)}<rt>${esc(kn)}</rt></ruby>`;
}

/* titles: identical Chinese/Japanese names share one ruby node, no duplicate line */
function PT(zhName, jaName, kana) {
  const zh = esc(zhName);
  const ja = ruby(jaName, kana);
  if (String(zhName) === String(jaName)) {
    return `<span data-l="both" lang="ja">${ja}</span>`;
  }
  return `<span data-l="zh" lang="zh-CN">${zh}</span><span data-l="ja" lang="ja">${ja}</span>`;
}

/* bilingual helpers — lang attributes keep screen readers on the right voice */
const P = (zh, ja) => (String(zh) === String(ja)
  ? `<span data-l="both" lang="ja">${zh}</span>`
  : `<span data-l="zh" lang="zh-CN">${zh}</span><span data-l="ja" lang="ja">${ja}</span>`);
const PB = (tag, zh, ja, cls) =>
  `<${tag}${cls ? ` class="${cls}"` : ''} data-l="zh" lang="zh-CN">${zh}</${tag}><${tag}${cls ? ` class="${cls}"` : ''} data-l="ja" lang="ja">${ja}</${tag}>`;

const KANJI_NUM = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function kanjiNumber(n) {
  if (n <= 0) return KANJI_NUM[0];
  if (n < 10) return KANJI_NUM[n];
  if (n < 20) return '十' + (n % 10 ? KANJI_NUM[n % 10] : '');
  if (n < 100) {
    const t = Math.floor(n / 10), o = n % 10;
    return KANJI_NUM[t] + '十' + (o ? KANJI_NUM[o] : '');
  }
  const h = Math.floor(n / 100), rest = n % 100;
  let out = (h === 1 ? '' : KANJI_NUM[h]) + '百';
  if (rest === 0) return out;
  if (rest < 10) return out + KANJI_NUM[rest];
  if (rest < 20) return out + '十' + (rest % 10 ? KANJI_NUM[rest % 10] : '');
  return out + KANJI_NUM[Math.floor(rest / 10)] + '十' + (rest % 10 ? KANJI_NUM[rest % 10] : '');
}

function leadOf(text, limit = 96) {
  if (!text) return '';
  if (text.length <= limit) return text;
  const slice = text.slice(0, limit);
  const cut = Math.max(slice.lastIndexOf('。'), slice.lastIndexOf('；'), slice.lastIndexOf('！'), slice.lastIndexOf('．'));
  if (cut > limit * 0.45) return text.slice(0, cut + 1);
  return slice.replace(/[，、]$/, '') + '……';
}

const KANA_ROWS = [  ['a', 'あいうえおぁぃぅぇぉ'],
  ['ka', 'かきくけこがぎぐげござじずぜぞ'],
  ['sa', 'さしすせそ'],
  ['ta', 'たちつてとだぢづでどっ'],
  ['na', 'なにぬねの'],
  ['ha', 'はひふへほばびぶべぼぱぴぷぺぽ'],
  ['ma', 'まみむめも'],
  ['ya', 'やゆよゃゅょ'],
  ['ra', 'らりるれろ'],
  ['wa', 'わをんゎゐゑ']
];
const kanaRow = (kana) => {
  const first = (kana || '').charAt(0);
  for (const [row, chars] of KANA_ROWS) if (chars.includes(first)) return row;
  return 'other';
};

/* kana -> romaji (Hepburn-ish) for search only */
const TABLE = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゎ: 'wa',
  ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o',
  カ: 'ka', キ: 'ki', ク: 'ku', ケ: 'ke', コ: 'ko',
  ガ: 'ga', ギ: 'gi', グ: 'gu', ゲ: 'ge', ゴ: 'go',
  サ: 'sa', シ: 'shi', ス: 'su', セ: 'se', ソ: 'so',
  ザ: 'za', ジ: 'ji', ズ: 'zu', ゼ: 'ze', ゾ: 'zo',
  タ: 'ta', チ: 'chi', ツ: 'tsu', テ: 'te', ト: 'to',
  ダ: 'da', ヂ: 'ji', ヅ: 'zu', デ: 'de', ド: 'do',
  ナ: 'na', ニ: 'ni', ヌ: 'nu', ネ: 'ne', ノ: 'no',
  ハ: 'ha', ヒ: 'hi', フ: 'fu', ヘ: 'he', ホ: 'ho',
  バ: 'ba', ビ: 'bi', ブ: 'bu', ベ: 'be', ボ: 'bo',
  パ: 'pa', ピ: 'pi', プ: 'pu', ペ: 'pe', ポ: 'po',
  マ: 'ma', ミ: 'mi', ム: 'mu', メ: 'me', モ: 'mo',
  ヤ: 'ya', ユ: 'yu', ヨ: 'yo', ラ: 'ra', リ: 'ri', ル: 'ru', レ: 're', ロ: 'ro',
  ワ: 'wa', ヲ: 'o', ン: 'n', ヴ: 'vu',
  ァ: 'a', ィ: 'i', ゥ: 'u', ェ: 'e', ォ: 'o', ャ: 'ya', ュ: 'yu', ョ: 'yo', ヮ: 'wa'
};

/* two-kana combinations (拗音), hiragana and katakana */
const COMBO = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo', ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho', じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', ぢゃ: 'ja', ぢゅ: 'ju', ぢょ: 'jo',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo', ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo', ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo', りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  キャ: 'kya', キュ: 'kyu', キョ: 'kyo', ギャ: 'gya', ギュ: 'gyu', ギョ: 'gyo',
  シャ: 'sha', シュ: 'shu', ショ: 'sho', ジャ: 'ja', ジュ: 'ju', ジョ: 'jo',
  チャ: 'cha', チュ: 'chu', チョ: 'cho', ニャ: 'nya', ニュ: 'nyu', ニョ: 'nyo',
  ヒャ: 'hya', ヒュ: 'hyu', ヒョ: 'hyo', ビャ: 'bya', ビュ: 'byu', ビョ: 'byo',
  ピャ: 'pya', ピュ: 'pyu', ピョ: 'pyo', ミャ: 'mya', ミュ: 'myu', ミョ: 'myo',
  リャ: 'rya', リュ: 'ryu', リョ: 'ryo', ファ: 'fa', フィ: 'fi', フェ: 'fe', フォ: 'fo',
  ティ: 'ti', ディ: 'di', デュ: 'dyu', ウィ: 'wi', ウェ: 'we', ウォ: 'wo', シェ: 'she', ジェ: 'je', チェ: 'che'
};

const VOWEL = { a: 'a', i: 'i', u: 'u', e: 'e', o: 'o' };

function toRomaji(kana) {
  if (!kana) return '';
  const chars = [...kana];
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const pair = chars[i] + (chars[i + 1] || '');
    if (COMBO[pair]) {
      out += COMBO[pair];
      i++;
      continue;
    }
    const c = chars[i];
    if (c === 'っ' || c === 'ッ') {
      const n = chars[i + 1];
      const nextRomaji = n ? (COMBO[n + (chars[i + 2] || '')] || TABLE[n] || '') : '';
      out += nextRomaji.charAt(0);
      continue;
    }
    if (c === 'ー' || c === '−' || c === '—') {
      const last = out.slice(-1);
      out += VOWEL[last] || '';
      continue;
    }
    if (c === 'ん' || c === 'ン') {
      out += 'n';
      continue;
    }
    out += TABLE[c] || '';
  }
  return out;
}

/* relaxed spelling so "ozato", "yukionna", "sutendoji" also match */
function relaxRomaji(romaji) {
  return (romaji || '')
    .replace(/ou/g, 'o')
    .replace(/oo/g, 'o')
    .replace(/uu/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/ii/g, 'i');
}

/* ------------------------------------------------------------------- meta */
const CATS = [
  { slug: 'yurei', zh: '幽灵亡魂', ja: '霊・亡霊', jp: 'れい・もうれい', descZh: '亡者未散之念，与夜色一同徘徊的形影。', descJa: '亡者の残した念が、夜とともにさまよう姿。' },
  { slug: 'kazoku', zh: '家宅精怪', ja: '住居・器物', jp: 'じゅうきょ・きぶつ', descZh: '住在屋檐与库房里的东西，与你共用一室。', descJa: '軒や蔵に住みつき、同じ屋根の下で暮らすもの。' },
  { slug: 'doubutsu', zh: '动物成精', ja: '動物変化', jp: 'どうぶつへんげ', descZh: '狐、狸、猫、蛇，修炼日久便有了人形。', descJa: '狐、狸、猫、蛇。年を経て人のかたちを得る。' },
  { slug: 'hanjin', zh: '半人半妖', ja: '人妖・半人半妖', jp: 'にんよう・はんにんはんよう', descZh: '一脚踏在人世，一脚踏在异界的生灵。', descJa: '片足は人の世に、片足は異界に。' },
  { slug: 'toushou', zh: '统称', ja: '総称・汎称', jp: 'そうしょう・はんしょう', descZh: '一族之名，囊括了无数无名的同类。', descJa: '一族の名。無数の名もなき同类を包む。' },
  { slug: 'mizuchi', zh: '水怪', ja: '水の怪', jp: 'みずのけ', descZh: '河、海、湖沼深处，水面下不肯出声的东西。', descJa: '川、海、沼の底。水面下で声を上げぬもの。' },
  { slug: 'sanyou', zh: '山林精怪', ja: '山野の怪', jp: 'さんやのけ', descZh: '山道、杉林、峠口，迷路多半不是偶然。', descJa: '山道、杉林、峠。道に迷うのは、たいてい偶然ではない。' },
  { slug: 'shinrei', zh: '神灵', ja: '神霊・神格', jp: 'しんれい・しんかく', descZh: '受祀者与堕神，一线之隔的威严。', descJa: '祀られる者と堕ちた神。紙一重の威。' },
  { slug: 'shizen', zh: '自然之灵', ja: '自然現象・自然霊', jp: 'しぜんげんしょう・しぜんれい', descZh: '风、火、雷、雾，现象本身生出的意志。', descJa: '風、火、雷、霧。現象そのものに宿った意志。' },
  { slug: 'tsukumogami', zh: '付丧神与骸骨', ja: '付喪神・骸怪', jp: 'つくもがみ・がいかい', descZh: '年久成精的器物，与不肯安息的骨骸。', descJa: '年を経た器物と、眠らぬ骸。' },
  { slug: 'oni', zh: '鬼与巨怪', ja: '鬼・巨怪', jp: 'おに・きょかい', descZh: '力量本身成形的存在，凡人难以抵挡。', descJa: '力そのものが形を得たもの。人に抗えぬ。' },
  { slug: 'tenpou', zh: '天象灾异', ja: '天候・災異', jp: 'てんこう・さいい', descZh: '天时的异变，被读作凶兆与神意。', descJa: '天の異変。凶兆とも神意とも読まれた。' }
];

const GENRES = [
  { slug: 'traditional', zh: '传统妖怪', ja: '伝統妖怪', jp: 'でんとうようかい', descZh: '见于古籍、民话与地方传承的古典妖怪。', descJa: '古典や民話、土地の伝承に現れる妖怪。' },
  { slug: 'kami', zh: '诸神', ja: '神々', jp: 'かみがみ', descZh: '神社所祀之神，以及神话谱系中的神格。', descJa: '社に祀られる神と、神話の系譜にある神格。' },
  { slug: 'modern', zh: '现代怪异', ja: '現代怪異', jp: 'げんだいかいい', descZh: '都市传说与近现代口耳相传的新怪谈。', descJa: '都市伝説と、近現代に語り継がれた新しい怪異。' },
  { slug: 'daily', zh: '日常妖怪', ja: '日刊妖怪', jp: 'にっかんようかい', descZh: '从日常缝隙里长出来的小小异象。', descJa: '日常の隙間から生えた、小さな異象。' }
];

const RARITY = {
  '常见': { key: 'common', zh: '常见', ja: 'ありふれた', descZh: '到处都有，大多数人至少听过一次。', descJa: 'どこにでもいる。一度は名を聞いたことがある。' },
  '少见': { key: 'uncommon', zh: '少见', ja: '珍しい', descZh: '得碰点运气，或者倒点霉。', descJa: '少しの縁か、少しの不運が要る。' },
  '稀有': { key: 'rare', zh: '稀有', ja: '稀', descZh: '记载很少，只在特定地方和文献里出现。', descJa: '記録はわずか。限られた土地と書物にのみ現れる。' },
  '名妖': { key: 'epic', zh: '名妖', ja: '名妖', descZh: '名字很出名，绘卷和舞台上的常客。', descJa: '名は広く知られ、絵巻や舞台の常連である。' },
  '传说': { key: 'legendary', zh: '传说', ja: '伝説', descZh: '能撼动一方的存在，故事里往往是主角。', descJa: '一方を揺るがす存在。物語の主役となる。' },
  '神格': { key: 'divine', zh: '神格', ja: '神格', descZh: '受人祭祀和敬畏，已经不算妖怪了。', descJa: '祀られ畏れられ、もはや妖怪の外にある。' }
};

const catByZh = new Map(CATS.map((c) => [c.zh, c]));
const catByJa = new Map(CATS.map((c) => [c.ja, c]));
const genreByZh = new Map(GENRES.map((g) => [g.zh, g]));
const genreByJa = new Map(GENRES.map((g) => [g.ja, g]));

const records = zhData.map((r, i) => {
  const j = jaData[r.slug] || {};
  const t = j.traits || {};
  const first = (a) => (Array.isArray(a) && a.length ? a[0] : '');
  const jaGenreName = first(t['妖怪タイプ']) || j.genre || '';
  const jaCatName = first(t['カテゴリ']) || j.category || '';
  const cat = catByZh.get(r.info.category[0]) || catByJa.get(jaCatName) || null;
  const genre = genreByZh.get(r.info.type[0]) || genreByJa.get(jaGenreName) || null;

  return {
    slug: r.slug,
    idx: i,
    cat,
    genre,
    rarity: RARITY[r.info.rarity[0]] || null,
    row: kanaRow(r.kana),
    romaji: toRomaji(r.kana),
    romajiAlt: relaxRomaji(toRomaji(r.kana)),
    similar: (r.similar || []).map((s) => SLUG_ALIAS[s] || s),
    opposite: (r.opposite || []).map((s) => SLUG_ALIAS[s] || s),
    spread: i % 12 === 5,
    image: r.image,
    published: r.published,
    updated: r.updated,
    zh: {
      name: hasCJK(r.name) ? r.name : r.nameJa,
      kana: r.kana,
      region: r.region,
      description: r.description,
      folklore: r.folklore,
      detail: r.detail,
      info: r.info
    },
    ja: {
      name: j.name || r.nameJa,
      kana: j.kana || r.kana,
      region: j.region || r.region,
      description: j.description || r.description,
      folklore: j.folklore || r.folklore,
      detail: j.detail || r.detail,
      info: {
        personality: t['性格'] || r.info.personality,
        chemistry: t['相性'] || r.info.chemistry,
        ability: t['能力・特技'] || r.info.ability,
        weakness: t['弱点'] || r.info.weakness,
        habitat: t['生息地'] || r.info.habitat
      }
    }
  };
});

const bySlug = new Map(records.map((r) => [r.slug, r]));

const catCount = (slug) => records.filter((r) => r.cat && r.cat.slug === slug).length;
const genreCount = (slug) => records.filter((r) => r.genre && r.genre.slug === slug).length;
const rowCount = (row) => records.filter((r) => r.row === row).length;

const totalChars = (records.reduce((a, r) => a + r.zh.description.length + r.zh.folklore.length + r.zh.detail.length, 0) / 10000).toFixed(1);

const featured = records[Math.floor(Date.now() / 86400000) % records.length];
const HERO_SLUGS = ['shuten-doji', 'tengu', 'nue', 'tamamo-no-mae', 'yuki-onna'];
const hero = bySlug.get(HERO_SLUGS.find((s) => bySlug.has(s))) || records[0];
const stripPicks = Array.from({ length: 6 }, (_, i) => records[(i * 97 + 23) % records.length]);

/* ----------------------------------------------------------------- layout */
function page({ titleZh, titleJa, descZh, descJa, base, body, active = '', jsonld = '', preload = '', pathName = '' }) {
  const tz = titleZh ? `${titleZh}｜妖怪図鑑` : '妖怪図鑑｜日本妖怪图鉴';
  const tj = titleJa ? `${titleJa}｜妖怪図鑑` : '妖怪図鑑｜日本妖怪図鑑';
  const canonical = SITE_URL + '/' + pathName;
  return `<!DOCTYPE html>
<html lang="zh-CN" data-lang="zh" data-theme="light" data-title-zh="${esc(tz)}" data-title-ja="${esc(tj)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(tz)}</title>
<meta name="description" content="${esc(descZh)}" data-desc-ja="${esc(descJa)}">
<link rel="canonical" href="${canonical}">
<meta name="theme-color" content="#f2ecdf">
<meta property="og:title" content="${esc(tz)}" data-og-zh="${esc(tz)}" data-og-ja="${esc(tj)}">
<meta property="og:description" content="${esc(descZh)}" data-og-zh="${esc(descZh)}" data-og-ja="${esc(descJa)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="AyakashiZukan">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE_URL}/assets/img/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@400;700;800&family=Noto+Serif+SC:wght@300;400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}assets/css/base.css">
<link rel="stylesheet" href="${base}assets/css/pages.css">
${preload}
<script>window.__BASE__=${JSON.stringify(base)};</script>
<script src="${base}assets/js/app.js" defer></script>
${jsonld ? `<script type="application/ld+json">${jsonld}</script>` : ''}
</head>
<body>
<a class="skip-link" href="#main">${P('跳到正文', '本文へ')}</a>
${masthead(base, active)}
<main id="main">
${body}
</main>
${colophon(base)}
${drawer(base)}
${searchOverlay()}
</body>
</html>`;
}

function langSwitch() {
  return `<div class="lang-switch" role="group" aria-label="言語 / 语言">
      <button type="button" data-lang-btn="zh" aria-pressed="true" title="简体中文">中</button>
      <button type="button" data-lang-btn="ja" aria-pressed="false" title="日本語">日</button>
    </div>`;
}

function masthead(base, active) {
  const nav = [
    { href: base + 'yokai/', zh: '图版', ja: '図版', key: 'zukan' },
    { href: base + 'yokai/?view=index', zh: '索引', ja: '索引', key: 'index' },
    { href: base + 'index.html#rui', zh: '十二类', ja: '十二類', key: 'rui' },
    { href: base + 'about/', zh: '凡例', ja: '凡例', key: 'about' }
  ];
  return `<header class="masthead">
  <div class="sheet masthead__inner">
    <a class="wordmark" href="${base}index.html" aria-label="妖怪図鑑">
      <span class="seal" aria-hidden="true">妖</span>
      <span class="wordmark__ja">妖怪図鑑</span>
      <span class="wordmark__en">Ayakashi Zukan</span>
    </a>
    <nav class="masthead__nav" aria-label="主导航">
      ${nav.map((i) => `<a href="${i.href}"${active === i.key ? ' aria-current="page"' : ''}>${P(i.zh, i.ja)}</a>`).join('\n      ')}
    </nav>
    <div class="masthead__tools">
      ${langSwitch()}
      <button class="tool-btn" type="button" data-search-open aria-label="搜索 / 検索">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5" stroke-linecap="round"/></svg>
      </button>
      <button class="tool-btn" type="button" data-theme-toggle aria-label="主题 / テーマ"></button>
      <button class="tool-btn menu-btn" type="button" data-drawer-open aria-label="菜单 / メニュー">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M3.5 7h17M3.5 12h17M3.5 17h11" stroke-linecap="round"/></svg>
      </button>
    </div>
  </div>
</header>`;
}

function colophon(base) {
  return `<footer class="colophon">
  <div class="sheet">
    <div class="colophon__inner">
      <div>
        <div class="colophon__title">妖怪図鑑</div>
        <p class="colophon__note">${P(
          `收了 ${records.length} 体妖怪，分十二类、四系。慢慢看。`,
          `${records.length} 体を収め、十二類・四系に分かつ。検索と閑覧のための一冊。`
        )}</p>
      </div>
      <nav class="colophon__nav" aria-label="页脚">
        <a href="${base}yokai/">${P('图版', '図版')}</a>
        <a href="${base}yokai/?view=index">${P('索引', '索引')}</a>
        <a href="${base}index.html#rui">${P('十二类', '十二類')}</a>
        <a href="${base}about/">${P('凡例', '凡例')}</a>
      </nav>
    </div>
    <div class="colophon__foot">
      <span>© <span data-year>2026</span> AyakashiZukan</span>
      <span>${P('一个用来看妖怪的小站', '妖怪を眺めるための小さな頁')}</span>
    </div>
  </div>
</footer>`;
}

function drawer(base) {
  const nav = [
    { href: base + 'index.html', zh: '表纸', ja: '表紙' },
    { href: base + 'yokai/', zh: '图版', ja: '図版' },
    { href: base + 'yokai/?view=index', zh: '索引', ja: '索引' },
    { href: base + 'index.html#rui', zh: '十二类', ja: '十二類' },
    { href: base + 'about/', zh: '凡例', ja: '凡例' }
  ];
  return `<div class="drawer" aria-hidden="true">
  <div class="drawer__panel" role="dialog" aria-label="菜单">
    <button class="drawer__close" type="button" data-drawer-close aria-label="关闭">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round"/></svg>
    </button>
    ${nav.map((i) => `<a class="drawer__link" href="${i.href}">${P(i.zh, i.ja)}</a>`).join('\n    ')}
  </div>
</div>`;
}

function searchOverlay() {
  return `<div class="search-overlay" aria-hidden="true" role="dialog" aria-modal="true" aria-label="検索">
  <div class="search-panel">
    <div class="search-panel__head">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5" stroke-linecap="round"/></svg>
      <input type="search" placeholder="名・かな・類で引く" aria-label="検索" autocomplete="off" spellcheck="false" data-ph-zh="搜妖怪：中文名、日文原名、假名或罗马字" data-ph-ja="名・かな・ローマ字で引く">
      <span class="kbd">ESC</span>
    </div>
    <div class="search-list"></div>
    <div class="search-foot">
      <span>${P('↑ ↓ 选择', '↑ ↓ 選択')}</span>
      <span>${P('Enter 打开', 'Enter 開く')}</span>
      <span>Ctrl / ⌘ + K</span>
    </div>
  </div>
</div>`;
}

/* ------------------------------------------------------------------ parts */
function plate(rec, base, opts = {}) {
  const size = opts.size === undefined ? '-sm' : opts.size;
  const big = hasImg(rec.slug, '-lg') ? '-lg' : '';
  const src = opts.wide ? img(rec.slug, big) : img(rec.slug, size);
  return `<a class="plate" href="${base}yokai/${rec.slug}/">
    <span class="plate__frame">${hasImg(rec.slug, size)
      ? `<img src="${base}${src}" alt="${esc(rec.zh.name)}" loading="lazy" decoding="async" width="640" height="640">`
      : `<img src="${base}assets/img/placeholder.svg" alt="" loading="lazy" width="640" height="640">`}</span>
    <span class="plate__caption">
      <span class="plate__no">${String(rec.idx + 1).padStart(3, '0')}</span>
      <span>${PT(rec.zh.name, rec.ja.name, rec.ja.kana)}</span>
      ${rec.zh.name === rec.ja.name ? '' : `<span class="plate__ruby-alt" data-l="zh">${ruby(rec.ja.name, rec.ja.kana)}</span>`}
    </span>
  </a>`;
}

function item(rec, base) {
  const catZh = rec.cat ? rec.cat.zh : '未分类';
  const catJa = rec.cat ? rec.cat.ja : '未分類';
  const catSlug = rec.cat ? rec.cat.slug : 'other';
  const genSlug = rec.genre ? rec.genre.slug : 'other';
  const searchStr = [rec.zh.name, rec.ja.name, rec.zh.kana, rec.ja.kana, rec.romaji, rec.romajiAlt, catZh, catJa,
    rec.genre ? rec.genre.zh : '', rec.genre ? rec.genre.ja : ''].join(' ').toLowerCase();
  const thumb = `src="${base}${hasImg(rec.slug, '-sm') ? img(rec.slug, '-sm') : 'assets/img/placeholder.svg'}" alt="" loading="lazy" decoding="async" width="320" height="320"`;
  const bigSrc = hasImg(rec.slug, '-lg') ? img(rec.slug, '-lg') : img(rec.slug);

  const spreadBlock = rec.spread ? `
  <span class="spread-pages">
    <span class="spread-page spread-page--left">
      <span class="spread-meta">
        <span>${P('图版', '図版')}　${String(rec.idx + 1).padStart(3, '0')}</span>
        <span>${P(catZh, catJa)}</span>
      </span>
      <span class="spread-name">${P(esc(rec.zh.name), esc(rec.ja.name))}</span>
      <span class="spread-kana">${esc(rec.ja.kana)}</span>
      <span class="spread-lead">${P(esc(leadOf(rec.zh.description, 110)), esc(leadOf(rec.ja.description, 90)))}</span>
      <span class="spread-go">${P('读这一叶 →', 'この一葉を読む →')}</span>
      <span class="spread-folio">${kanjiNumber(rec.idx + 1)}</span>
    </span>
    <span class="spread-page spread-page--right">
      <img src="${base}${bigSrc}" alt="${esc(rec.zh.name)}" loading="lazy" decoding="async" width="1280" height="1280">
      <span class="spread-folio">${kanjiNumber(rec.idx + 2)}</span>
    </span>
  </span>` : '';

  return `<a class="item${rec.spread ? ' item--spread' : ''}" href="${base}yokai/${rec.slug}/"
  data-cat="${catSlug}" data-genre="${genSlug}" data-row="${rec.row}"
  data-rarity="${rec.rarity ? rec.rarity.key : ''}"
  data-name="${esc(rec.zh.name)}" data-name-ja="${esc(rec.ja.name)}" data-date="${esc(rec.updated || rec.published || '')}"
  data-search="${esc(searchStr)}">
  <span class="item__no">${String(rec.idx + 1).padStart(3, '0')}</span>
  <span class="item__plate"><img class="item__img" ${thumb}></span>
  <span class="item__name">${P(esc(rec.zh.name), ruby(rec.ja.name, rec.ja.kana))}</span>
  <span class="item__kana">${P(rec.zh.name === rec.ja.name ? esc(rec.ja.kana) : ruby(rec.ja.name, rec.ja.kana), '')}</span>
  <span class="item__leader"></span>
  <span class="item__cat">${P(catZh, catJa)}</span>
  ${spreadBlock}
</a>`;
}

/* ------------------------------------------------------------------- home */
const homeBody = `
<section class="cover">
  <div class="sheet">
    <div class="cover__inner">
      <div class="cover__type">
        <h1 class="cover__title">妖怪図鑑</h1>
        <p class="cover__sub">${P('にほんの あやかしを ひらく<br><strong>五七五体</strong>　十二类　四系',
          'にほんの　あやかしを　ひらく<br><strong>五七五体</strong>　十二類　四系')}</p>
      </div>
      <div class="cover__plate">
        ${plate(hero, '', { size: '' })}
      </div>
    </div>
    <div class="cover__lead">
      ${PB('p', '从北海道的雪原到冲绳的海边，日本各地都住着妖怪。这本图鉴收了 575 体，按类别和系谱编排，每一体一页：图版、传说、性格与弱点。随手翻翻，或者按名字查都行。',
        '北海道の雪原から沖縄の浜辺まで、五百余体の妖怪が列島の暗がりに棲んでいる。この一冊は類と系で編み、姿と伝承と気性を一葉ずつ収めた。', '')}
      <a class="link-rule" href="yokai/">${P('開く', '開く')}</a>
    </div>
  </div>
</section>

<section class="toc" id="mokuji">
  <div class="sheet">
    <div class="toc__head">
      <h2 class="toc__title">${P('目次', '目次')}</h2>
      <span class="micro">Contents</span>
    </div>
    <div class="toc__list">
      <a class="toc__row" href="yokai/">
        <span class="toc__no">一</span>
        <span>
          <span class="toc__label">${P('图版', '図版')}</span>
          <span class="toc__desc">${P('575 体，按编号排列。点开就是一张图加三段解说。每隔十二页有一张跨页大图。',
            '575 体、図版番号順に並ぶ。十二葉ごとに袋綴じの見開きを挟む。')}</span>
        </span>
        <span class="toc__go">PLATES　${records.length}</span>
      </a>
      <a class="toc__row" href="yokai/?view=index">
        <span class="toc__no">二</span>
        <span>
          <span class="toc__label">${P('索引', '索引')}</span>
          <span class="toc__desc">${P('按名字排列，带假名和类别。可以按五十音、类别、系谱、稀有度筛选。',
            '文字の条目に並べ、かなと類を添える。五十音・類・系・希少度で引ける。')}</span>
        </span>
        <span class="toc__go">INDEX</span>
      </a>
      <a class="toc__row" href="index.html#rui">
        <span class="toc__no">三</span>
        <span>
          <span class="toc__label">${P('十二类・四系', '十二類・四系')}</span>
          <span class="toc__desc">${P('按出没的地方和形成方式分成十二类，再按来历分成四系。',
            '出没の場所と成り立ちで十二類に分かち、来歴で四系に括る。')}</span>
        </span>
        <span class="toc__go">CLASSES</span>
      </a>
      <a class="toc__row" href="about/">
        <span class="toc__no">四</span>
        <span>
          <span class="toc__label">${P('凡例', '凡例')}</span>
          <span class="toc__desc">${P('收录了哪些、怎么排的、稀有度怎么算，还有注音和译名的说明。',
            '収録の範囲、編次の方法、希少度の意味、表記についての断り。')}</span>
        </span>
        <span class="toc__go">NOTES</span>
      </a>
    </div>
  </div>
</section>

<section class="strip">
  <div class="sheet">
    <div class="strip__head">
      <h2 class="toc__title" style="font-size:18px">${P('图版精选', '図版抜粋')}</h2>
      <a class="link-rule" href="yokai/">${P(`全${records.length}体`, `全${records.length}体`)}</a>
    </div>
    <div class="strip__grid">
      ${stripPicks.map((r) => plate(r, '', { size: '-sm' })).join('\n      ')}
    </div>
  </div>
</section>

<section class="spread" id="today">
  <div class="sheet">
    <div class="spread__grid">
      <div class="spread__left">
        <div class="spread__head">
          <span>${P('今日之图版', '今日の図版')}</span>
          <span>No.${String(featured.idx + 1).padStart(3, '0')}</span>
        </div>
        ${plate(featured, '', { size: '' })}
      </div>
      <div class="spread__gutter" aria-hidden="true"></div>
      <div class="spread__right">
        <div class="spread__head">
          <span>${P(featured.cat ? featured.cat.zh : '', featured.cat ? featured.cat.ja : '')}</span>
          <span>${P(featured.genre ? featured.genre.zh : '', featured.genre ? featured.genre.ja : '')}</span>
        </div>
        <div class="spread__name-row">
          <h2 class="spread__name">${PT(featured.zh.name, featured.ja.name, featured.ja.kana)}</h2>
        </div>
        ${PB('div', `<p>${esc(leadOf(featured.zh.description, 150))}</p>`, `<p>${esc(leadOf(featured.ja.description, 120))}</p>`, 'spread__body')}
        <div class="spread__foot">
          <span class="spread__spec">
            <span>${esc(featured.ja.name)}</span>
            ${featured.rarity ? `<span>${P(featured.rarity.zh, featured.rarity.ja)}</span>` : ''}
            <span>${P(esc(featured.zh.region.split(/[（(]/)[0].trim()), esc(featured.ja.region.split(/[（(]/)[0].trim()))}</span>
          </span>
          <a class="link-rule" href="yokai/${featured.slug}/">${P('读', '読む')}</a>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="rui" id="rui">
  <div class="sheet">
    <div class="toc__head">
      <h2 class="toc__title" style="font-size:18px">${P('十二类', '十二類')}</h2>
      <a class="link-rule" href="yokai/">${P('图版へ', '図版へ')}</a>
    </div>
    <div class="rui__grid">
      ${CATS.map((c) => `<a class="rui__cell" href="yokai/?cat=${c.slug}">
        <span class="rui__name">${P(c.zh, c.ja)}</span>
        <span class="rui__jp">${c.jp}</span>
        <span class="rui__n">${P(`${catCount(c.slug)} 体`, `${catCount(c.slug)} 体`)}</span>
      </a>`).join('\n      ')}
    </div>

    <div class="toc__head" style="margin-top:clamp(28px,4vw,46px)">
      <h2 class="toc__title" style="font-size:18px">${P('四系', '四系')}</h2>
    </div>
    <div class="rui__grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      ${GENRES.map((g) => `<a class="rui__cell" href="yokai/?genre=${g.slug}">
        <span class="rui__name">${P(g.zh, g.ja)}</span>
        <span class="rui__jp">${g.jp}</span>
        <span class="rui__n">${P(`${genreCount(g.slug)} 体`, `${genreCount(g.slug)} 体`)}</span>
      </a>`).join('\n      ')}
    </div>
  </div>
</section>
`;

/* ------------------------------------------------------------------ index */
const indexBody = `
<section class="page-head">
  <div class="sheet">
    <div class="page-head__row">
      <div>
        <h1 class="page-head__title">${P('图版', '図版')}</h1>
        <span class="page-head__kana">ずはん　・　そうび</span>
      </div>
      ${PB('p', `575 体，按编号排。可以切成图版或索引，按五十音、类别、系谱和稀有度挑。<span style="color:var(--shu)">共 ${records.length} 体。</span>`,
        `五百七十五体、番号順に並ぶ。図版と索引を切り替え、五十音・類・系・希少度で引ける。<span style="color:var(--shu)">全 ${records.length} 体。</span>`,
        'page-head__lead')}
    </div>
  </div>
</section>

<div class="toolbar" data-toolbar>
  <div class="sheet">
    <div class="toolbar__row">
      <label class="toolbar__search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5" stroke-linecap="round"/></svg>
        <input type="search" aria-label="検索" data-filter-search autocomplete="off"
          data-ph-zh="搜索：中文名、日文原名、假名或罗马字" data-ph-ja="名・かな・ローマ字で引く" placeholder="名・かな・類で引く">
      </label>
      <div class="toolbar__views" role="group" aria-label="表示切替">
        <button class="view-btn" type="button" data-view-btn="plates" aria-pressed="true">${P('图版', '図版')}</button>
        <button class="view-btn" type="button" data-view-btn="index" aria-pressed="false">${P('索引', '索引')}</button>
      </div>
      <div class="toolbar__selects">
        <label class="sel">${P('类', '類')}
          <select data-filter-cat-select aria-label="類">
            <option value="all" data-t-zh="全部" data-t-ja="すべて">全部</option>
            ${CATS.map((c) => `<option value="${c.slug}" data-t-zh="${c.zh}" data-t-ja="${c.ja}">${c.zh}</option>`).join('\n            ')}
          </select>
        </label>
        <label class="sel">${P('系', '系')}
          <select data-filter-genre aria-label="系">
            <option value="all" data-t-zh="全部" data-t-ja="すべて">全部</option>
            ${GENRES.map((g) => `<option value="${g.slug}" data-t-zh="${g.zh}" data-t-ja="${g.ja}">${g.zh}</option>`).join('\n            ')}
          </select>
        </label>
        <label class="sel">${P('稀', '稀')}
          <select data-filter-rarity aria-label="稀有度">
            <option value="all" data-t-zh="全部" data-t-ja="すべて">全部</option>
            ${Object.values(RARITY).map((v) => `<option value="${v.key}" data-t-zh="${v.zh}" data-t-ja="${v.ja}">${v.zh}</option>`).join('\n            ')}
          </select>
        </label>
        <label class="sel">${P('顺', '順')}
          <select data-filter-sort aria-label="排序">
            <option value="default" data-t-zh="图版顺序" data-t-ja="図版順">图版顺序</option>
            <option value="name" data-t-zh="按名" data-t-ja="名順">按名</option>
            <option value="new" data-t-zh="最新" data-t-ja="新着順">最新</option>
            <option value="random" data-t-zh="随机" data-t-ja="乱順">随机</option>
          </select>
        </label>
      </div>
    </div>
    <div class="toolbar__tabs" role="group" aria-label="五十音">
      <button class="tab" type="button" data-filter-row="all" aria-pressed="true">${P('全部', 'すべて')}<span class="tab__n">${records.length}</span></button>
      ${KANA_ROWS.map(([row, chars]) => `<button class="tab" type="button" data-filter-row="${row}" aria-pressed="false">${chars.charAt(0)}行<span class="tab__n">${rowCount(row)}</span></button>`).join('\n      ')}
    </div>
    <div class="toolbar__meta">
      <span>${P('全', '全')} <strong data-result-count>${records.length}</strong> ${P('体', '体')}</span>
      <a class="reset-link" href="#" data-reset>${P('清除条件', '条件を解く')}</a>
    </div>
  </div>
</div>

<div class="sheet ledger ledger--plates" data-ledger>
  <div class="ledger__items">
    ${records.map((r) => item(r, '../')).join('\n    ')}
  </div>
  <div class="ledger__empty" data-empty>
    <span class="ledger__empty-word">${P('未见', '見あたらず')}</span>
    <p>${P('没有符合条件的妖怪。换个词，或者放宽条件试试。', '条件に合う妖怪がない。語を変えるか、条件を緩めてみよ。')}</p>
  </div>
  <div class="ledger__more" data-load-more-wrap>
    <button class="link-rule" type="button" data-load-more>${P('继续翻阅', '続きを繰る')}</button>
  </div>
</div>
`;

/* ---------------------------------------------------------------- species */
function specTable(info, lang, region) {
  const rows = [
    ['性格', info.personality],
    ['相性', info.chemistry],
    ['能力・特技', info.ability],
    [lang === 'zh' ? '弱点' : '弱点', info.weakness],
    [lang === 'zh' ? '栖息地' : '生息地', info.habitat],
    ['由来・地域', region ? [region] : []]
  ].filter(([, v]) => v && v.length);

  return `<div class="spec" data-l="${lang}">
    ${rows.map(([k, v]) => `<div class="spec__row">
      <span class="spec__k">${esc(k)}</span>
      <p class="spec__v">${v.map(esc).join('<span class="sep">／</span>')}</p>
    </div>`).join('\n    ')}
  </div>`;
}

function proseBody(rec, lang) {
  const src = rec[lang];
  const titles = lang === 'zh'
    ? ['基本说明', '民间传说', '详细解说']
    : ['基本説明', '民間伝承', '詳細解説'];
  const nos = ['一', '二', '三'];
  const texts = [src.description, src.folklore, src.detail];
  return `<div class="prose" data-l="${lang}">
    ${texts.map((text, i) => text ? `<section class="prose__sec">
      <div class="prose__title"><span class="prose__no">${nos[i]}</span><h2>${titles[i]}</h2></div>
      <div class="prose__body"><p>${lang === 'ja' ? annotate(text) : esc(text)}</p></div>
    </section>` : '').join('\n    ')}
  </div>`;
}

function relList(list, base, zhTitle, jaTitle) {
  if (!list.length) return '';
  return `<section class="rel">
    <div class="strip__head">
      <h2 class="toc__title" style="font-size:17px">${P(zhTitle, jaTitle)}</h2>
      <span class="micro">${list.length}</span>
    </div>
    <div class="rel__grid">
      ${list.map((r) => `<a class="item" href="${base}yokai/${r.slug}/">
        <span class="item__plate" style="display:block"><img src="${base}${hasImg(r.slug, '-sm') ? img(r.slug, '-sm') : 'assets/img/placeholder.svg'}" alt="${esc(r.zh.name)}" loading="lazy" width="300" height="300"></span>
        <span class="item__name" style="display:block;margin-top:8px">${P(esc(r.zh.name), esc(r.ja.name))}</span>
      </a>`).join('\n      ')}
    </div>
  </section>`;
}

function speciesPage(rec, base) {
  const prev = records[(rec.idx - 1 + records.length) % records.length];
  const next = records[(rec.idx + 1) % records.length];
  const similar = rec.similar.map((s) => bySlug.get(s)).filter(Boolean).slice(0, 8);
  const opposite = rec.opposite.map((s) => bySlug.get(s)).filter(Boolean).slice(0, 8);

  const jsonld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: rec.zh.name,
    alternateName: rec.ja.name,
    description: rec.zh.description,
    image: hasImg(rec.slug) ? img(rec.slug) : undefined,
    inLanguage: ['zh-CN', 'ja'],
    genre: rec.cat ? rec.cat.zh : undefined,
    about: { '@type': 'Thing', name: rec.zh.name, alternateName: rec.ja.name },
    isPartOf: { '@type': 'Collection', name: '妖怪図鑑' }
  });

  const body = `
<article class="leaf">
  <div class="sheet">
    <div class="leaf__head">
      <nav class="leaf__crumb" aria-label="位置">
        <a href="${base}index.html">${P('表纸', '表紙')}</a><span class="sep">／</span>
        <a href="${base}yokai/">${P('图版', '図版')}</a><span class="sep">／</span>
        <span>${P(esc(rec.zh.name), esc(rec.ja.name))}</span>
      </nav>
      <span>${P('图版', '図版')}　${String(rec.idx + 1).padStart(3, '0')}　／　${records.length}</span>
    </div>

    <div class="leaf__spread">
      <div class="leaf__plate">
        ${plate(rec, base, { size: '' })}
      </div>
      <div class="leaf__gutter" aria-hidden="true"></div>
      <div class="leaf__text">
        <div class="leaf__badges">
          <span class="shu">${P(rec.cat ? rec.cat.zh : '', rec.cat ? rec.cat.ja : '')}</span>
          <span>${P(rec.genre ? rec.genre.zh : '', rec.genre ? rec.genre.ja : '')}</span>
          <span>${P(rec.rarity ? rec.rarity.zh : '', rec.rarity ? rec.rarity.ja : '')}</span>
        </div>
        <div class="leaf__title-row">
          <div class="leaf__title-line">
            <h1 class="leaf__name">${PT(rec.zh.name, rec.ja.name, rec.ja.kana)}</h1>
            ${rec.zh.name === rec.ja.name ? '' : `<p class="leaf__ruby-alt" data-l="zh">${ruby(rec.ja.name, rec.ja.kana)}</p>`}
          </div>
        </div>
        ${PB('p', esc(leadOf(rec.zh.description, 120)), esc(leadOf(rec.ja.description, 110)), 'leaf__lead')}

        ${specTable(rec.zh.info, 'zh', rec.zh.region)}
        ${specTable(rec.ja.info, 'ja', rec.ja.region)}
      </div>
    </div>

    ${proseBody(rec, 'zh')}
    ${proseBody(rec, 'ja')}

    ${relList(similar, base, '相似之物', '類するもの')}
    ${relList(opposite, base, '对立之物', '対するもの')}

    <nav class="pager" aria-label="前后图版">
      <a class="pager__link" href="${base}yokai/${prev.slug}/">
        <span class="pager__label">${P('前一张图版', '前の図版')}</span>
        <span class="pager__name">${P(esc(prev.zh.name), esc(prev.ja.name))}</span>
      </a>
      <a class="pager__link" href="${base}yokai/${next.slug}/">
        <span class="pager__label">${P('下一张图版', '次の図版')}</span>
        <span class="pager__name">${P(esc(next.zh.name), esc(next.ja.name))}</span>
      </a>
    </nav>
  </div>
</article>`;

  return page({
    titleZh: rec.zh.name,
    titleJa: rec.ja.name,
    descZh: rec.zh.description.slice(0, 110),
    descJa: rec.ja.description.slice(0, 110),
    base,
    pathName: `yokai/${rec.slug}/`,
    body,
    active: 'zukan',
    jsonld
  });
}

/* ------------------------------------------------------------------ about */
const aboutBody = `
<section class="page-head">
  <div class="sheet">
    <div class="page-head__row">
      <div>
        <h1 class="page-head__title">${P('凡例', '凡例')}</h1>
        <span class="page-head__kana">はんれい</span>
      </div>
      ${PB('p', '这里写的是收录范围、排列方式、稀有度怎么算，以及注音和译名的处理。看之前扫一眼就行。', 'この冊の編次、表記、検索の作法。図を読む前に、この頁を。', 'page-head__lead')}
    </div>
  </div>
</section>

<div class="sheet about">
  <div class="about__row">
    <span class="about__k">${P('收录', '収録')}</span>
    <div class="about__v">
      ${PB('p', `一共收了 ${records.length} 体日本妖怪。每一体一页：一张图版、三段解说、几行设定，最后还附了相似和对立的妖怪。解说加起来大概 ${totalChars} 万字。`,
        `日本の妖怪 ${records.length} 体を収める。一体ごとに一葉、図版一帧・解説三段・諸元数条、類するものと対するものを添える。解説は約 ${totalChars} 万字。`, '')}
    </div>
  </div>

  <div class="about__row">
    <span class="about__k">${P('编次', '編次')}</span>
    <div class="about__v">
      ${PB('p', '先按出没的地方和形成方式分成十二类，再按来历分成四系：传统妖怪、诸神、现代怪异、日常妖怪。编号从 001 开始，按假名顺序排，所以挨着的两页不一定是同一类。每十二页插一张跨页大图。',
        'まず十二類に分かち、出没の場所と成り立ちに従う。次に四系、来歴に従う——伝統妖怪・神々・現代怪異・日刊妖怪。図版番号は 001 から、かな順に振るので、隣り合う葉が同じ類とは限らない。十二葉ごとに袋綴じの見開きを挟む。', '')}
    </div>
  </div>

  <div class="about__row">
    <span class="about__k">${P('稀有度', '希少度')}</span>
    <div class="about__v">
      ${PB('p', '这里说的稀有度不是传说里的地位高低，而是收录时见到的频率。分六等：', '伝説上の地位ではなく、収録時の稀さを六等に分けたもの。', '')}
      <div class="legend">
        ${Object.entries(RARITY).map(([k, v]) => `<div class="legend__item">
          <div class="legend__name"><span class="legend__dot legend__dot--${v.key}"></span>${P(k, v.ja)}</div>
          <p class="legend__desc">${P(v.descZh, v.descJa)}</p>
        </div>`).join('\n        ')}
      </div>
    </div>
  </div>

  <div class="about__row">
    <span class="about__k">${P('表记', '表記')}</span>
    <div class="about__v">
      ${PB('p', '每页中日文对照：中文名和日文原名。日文读音用小写假名标出拗音和促音。中文名取常见译法，同一体有别名的不再考据。右上角「中／日」可以切换全文。',
        '各葉は二つの文字を併記する。中国語名と日本語名、読みは小書き仮名（捨て仮名）で拗音・促音を示す。中国語名は通例の訳を用い、異名の考証はしない。右上の「中／日」で全文を切り替えられる。', '')}
    </div>
  </div>

  <div class="about__row">
    <span class="about__k">${P('检索', '検索')}</span>
    <div class="about__v">
      ${PB('p', '图版页可以切成「图版」和「索引」两种看法：图版看图，索引看名字。搜索支持中文名、日文名、假名和罗马字，快捷键 <span class="kbd">Ctrl</span> + <span class="kbd">K</span>。筛选条件会写进网址，可以直接分享。',
        '図版の頁は「図版」と「索引」を切り替えられる。図版は形を、索引は名を見る。検索は中国語名・日本語名・かな・ローマ字に対応、<span class="kbd">Ctrl</span> + <span class="kbd">K</span>。条件は URL に残り、そのまま共有できる。', '')}
    </div>
  </div>

  <div class="about__row">
    <span class="about__k">${P('注意', '注意')}</span>
    <div class="about__v">
      ${PB('p', '页面里的性格、相性、能力、弱点，是为了把故事讲清楚而整理的设定，不一定见于原典。要考据或引用，请以古籍和地方文献为准。',
        '諸元の性格・相性・能力・弱点は、語りのための整理であり、原典に必ずしも見えない。考証や引用は古典と地方文献に当たられたい。', '')}
    </div>
  </div>
</div>
`;

/* -------------------------------------------------------------------- 404 */
const notFoundBody = `
<section class="lost">
  <div class="sheet">
    <p class="lost__glyph">迷</p>
    <h1>${P('这一页不在书里', 'この頁は冊にない')}</h1>
    <p>${P('你要找的妖怪不在这里。可能换了名字，也可能只是走岔了路。', '探しものの妖怪はここにいない。名を変えたか、道を違えたか。')}</p>
    <p style="margin-top:22px"><a class="link-rule" href="./">${P('回到表纸', '表紙へ戻る')}</a></p>
  </div>
</section>
`;

/* -------------------------------------------------------------- emitters */
function writeFile(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

writeFile('index.html', page({
  titleZh: '',
  titleJa: '',
  descZh: `日本妖怪图鉴，收了 ${records.length} 体妖怪，分十二类和四个系谱。每体一页，有图版、传说、性格和弱点，支持中日文切换。`,
  descJa: `日本妖怪図鑑：${records.length} 体を収め、十二類四系に分かつ。一葉ごとに図版と解説を収める。`,
  base: '',
  pathName: '',
  body: homeBody,
  active: 'home',
  preload: `<link rel="preload" as="image" href="${img(hero.slug)}">`
}));

writeFile('yokai/index.html', page({
  titleZh: '图版・索引',
  titleJa: '図版・索引',
  descZh: `收录 ${records.length} 体日本妖怪的图版与索引，可按五十音、类、系与稀有度检索。`,
  descJa: `日本妖怪 ${records.length} 体の図版と索引。五十音・類・系・希少度で引ける。`,
  base: '../',
  pathName: 'yokai/',
  body: indexBody,
  active: 'zukan'
}));

writeFile('about/index.html', page({
  titleZh: '凡例',
  titleJa: '凡例',
  descZh: '这本图鉴的收录范围、排列方式、稀有度算法和注音说明。',
  descJa: 'この冊の収録範囲、編次、希少度、表記について。',
  base: '../',
  pathName: 'about/',
  body: aboutBody,
  active: 'about'
}));

writeFile('404.html', page({
  titleZh: '迷',
  titleJa: '迷',
  descZh: '这一页不在书里。',
  descJa: 'この頁は冊にない。',
  base: '/AyakashiZukan/',
  pathName: '404.html',
  body: notFoundBody
}));

let n = 0;
for (const rec of records) {
  writeFile(`yokai/${rec.slug}/index.html`, speciesPage(rec, '../../'));
  n++;
}
console.log('species pages:', n);

/* search index — json for fetch(), js for <script> (works from file://) */
const searchPayload = records.map((r) => ({
  slug: r.slug,
  name: r.zh.name,
  nameJa: r.ja.name,
  kana: r.zh.kana,
  romaji: r.romaji,
  romajiAlt: r.romajiAlt,
  category: r.cat ? r.cat.zh : '',
  categoryJa: r.cat ? r.cat.ja : '',
  region: r.zh.region.split(/[（(]/)[0].trim()
}));
writeFile('data/search.json', JSON.stringify(searchPayload));
writeFile('data/search.js', 'window.__SEARCH__=' + JSON.stringify(searchPayload) + ';');

/* icons */
writeFile('favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#f2ecdf"/>
  <rect x="9" y="9" width="46" height="46" fill="none" stroke="#9d2b1a" stroke-width="1.4"/>
  <text x="32" y="44" text-anchor="middle" font-family="serif" font-size="30" fill="#9d2b1a">妖</text>
</svg>`);

/* placeholder.svg is a hand-maintained asset in assets/img — not regenerated here */

const urls = [
  { path: '', pri: '1.0' },
  { path: 'yokai/', pri: '0.9' },
  { path: 'about/', pri: '0.5' },
  ...records.map((r) => ({ path: `yokai/${r.slug}/`, pri: '0.7' }))
];
writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE_URL}/${u.path}</loc><priority>${u.pri}</priority></url>`).join('\n')}
</urlset>`);

writeFile('robots.txt', `User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`);

console.log('done.');

