// Conservative baseline. Unknown dates remain unknown; no model claims become confirmed facts.
const digits = { '零': 0, '〇': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
export function chineseNumber(s) {
  if (/^\d+$/.test(s)) return Number(s);
  if (/^[零〇一二三四五六七八九]{4}$/.test(s)) return Number([...s].map(x => digits[x]).join(''));
  if (s.includes('十')) { const [a, b] = s.split('十'); return (a ? digits[a] : 1) * 10 + (b ? digits[b] : 0); }
  return digits[s] ?? null;
}
const yearPattern = /((?:18|19|20)\d{2}|[一二][零〇一二三四五六七八九]{3})\s*年/g;
export function detectTime(text, profile = {}) {
  const years = [...text.matchAll(yearPattern)].map(m => chineseNumber(m[1])).filter(y => y >= 1800 && y <= new Date().getFullYear() + 1);
  if (years.length) {
    const range = text.match(/((?:18|19|20)\d{2})\s*年?\s*[到至—-]\s*((?:18|19|20)\d{2})\s*年/);
    if (range) return { year: Number(range[1]), yearEnd: Number(range[2]), timeLabel: `${range[1]}—${range[2]}年`, precision: 'range' };
    const approximate = /大约|大概|好像|记不清|前后|左右/.test(text);
    return { year: years[0], yearEnd: null, timeLabel: `${approximate ? '约 ' : ''}${years[0]}年`, precision: approximate ? 'approximate' : 'year' };
  }
  const decade = text.match(/([五六七八九]十|[5-9]0|二[零〇]|[012]0)年代/);
  if (decade) {
    const n = chineseNumber(decade[1]);
    if (n !== null) { const year = n >= 30 ? 1900 + n : 2000 + n; return { year, yearEnd: year + 9, timeLabel: `${year}年代`, precision: 'decade' }; }
  }
  const age = text.match(/(?:我|那年我|当时我|在我)?\s*(\d{1,2}|[一二三四五六七八九十两]{1,3})\s*岁/);
  if (age && profile.birthYear) {
    const n = chineseNumber(age[1]);
    if (n !== null && n < 110) { const y = profile.birthYear + n; return { year: y, yearEnd: null, timeLabel: `约 ${y}年（${age[1]}岁）`, precision: 'approximate' }; }
  }
  return { year: null, yearEnd: null, timeLabel: /小时候|童年/.test(text) ? '童年 · 年份待确认' : '年份待确认', precision: 'unknown' };
}
const topicRules = [
  { theme: '童年往事', words: /小时候|童年|外婆|奶奶|爷爷|捉|老家|小学/, title: '留在童年的小事' },
  { theme: '求学时光', words: /上学|学校|老师|同学|读书|大学|高考|毕业/, title: '那些求学的日子' },
  { theme: '工作岁月', words: /工作|上班|工厂|车间|师傅|退休|单位|下岗/, title: '关于工作的记忆' },
  { theme: '相守的日子', words: /结婚|爱人|老伴|婚礼|恋爱|相亲|丈夫|妻子/, title: '想起相守的日子' },
  { theme: '家的记忆', words: /爸爸|妈妈|父亲|母亲|孩子|女儿|儿子|家人|过年|团圆|孙/, title: '家里的温暖片段' },
  { theme: '生活拾趣', words: /旅行|火车|种花|散步|做饭|菜|公园|朋友/, title: '平常日子里的光' },
];
const relations = ['外婆', '外公', '奶奶', '爷爷', '父亲', '母亲', '爸爸', '妈妈', '老伴', '爱人', '丈夫', '妻子', '女儿', '儿子', '姐姐', '哥哥', '弟弟', '妹妹', '老师', '师傅', '同学', '朋友'];
export function ruleExtract(text, profile = {}) {
  // Split only at explicit temporal transitions; do not invent chronology for undated fragments.
  const segments = text.split(/(?<=[。！？；\n，])\s*(?=(?:(?:到了|后来|那是|直到|在)?(?:18|19|20)\d{2}年))/u).filter(Boolean);
  return segments.slice(0, 12).map(segment => {
    const time = detectTime(segment, profile);
    const topic = topicRules.find(t => t.words.test(segment));
    const people = relations.filter(r => segment.includes(r));
    const names = [...segment.matchAll(/(?:叫|名叫|名字是)([\u4e00-\u9fa5]{2,3})(?=[，。！？、\s]|$)/g)].map(m => m[1]).filter(n=>!['什么','不清楚','不知道','不记得'].includes(n));
    const place = segment.match(/(?:在|回到|去了|来到|搬到)([\u4e00-\u9fa5]{2,8}?(?:市|县|村|镇|学校|工厂|车站|公园|北京|上海|南京|杭州|成都|武汉|苏州))(?=[，。的里，。\s]|$)/)?.[1] || null;
    const first = segment.replace(/^(?:那是|大约|记得|我记得)?\s*(?:\d{4}|[一二][零〇一二三四五六七八九]{3})年[，,]?/, '').split(/[。！？\n]/)[0].trim();
    return { ...time, title: first.length > 4 && first.length <= 18 ? first : topic?.title || '今天想起的一件事', summary: segment.slice(0, 180), content: segment, people: [...new Set([...people, ...names])], place, theme: topic?.theme || '生活拾趣', status: 'unconfirmed', method: 'local' };
  });
}

export function validateExtraction(result, text, profile = {}) {
  if (!Array.isArray(result?.stories) || !result.stories.length || result.stories.length > 12) throw new Error('INVALID_EXTRACTION');
  return result.stories.map(s => {
    if (typeof s.quote !== 'string' || !s.quote.trim() || !text.includes(s.quote)) throw new Error('UNSUPPORTED_QUOTE');
    const time = detectTime(s.quote, profile);
    // A year is accepted only when the source explicitly supports it (or age + birth year).
    const year = s.year === null || s.year === undefined ? time.year : Number(s.year);
    if (year !== null && year !== time.year) throw new Error('UNSUPPORTED_YEAR');
    return { ...time, year, title: String(s.title || '一段回忆').slice(0, 60), summary: String(s.summary || s.quote).slice(0, 500), content: s.quote, people: Array.isArray(s.people) ? [...new Set(s.people.filter(p => typeof p === 'string' && s.quote.includes(p)))].slice(0, 15) : [], place: typeof s.place === 'string' && s.quote.includes(s.place) ? s.place : null, theme: ['童年往事', '求学时光', '工作岁月', '相守的日子', '家的记忆', '生活拾趣'].includes(s.theme) ? s.theme : '生活拾趣', status: 'unconfirmed', method: 'cloud' };
  });
}
