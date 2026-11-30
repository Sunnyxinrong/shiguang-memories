import { RealtimeSpeech } from './speech.js';
import { CloudSpeech } from './cloud-speech.js';
import { apiFetch, ensureSession } from './api-client.js';
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
function groupBy(items,key) { const groups=new Map();for(const item of items){const k=key(item);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(item);}return groups; }
const paths = {
  leaf:'M19 4C9 3 4 7 5 14c5 3 14 2 14-10ZM5 20c1-6 5-9 10-12',
  home:'m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8',
  clock:'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  book:'M12 6c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v15',
  people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M13 3.13a4 4 0 0 1 0 7.75M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-2-6h4l1 3 3 1 3-.5 2 3.5-2 2v3l2 2-2 3.5-3-.5-3 1-1 3h-4l-1-3-3-1-3 .5-2-3.5 2-2v-3l-2-2L3 5.5l3 .5 3-1 1-3Z',
  mic:'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-6 8v1a6 6 0 0 0 12 0v-1m-6 7v4m-4 0h8',
  edit:'m16 3 5 5M3 21l5-1L21 7a2 2 0 0 0-5-5L3 15v6Z',
  arrow:'M4 12h16m-6-6 6 6-6 6', chevron:'m9 5 7 7-7 7',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  cup:'M4 8h13v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm13 1h2a3 3 0 0 1 0 6h-2M8 2v3m5-3v3',
  heart:'M20 4c-3-2-6-1-8 2-2-3-5-4-8-2-5 4-1 10 8 17 9-7 13-13 8-17Z',
  flower:'M12 13v9m0-4c-4-5-6-3-7-4m7 5c3-5 6-5 7-5M12 3c4-5 9 1 5 4 6 0 5 8 0 7 0 5-8 5-8 0-5 2-7-6-2-7-4-4 2-9 5-4Z',
  shield:'m12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6l9-4Zm-4 10 3 3 5-6',
  search:'m21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  close:'m6 6 12 12M6 18 18 6', plus:'M12 4v16M4 12h16', check:'m5 12 4 4L19 6',
  stop:'M6 6h12v12H6Z', volume:'m11 4-6 5H2v6h3l6 5V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', print:'M6 9V3h12v6M6 18H3V9h18v9h-3M6 15h12v7H6v-7Zm12-3h.01',
  pin:'M12 22s8-8 8-14a8 8 0 1 0-16 0c0 6 8 14 8 14Zm3-14a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  lock:'M5 10h14v12H5V10Zm3 0V6a4 4 0 0 1 8 0v4m-4 5v3',
  message:'M21 3H3v14h5l4 4v-4h9V3ZM7 8h10M7 12h6',
  star:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6Z',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 16h12l1-16M10 10v8m4-8v8',
  type:'M3 4h18M12 4v17m-4 0h8', info:'M12 11v6m0-10v.1M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  film:'M3 3h18v18H3V3Zm4 0v18M17 3v18M3 8h4m-4 8h4M17 8h4m-4 8h4',
  cloud:'M6 18h12a5 5 0 0 0 1-10 7 7 0 0 0-13-1 5.5 5.5 0 0 0 0 11Z',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.leaf}"/></svg>`;
const brand = `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M12 25V10c14-2 21 4 21 13-10 4-18-1-21-13m0 3C5 20 7 30 17 34m-5-17 14 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const navItems = [['home','home','今天聊聊'],['timeline','clock','时光长廊'],['book','book','我的故事书'],['people','people','故事里的人'],['settings','settings','陪伴与设置']];
const themes = ['童年往事','求学时光','工作岁月','相守的日子','家的记忆','生活拾趣'];
let state, view = location.hash.slice(1) || 'home', modalType = null, bookData = null, draft = null, selectedStory = null, previousFocus = null;
let filters = { query:'', theme:'', privacy:'', sort:'asc' };
let toastTimer, recordingTimer;
const app = $('#app'), modalRoot = $('#modal-root');
async function api(path, options = {}) {
  return apiFetch(path,options);
}
const mutate = (path, method, body) => api(path, { method, body: JSON.stringify(body) });
async function refresh() { state = await api('/state'); document.body.classList.toggle('large-text', state.settings.largeText); }
function toast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'), 4000); }
function friendlyDate(value) { return new Date(value).toLocaleDateString('zh-CN', { month:'long', day:'numeric' }); }
function toggleSetting(key, label) { return `<label class="toggle"><span>${label}</span><input type="checkbox" data-setting="${key}" ${state.settings[key] ? 'checked' : ''} aria-label="${label}"></label>`; }
function currentMode() { return state.settings.cloudConsent && state.providers.extract ? '云端 AI 已配置' : '本地整理模式'; }
function render() {
  if (!navItems.some(n=>n[0]===view)) view = 'home';
  const current = navItems.find(n=>n[0]===view);
  app.innerHTML = `<div class="shell">
    <aside class="sidebar" aria-label="主导航"><a class="brand" href="#home"><div class="brand-mark">${brand}</div><div><strong>拾光</strong><span>SHIGUANG</span></div></a>
      <div class="nav-caption">把日子，慢慢说</div><nav class="nav">${navItems.map((n,i)=>`${i===4?'<div class="nav-divider"></div>':''}<button data-nav="${n[0]}" class="${view===n[0]?'active':''}" ${view===n[0]?'aria-current="page"':''}>${icon(n[1])}${n[2]}</button>`).join('')}</nav>
      <div class="sidebar-bottom"><div class="sidebar-note">${icon('leaf','sprout')}<p>不用想好从哪里开始。<br>你说的每一句，<br>我都愿意听。</p><span>今天的你，也值得被记住</span></div><div class="local-badge">${icon('shield')}<span>故事由你保管</span><span class="status-dot"></span></div></div>
    </aside><div class="main-wrap"><header class="topbar"><div class="breadcrumb">我的拾光 <span>/</span><span>${current[2]}</span></div><a class="mobile-logo" href="#home"><span class="brand-mark">${brand}</span><strong>拾光</strong></a><div class="top-actions"><span class="date">${new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})}</span><button class="icon-button" data-action="search" aria-label="搜索我的故事" title="搜索故事">${icon('search')}</button><button class="icon-button" data-action="large-text" aria-label="${state.settings.largeText?'关闭':'开启'}大字模式" title="大字模式">${icon('type')}</button><span class="top-divider"></span><button class="avatar" data-nav="settings" aria-label="我的设置">${escape(state.settings.name.slice(0,1))}</button></div></header>
      <main id="main" class="content" tabindex="-1">${demoBanner()}${({home:renderHome,timeline:renderTimeline,book:renderBook,people:renderPeople,settings:renderSettings})[view]()}</main>
      <nav class="mobile-nav" aria-label="手机导航">${navItems.filter(n=>n[0]!=='people').map(n=>`<button data-nav="${n[0]}" class="${view===n[0]?'active':''}" ${view===n[0]?'aria-current="page"':''}>${icon(n[1])}<span>${n[0]==='book'?'故事书':n[0]==='settings'?'我的':n[2]}</span></button>`).join('')}</nav>
    </div></div><div id="print-book" class="print-only"></div>`;
  if(view==='home') {
    const options=document.createElement('div');options.className='home-speech-option';
    options.innerHTML=toggleSetting('browserSpeech','实时语音转文字');
    $('.listen-card').append(options);
  }
  bindNavigation(); bindSettings();
  if (view==='timeline') bindFilters();
  if (view==='settings') {
    $('#profile-form').addEventListener('submit', saveProfile);
    $('#main').insertAdjacentHTML('beforeend',`<section class="pilot-settings"><h2>上海话与家庭空间</h2><p>上海话识别：${state.speech?.shanghaiConfigured?'服务已配置，效果待实录核验':'等待在本机填写语音凭据'}。实时字幕在结束后会做第二遍修正，通常输出普通话文字。</p><label class="field"><span>实时转写使用的服务</span><select id="speech-mode"><option value="browser" ${state.settings.speechMode==='browser'?'selected':''}>浏览器普通话识别</option><option value="shanghai" ${state.settings.speechMode==='shanghai'?'selected':''}>上海话 · 豆包语音服务</option></select></label>${toggleSetting('asrCloudConsent','允许把录音发送给已配置的云端语音服务')}<p class="small muted">此授权与 DeepSeek 文字整理分开。关闭后不会连接上海话云端识别。浏览器普通话识别由“实时语音转文字”单独控制，也可能使用浏览器的云端服务。</p><a class="button" href="/speech-lab.html">打开上海话试录核验</a>${state.pilot?'<button class="button" id="family-logout">退出家庭空间</button><p class="small muted">同一个家庭共用全部故事和录音。退出后需要家庭口令重新打开。</p>':'<p class="small muted">当前只允许本机访问。部署版启用家庭登录，并通过 HTTPS 使用麦克风。</p>'}</section>`);
    $('#speech-mode').onchange=async event=>{try{state.settings=await mutate('/settings','PATCH',{speechMode:event.target.value});toast('转写服务已更新');}catch(e){toast(e.message);event.target.value=state.settings.speechMode;}};
    $('[data-setting="asrCloudConsent"]').onchange=async event=>{try{state.settings=await mutate('/settings','PATCH',{asrCloudConsent:event.target.checked});toast('语音授权已更新');}catch(e){event.target.checked=!event.target.checked;toast(e.message);}};
    $('#family-logout')?.addEventListener('click',async()=>{await mutate('/logout','POST',{});location.replace('/login.html');});
  }
}
function demoBanner() { return state.stories.some(s=>s.isDemo) ? `<div class="demo-banner">${icon('info')}<span>正在体验虚构的示例故事。你的新讲述会正常保存。</span><button data-action="clear-demo">清除示例</button></div>` : ''; }
function renderHome() {
  const recent = [...state.stories].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,3);
  const hour = new Date().getHours(); const greeting = hour<12?'上午好':hour<18?'下午好':'晚上好';
  return `<div class="page-intro"><div><div class="greeting">${icon('sun')}${greeting}，${escape(state.settings.name)}</div><h1>慢慢说，我在听。</h1></div><div class="intro-tag">${icon('leaf')}不赶时间，也不用准备</div></div>
    <section class="hero"><div class="hero-copy"><div class="eyebrow">A LITTLE EVERY DAY · 拾光手记</div><h2>每一句家常，<br>都值得被好好收藏。</h2><p>不必从头讲起。今天想起什么，就说什么。</p><div class="hero-caption"><span class="status-dot"></span>今天说一句，慢慢留下一生</div></div><img class="hero-art" src="/assets/retro-afternoon.webp" alt="暖黄水彩插画：午后阳光穿过老院子的银杏树，窗边放着旧书、茶杯和收音机" fetchpriority="high" width="1983" height="793"></section>
    <div class="home-grid"><section class="listen-card" aria-label="开始讲述"><div class="section-heading"><h2>今天，想说点什么？</h2><span class="mini-pill"><span class="status-dot"></span>小光在这里</span></div><p>一件小事，一段往事，或者只是今天的心情。</p><div class="voice-stage"><div class="voice-lines" aria-hidden="true">${'<i></i>'.repeat(8)}</div><button class="mic-button" data-action="record" aria-label="开始录音说一说">${icon('mic')}</button><div class="voice-lines" aria-hidden="true">${'<i></i>'.repeat(8)}</div></div><div class="mic-label">点一下，和我说说话</div><div class="input-shortcut"><button data-action="write">${icon('edit')}也可以写几句</button>${toggleSetting('dialogue','让小光接着问')}</div></section>
    <section class="topic-panel"><div class="section-heading"><h2>从一件小事开始</h2><button class="icon-button" data-action="refresh-topics" aria-label="换一组话题" title="换一组话题">${icon('leaf')}</button></div><p>还没想好？这些小事，也许会让你想起什么。</p><div id="topics">${renderTopics()}</div></section></div>
    <section class="recent-section"><div class="section-heading"><h2>最近拾起的时光 <span class="recent-count">${state.stats.stories ? `${state.stats.stories} 段珍藏` : '一点一滴，都是你'}</span></h2><button class="text-button" data-nav="timeline">去时光长廊${icon('arrow')}</button></div><div class="memory-grid">${recent.length ? recent.map(memoryCard).join('') : `<div class="empty-recent"><span class="empty-illustration">${icon('book')}</span><div><h3>第一段时光，就从今天开始。</h3><p>你说的话会留在这里，慢慢串成自己的故事。</p></div><button class="text-button" data-action="demo">先看看示例 ${icon('arrow')}</button></div>`}</div></section><p class="bottom-note">那些平常的日子，后来都成了好故事</p>`;
}
let topicOffset=0;
const topics=[['cup','老家的一道菜','哪一种味道，让你一想就想起家？'],['heart','想起一个人','最近，有没有想起哪位老朋友？'],['flower','今天的小欢喜','今天有没有一件让你开心的小事？'],['book','上学的路上','小时候，你是怎么去学校的？'],['sun','第一份工作','还记得第一天上班的样子吗？'],['leaf','一件老物件','家里有没有一件舍不得丢的东西？']];
function renderTopics() { return topics.slice(topicOffset,topicOffset+3).map(t=>`<button class="topic-item" data-topic="${escape(t[2])}"><span class="topic-icon">${icon(t[0])}</span><span><strong>${t[1]}</strong><small>${t[2]}</small></span>${icon('chevron')}</button>`).join(''); }
function memoryArt(theme) {
  return '<img src="/assets/memory-still-life.webp" alt="" loading="lazy" width="1280" height="640">';
}
function memoryCard(s) { return `<article class="memory-card" tabindex="0" role="button" data-story="${s.id}" aria-label="查看故事：${escape(s.title)}"><div class="memory-art"><span class="memory-date">${escape(s.timeLabel)}</span>${memoryArt(s.theme)}</div><div class="memory-body"><h3>${escape(s.title)}</h3><p>${escape(s.summary||'一段原声，等你慢慢补充。')}</p><div class="memory-footer"><span>${icon(s.audioId?'mic':'edit')}${s.audioId?'原声已留存':'文字记忆'}${s.isDemo?' · 示例':''}</span><span class="tag">${escape(s.theme)}</span></div></div></article>`; }
function statsRow() { return `<div class="stat-row"><div class="stat"><b>${state.stats.stories}</b><span>段故事，慢慢积攒</span></div><div class="stat"><b>${state.stats.days}</b><span>天，有话想说</span></div><div class="stat"><b>${state.stats.people}</b><span>位故事里的人</span></div><div class="stat"><b>${state.stats.span}</b><span>年时光，被重新想起</span></div></div>`; }
function filteredStories() { let items=state.stories.filter(s=>(!filters.query||[s.title,s.content,...s.people].join(' ').includes(filters.query))&&(!filters.theme||s.theme===filters.theme)&&(!filters.privacy||(filters.privacy==='included'?s.included:!s.included))); if(filters.sort==='desc') items.reverse(); return items; }
function renderTimeline() {
  return `<div class="page-intro"><div><div class="greeting">LIFE, IN LITTLE MOMENTS</div><h1>时光长廊</h1><p>不管从哪里说起，每段往事都会找到自己的位置。</p></div><button class="button primary" data-action="record">${icon('plus')}再说一段</button></div>${statsRow()}<div class="filter-bar"><label class="search-field">${icon('search')}<input id="timeline-search" type="search" placeholder="找一段故事、一个人…" aria-label="搜索时间线" value="${escape(filters.query)}"></label><select id="theme-filter" aria-label="按主题筛选"><option value="">全部主题</option>${themes.map(t=>`<option ${filters.theme===t?'selected':''}>${t}</option>`).join('')}</select><select id="privacy-filter" aria-label="按故事书收录状态筛选"><option value="">全部故事</option><option value="included" ${filters.privacy==='included'?'selected':''}>已纳入故事书</option><option value="excluded" ${filters.privacy==='excluded'?'selected':''}>不纳入故事书</option></select><button class="button" data-action="sort">${icon('clock')}${filters.sort==='asc'?'从前往后':'从近到远'}</button></div><div id="timeline-results">${timelineResults()}</div>`;
}
function timelineResults() {
  const items=filteredStories(); if(!items.length) return emptyState('clock',state.stories.length?'暂时没找到这段时光':'故事可以随时说，时间线会慢慢长出来',state.stories.length?'换个关键词或筛选条件试试。':'记不清年份也没关系，先留下来，以后再慢慢补充。',!state.stories.length);
  const groups=groupBy(items,s=>s.year===null?'未定年':`${Math.floor(s.year/10)*10}年代`);
  return `<div class="timeline">${[...groups].map(([period,stories])=>`<section class="timeline-group"><h2 class="period-label">${period}</h2><div class="timeline-items">${stories.map(s=>`<button class="timeline-item" data-story="${s.id}"><time>${icon('clock')}${escape(s.timeLabel)}${s.precision!=='year'?' · 时间待核实':''}</time><h3>${escape(s.title)}</h3><p>${escape(s.summary||'录音已保存，尚未补充文字。')}</p><div class="timeline-meta"><span>${icon('leaf')}${escape(s.theme)}</span>${s.people.length?`<span>${icon('people')}${escape(s.people.join('、'))}</span>`:''}<span class="${s.included?'':'privacy-tag'}">${icon(s.included?'book':'lock')}${s.included?'纳入故事书':'不纳入故事书'}</span>${s.status==='confirmed'?`<span>${icon('check')}已确认</span>`:'<span>整理草稿 · 待确认</span>'}${s.isDemo?'<span>示例故事</span>':''}</div></button>`).join('')}</div></section>`).join('')}</div>`;
}
function emptyState(i,title,description,actions=true) { return `<div class="empty-page">${icon(i)}<h2>${title}</h2><p>${description}</p>${actions?`<button class="button primary" data-action="record">${icon('mic')}今天说一句</button><button class="button" data-action="demo">看看示例故事</button>`:''}</div>`; }
function renderPeople() {
  const people=groupBy(state.stories.flatMap(s=>s.people.map(name=>({name,story:s}))),p=>p.name);
  return `<div class="page-intro"><div><div class="greeting">THE PEOPLE WE REMEMBER</div><h1>故事里的人</h1><p>那些你提起的人，也在时光里慢慢相聚。</p></div></div>${people.size?`<div class="notice">人物称呼由讲述中提取，仅作为故事索引。相同称呼不代表已确认是同一个人。</div><div class="people-grid">${[...people].map(([name,items])=>`<section class="person-card"><div class="person-avatar">${escape(name.slice(-1))}</div><h3>${escape(name)}</h3><p>出现在 ${items.length} 段记忆里</p><button class="text-button" data-person="${escape(name)}">看看相关故事 ${icon('arrow')}</button></section>`).join('')}</div>`:emptyState('people','有些人，一提起就很温暖','讲述时提到的人物，会在这里慢慢聚齐。')}`;
}
function renderSettings() {
  return `<div class="page-intro"><div><div class="greeting">YOUR PACE, YOUR CHOICE</div><h1>按你喜欢的方式，慢慢聊</h1><p>怎样倾听、哪些留下，都由你决定。</p></div></div><div class="settings-grid"><div><section class="settings-card"><h2>认识你一点点</h2><p>这些都可以以后再填，不影响今天说句话。</p><form id="profile-form"><label class="field"><span>希望小光怎么称呼你</span><input name="name" type="text" maxlength="20" required value="${escape(state.settings.name)}"></label><label class="field"><span>出生年份（选填）</span><input name="birthYear" type="number" min="1900" max="${new Date().getFullYear()}" placeholder="用于理解“我十八岁那年”等时间" value="${state.settings.birthYear||''}"></label><button class="button primary" type="submit">保存称呼</button></form></section><section class="settings-card"><h2>小光怎样陪你</h2><p>小光是 AI 倾听助手。你可以随时停下，或者只让它安静听。</p>${settingRow('dialogue','让小光接着问','每次保存后回应你，并轻轻问一个问题。关掉后只收好讲述。')}${settingRow('speakReplies','读出小光的回复','使用浏览器的朗读功能。开始说话时，朗读会自动停下。')}${settingRow('browserSpeech','边说边转成文字','使用下方选择的转写服务；浏览器识别也可能调用云端服务。不打开也能保存原声。')}${settingRow('largeText','字再大一点','放大常用文字，让阅读和操作更轻松。')}</section><section class="settings-card"><h2>示例体验</h2><p>示例均为虚构内容，并会标记。已有自己的故事时，不再添加示例。</p><div class="inline-actions"><button class="button" data-action="demo" ${state.stories.length?'disabled':''}>载入示例</button>${state.stories.some(s=>s.isDemo)?'<button class="button danger" data-action="clear-demo">清除全部示例</button>':''}</div></section></div><div><section class="settings-card"><h2>故事的边界，由你决定</h2><p>收录权限与云端处理权限分别控制。</p>${settingRow('includeByDefault','新故事默认纳入故事书','每次讲述也能单独勾选“不纳入故事书”。被排除的故事仍保存在自己的时光长廊，但不会进入成书或导出。')}${settingRow('cloudConsent','允许云端模型处理讲述文字','开启后，讲述文字可发送给已配置的文字模型。关闭时使用本地规则。录音发送另由独立语音授权控制。')}<div class="notice">${icon('shield')} 原始文字和录音单独保留。校对只修改故事草稿。删除一段原始讲述，会同时删除它的相关故事和录音。</div></section><section class="settings-card"><h2>当前整理方式</h2><p>${currentMode()}。密钥仅从服务端配置读取。</p>${[['extract','故事整理'],['chat','对话倾听'],['writer','故事书编辑'],['asr','录音转写']].map(([key,label])=>`<div class="provider-row"><span>${label}</span><span>${(key==='asr'?(state.providers.asr||state.speech?.shanghaiConfigured):state.providers[key])?((key==='asr'?state.settings.asrCloudConsent:state.settings.cloudConsent)?'云端已启用':'已配置 · 待授权'):key==='asr'?'未配置 · 可手动补充':'本地规则模式'}</span></div>`).join('')}<div class="notice warm">本地模式按关键词与明确年份整理，并使用固定规则追问；它不具备大模型的语义理解能力。所有自动整理均是待确认草稿。</div><p class="footer-help">当前实例由你自己或受邀请的同一家人使用。资料保存在运行服务的设备上。家庭登录、云端语音与备份设置请见下方。</p></section></div></div>`;
}
function settingRow(key,label,description) { return `<div class="settings-row">${toggleSetting(key,label)}<p>${description}</p></div>`; }
function renderBook() {
  if(!state.stats.included) return `<div class="page-intro"><div><div class="greeting">A BOOK, AT YOUR OWN PACE</div><h1>我的故事书</h1><p>不急着写完一本书，先好好过每一天。</p></div></div>${emptyState('book','等故事积攒起来，再慢慢翻开','选择纳入故事书的讲述，会在这里按时间编排。被排除的故事不会进入书里。',!state.stories.length)}${state.stories.length?'<button class="button" data-nav="timeline">去时光长廊选择故事</button>':''}`;
  const content=bookData ? chaptersHTML(bookData) : '<div class="notice"><span class="inline-loader"></span> 正在按时间整理你的故事…</div>';
  return `<div class="page-intro"><div><div class="greeting">A BOOK, AT YOUR OWN PACE</div><h1>把日子，说给你听</h1><p>故事书会随着新讲述，慢慢长成属于你的样子。</p></div><button class="button" data-action="regenerate">${icon('leaf')}重新整理</button></div><div class="notice">${icon('shield')} 已纳入 ${state.stats.included} 段故事 · 排除 ${state.stats.stories-state.stats.included} 段 · ${state.stories.filter(s=>s.included&&s.status!=='confirmed').length} 段尚待你确认</div><div class="book-layout"><aside class="book-side"><div class="book-cover"><span class="eyebrow">THE STORY OF MY LIFE</span><h2>把日子<br>说给你听</h2>${icon('leaf')}<p>${escape(state.settings.name)} · 口述</p></div><div class="book-side-actions"><p class="muted small">每一页，都有原来的声音。</p><button class="button primary" data-action="read-book">${icon('book')}翻开故事书</button><a class="button" href="/api/export" download>${icon('download')}导出文字版</a><button class="button" data-action="print-book">${icon('print')}打印 / 存为 PDF</button><button class="text-button" data-action="film-script">${icon('film')}导出影像分镜脚本</button><p class="footer-help">${bookData?.mode==='cloud'?'AI 辅助编辑草稿，请逐章核对。':'当前为原文编排，不添加新的事实。'}<br>新故事会插入对应年代，原话始终保留。</p></div></aside><section class="book-chapters"><div class="section-heading"><h2>故事目录 <span class="recent-count">${bookData?.chapters.length||0} 个篇章</span></h2><span class="section-kicker">按时间，慢慢展开</span></div>${content}</section></div>`;
}
function chaptersHTML(book) { return book.chapters.map((c,i)=>`<article class="chapter"><div class="chapter-heading"><span class="chapter-number">${String(i+1).padStart(2,'0')}</span><h3>${escape(c.title)}</h3><time>${escape(c.period)}</time></div><p>${escape(c.narrative||c.stories.map(s=>s.content||'（一段原声，尚未转写）').join('\n\n'))}</p><div class="chapter-sources">${icon('shield')}来自 ${c.stories.length} 段讲述 ${c.stories.map(s=>`<button data-story="${s.id}">查看原始来源</button>`).join('')}</div></article>`).join(''); }
async function navigate(next) {
  view=next; location.hash=next; bookData=null; render(); window.scrollTo({top:0,behavior:'instant'});
  if(view==='book'&&state.stats.included) await loadBook();
}
function bindNavigation() {
  $$('[data-nav]').forEach(el=>el.addEventListener('click',()=>navigate(el.dataset.nav)));
}
function bindSettings() { $$('[data-setting]').forEach(el=>el.addEventListener('change',async()=>{ el.disabled=true; try{ const settings=await mutate('/settings','PATCH',{[el.dataset.setting]:el.checked});state.settings=settings;document.body.classList.toggle('large-text',settings.largeText);if(el.dataset.setting==='cloudConsent')render();toast('已按你的习惯记好了'); }catch(e){el.checked=!el.checked;toast(e.message);}finally{el.disabled=false;} })); }
function bindFilters() { $('#timeline-search').addEventListener('input',e=>{filters.query=e.target.value;$('#timeline-results').innerHTML=timelineResults();});$('#theme-filter').addEventListener('change',e=>{filters.theme=e.target.value;$('#timeline-results').innerHTML=timelineResults();});$('#privacy-filter').addEventListener('change',e=>{filters.privacy=e.target.value;$('#timeline-results').innerHTML=timelineResults();}); }
async function saveProfile(e) { e.preventDefault();const form=e.currentTarget; const button=$('button',form);button.disabled=true;try{state.settings=await mutate('/settings','PATCH',{name:form.elements.name.value.trim(),birthYear:form.elements.birthYear.value?Number(form.elements.birthYear.value):null});render();toast('记住了，以后就这样称呼你');}catch(err){toast(err.message);button.disabled=false;} }

function showModal(title,body,footer='',cls='') {
  if(!modalRoot.firstElementChild)previousFocus=document.activeElement;
  modalRoot.innerHTML=`<div class="overlay"><section class="modal ${cls}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-head"><h2 id="modal-title">${title}</h2><button class="icon-button" data-action="close-modal" aria-label="关闭">${icon('close')}</button></header><div class="modal-body">${body}</div>${footer?`<footer class="modal-footer">${footer}</footer>`:''}</section></div>`;
  app.inert=true;document.body.classList.add('modal-open'); document.body.style.overflow='hidden';
  $('.modal').addEventListener('keydown',trapFocus);
  requestAnimationFrame(()=>$('.modal [autofocus],.modal .icon-button')?.focus());
}
function trapFocus(e) {
  if(e.key!=='Tab')return;
  const els=$$('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select,summary,[tabindex="0"]',$('.modal')).filter(el=>el.getClientRects().length);
  const first=els[0],last=els.at(-1); if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
}
async function closeModal(force=false) {
  if(draft?.saving)return;
  if(!force&&modalType==='confirm'&&draft){renderCompose();return;}
  if(!force&&modalType==='compose'&&(draft?.text.trim()||draft?.blob||draft?.recording||draft?.stoppingRecording)) {
    confirmModal('先收起这段讲述？','还没有保存。你可以回去保存，或放下这次讲述。','放下这次讲述',async()=>{await cleanupDraft();await closeModal(true);},()=>renderCompose());return;
  }
  await cleanupDraft();modalType=null;selectedStory=null;modalRoot.innerHTML='';app.inert=false;document.body.classList.remove('modal-open');document.body.style.overflow='';if(previousFocus?.isConnected)previousFocus.focus();else $('#main')?.focus();
}
function confirmModal(title,text,action,onConfirm,onCancel=null) {
  modalType='confirm';showModal(title,`<p>${text}</p>`,`<button class="button" id="confirm-cancel">返回</button><button class="button danger" id="confirm-accept">${action}</button>`,'error-modal');
  $('#confirm-cancel').onclick=()=>onCancel?onCancel():closeModal(true);$('#confirm-accept').onclick=async()=>{ $('#confirm-accept').disabled=true;try{await onConfirm();}catch(e){toast(e.message);$('#confirm-accept').disabled=false;} };
}
function openCompose({record=false,topic='',log=[]}={}) {
  window.speechSynthesis?.cancel();
  draft={text:'',submissionId:crypto.randomUUID(),topic,log,excluded:!state.settings.includeByDefault,dialogue:state.settings.dialogue,blob:null,blobUrl:null,audioId:null,recording:false,elapsed:0,saving:false,interim:'',transcriptPrefix:''};renderCompose();if(record)startRecording();
}
function renderCompose() {
  modalType='compose';
  const hasAudio=!!draft.blob;
  showModal('今天，慢慢说',`${draft.log.length?`<div class="dialogue-log">${draft.log.map(l=>`<div class="log-item"><strong>${l.role==='user'?'你':'小光 · AI 助手'}</strong>${escape(l.text)}</div>`).join('')}</div>`:''}${draft.topic?`<div class="compose-hint">${icon('leaf')}${escape(draft.topic)}<br>也可以聊别的，你说什么都可以。</div>`:''}<div class="record-stage ${draft.recording?'is-recording':''}" id="record-stage"><span class="mini-pill"><span class="status-dot"></span>${currentMode()}</span><button class="mic-button" id="record-toggle" aria-label="${draft.recording?'结束录音':'开始录音'}">${icon(draft.recording?'stop':'mic')}</button><span class="time-counter" id="record-time">${formatTime(draft.elapsed)}</span><p id="record-status">${draft.recording?'我在听。说完后，再点一下。':hasAudio?'这段原声已经录好，可以回听。':'点一下录音，或者直接写在下面。'}</p>${hasAudio?`<audio controls src="${draft.blobUrl}"></audio>`:''}</div><label class="compose-hint" for="draft-text">${hasAudio?'看一眼文字，也可以补充或修改。':'说过的话，或者想写下的话。'}</label><textarea class="compose-text" id="draft-text" maxlength="8000" placeholder="今天突然想起来，小时候……">${escape(draft.text)}</textarea><div class="word-count"><span id="draft-count">${draft.text.length}</span> / 8000</div><div class="compose-options"><label class="check-label"><input type="checkbox" id="exclude-story" ${draft.excluded?'checked':''}>不纳入故事书</label><label class="toggle"><span>让小光接着问</span><input type="checkbox" id="draft-dialogue" ${draft.dialogue?'checked':''} aria-label="本次讲述开启问答"></label></div><div class="compose-options"><label class="check-label"><input type="checkbox" id="draft-speech" ${state.settings.browserSpeech?'checked':''}>边说边转文字</label></div><p class="record-note">转文字可能由浏览器的云端语音服务处理。不开启也能保存原声。排除的故事仍留在你的时光长廊中，不会用于成书及导出。单次录音最多 5 分钟。</p><p class="error-text" id="compose-error" role="alert"></p>`,`<button class="button" data-action="close-modal">先歇一会儿</button><button class="button primary" id="save-memory">${icon('check')}把这段话收好</button>`);
  $('#draft-text').addEventListener('input',e=>{draft.text=e.target.value;$('#draft-count').textContent=draft.text.length;});
  $('#exclude-story').onchange=e=>draft.excluded=e.target.checked;$('#draft-dialogue').onchange=e=>draft.dialogue=e.target.checked;
  setupSpeechPanel();
  $('#draft-speech').onchange=async e=>{const active=draft;e.target.disabled=true;try{state.settings=await mutate('/settings','PATCH',{browserSpeech:e.target.checked});if(draft===active){if(active.recording){if(e.target.checked)startRecognition();else await active.speech?.stop();}if(!e.target.checked)active.speechState=null;updateSpeechUI();}}catch(err){e.target.checked=!e.target.checked;showComposeError(err.message);}finally{e.target.disabled=false;}};
  $('#record-toggle').onclick=async()=>draft.recording?stopRecording():startRecording();$('#save-memory').onclick=saveMemory;
}
function formatTime(sec) { return `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`; }
function showComposeError(message) { const el=$('#compose-error');if(el){el.textContent=message;if(message.includes('登录已过期')){const a=document.createElement('a');a.href='/login.html';a.target='_blank';a.rel='noopener';a.textContent=' 在新标签页登录';el.append(a);}el.classList.add('visible');}else toast(message); }
async function startRecording() {
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){showComposeError('当前浏览器不支持录音。可以直接写几句，或换用支持录音的浏览器。');return;}
  if(draft.blob){showComposeError('这段原声已经录好。先保存它，再说下一段吧。');return;}
  const active=draft;const button=$('#record-toggle');button.disabled=true;
  try {
    window.speechSynthesis?.cancel();
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
    if(modalType!=='compose'||draft!==active){stream.getTracks().forEach(t=>t.stop());return;}
    draft.stream=stream;const mime=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg'].find(m=>MediaRecorder.isTypeSupported(m));
    const recorder=new MediaRecorder(stream,mime?{mimeType:mime}:{}); draft.recorder=recorder;draft.chunks=[];draft.bytes=0;draft.recording=true;draft.elapsed=0;
    recorder.ondataavailable=e=>{if(e.data.size){active.chunks.push(e.data);active.bytes+=e.data.size;if(draft===active&&active.bytes>11*1024*1024)stopRecording();}};
    recorder.start(1000);renderCompose();
    recordingTimer=setInterval(()=>{if(!draft)return;draft.elapsed++;const el=$('#record-time');if(el)el.textContent=formatTime(draft.elapsed);if(draft.elapsed>=300)stopRecording();},1000);
    if(state.settings.browserSpeech)startRecognition();
  }catch(e){showComposeError(e.name==='NotAllowedError'?'录音权限没有打开。请在浏览器地址栏允许使用麦克风，也可以先打字留下这段话。':'暂时无法使用麦克风，请检查设备连接，或直接写几句。');}finally{if($('#record-toggle'))$('#record-toggle').disabled=false;}
}
function startRecognition() {
  const active=draft;if(!active?.recording)return;
  active.speech?.dispose();
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const options={createRecognition:Recognition?()=>new Recognition():null,stream:active.stream,
    onText:result=>{if(draft!==active)return;active.text=result.text;active.interim=result.interimText;const el=$('#draft-text');if(el){el.value=result.text;$('#draft-count').textContent=result.text.length;}updateSpeechUI();},
    onStatus:status=>{if(draft!==active)return;active.speechState=status;updateSpeechUI();},
    onComplete:result=>{if(draft===active)active.transcriptId=result.transcriptId;},
  };
  if(state.settings.speechMode==='shanghai') {
    if(!state.settings.asrCloudConsent || !state.speech?.shanghaiConfigured){active.speechState={phase:'error',message:'请先在“陪伴与设置”配置上海话服务并开启独立语音授权。原声仍在录制。'};updateSpeechUI();return;}
    active.speech=new CloudSpeech(options);
  }else active.speech=new RealtimeSpeech(options);
  active.speech.start(active.text);
}
function setupSpeechPanel() {
  const panel=document.createElement('div');panel.className='speech-panel';panel.id='speech-panel';
  panel.innerHTML=`<div class="speech-panel-heading"><span class="speech-status-dot" aria-hidden="true"></span><span id="speech-status" role="status" aria-live="polite"></span><button type="button" class="text-button" id="speech-retry" hidden>重试转写</button></div><p id="speech-preview" class="speech-preview"></p><p id="speech-help" class="speech-help"></p>`;
  $('#draft-text').before(panel);$('#speech-retry').onclick=()=>startRecognition();updateSpeechUI();
}
function updateSpeechUI() {
  if(!draft||!$('#speech-panel'))return;
  const cloud=state.settings.speechMode==='shanghai';
  const supported=cloud?!!window.AudioWorkletNode:!!(window.SpeechRecognition||window.webkitSpeechRecognition);
  const enabled=state.settings.browserSpeech;
  const status=draft.speechState||(enabled?{phase:supported?'idle':'unsupported',message:supported?'实时转写已就绪，点录音即可开始':'此浏览器不支持实时转写，请用 Chrome 或 Edge 打开'}:{phase:'off',message:'实时转写未开启'});
  $('#speech-panel').dataset.phase=status.phase;$('#speech-status').textContent=status.message;
  $('#speech-preview').textContent=draft.interim?`正在辨认：${draft.interim.slice(-160)}`:'';
  $('#speech-help').textContent=cloud?'上海话由已配置的豆包语音服务识别，通常输出普通话。结束后等待最终修正，再复听校对。':'转写由浏览器语音服务提供，可能需要网络。文字可校对，原声也会单独保存。';
  const note=$('.record-note');if(note && cloud)note.textContent='开启独立语音授权后，录音会发送至豆包语音服务。原声与最终转写分别保留；文字需要人工校对。单次录音最多 5 分钟。';
  $('#speech-retry').hidden=!(draft.recording&&enabled&&status.phase==='error');
  $('#draft-text').readOnly=!!(draft.saving||draft.speech?.running||draft.speech?.stopping);
}
async function stopRecording() {
  if(draft?.stoppingRecording)return draft.stoppingRecording;
  if(!draft?.recording)return;const active=draft;clearInterval(recordingTimer);active.recording=false;
  if($('#record-toggle'))$('#record-toggle').disabled=true;
  const speechDone=active.speech?.stop()||Promise.resolve();
  const audioDone=new Promise(resolve=>{active.recorder.onstop=()=>{active.blob=new Blob(active.chunks,{type:active.recorder.mimeType||'audio/webm'});active.blobUrl=URL.createObjectURL(active.blob);active.stream?.getTracks().forEach(t=>t.stop());resolve();};active.recorder.stop();});
  active.stoppingRecording=Promise.all([speechDone,audioDone]).then(()=>{if(draft===active&&modalType==='compose'&&!active.saving)renderCompose();}).finally(()=>{active.stoppingRecording=null;});
  return active.stoppingRecording;
}
async function cleanupDraft() { if(!draft)return;await stopRecording();draft.stream?.getTracks().forEach(t=>t.stop());draft.speech?.dispose();if(draft.blobUrl)URL.revokeObjectURL(draft.blobUrl);draft=null;clearInterval(recordingTimer);window.speechSynthesis?.cancel(); }
async function saveMemory() {
  if(draft.saving)return;
  if(!draft.recording&&!draft.stoppingRecording&&!draft.blob&&!draft.text.trim()){showComposeError('先说一句、写几句，再把它收好。');$('#draft-text').focus();return;}
  draft.saving=true;const button=$('#save-memory');button.disabled=true;button.innerHTML='<span class="inline-loader"></span> 正在收好这段时光…';$('#record-toggle').disabled=true;
  $('#draft-text').readOnly=true;$$('.compose-options input').forEach(input=>input.disabled=true);
  try {
    await stopRecording();
    if(draft.blob&&!draft.audioId){const result=await api('/audio',{method:'POST',headers:{'Content-Type':draft.blob.type},body:draft.blob});draft.audioId=result.id;}
    if(!draft.text.trim()&&draft.audioId&&state.providers.asr&&state.settings.asrCloudConsent&&state.settings.speechMode!=='shanghai'){try{const r=await mutate('/transcribe','POST',{audioId:draft.audioId});draft.text=r.text;}catch{ /* Save the original audio even if transcription is unavailable. */ }}
    const result=await mutate('/memories','POST',{text:draft.text,audioId:draft.audioId,transcriptId:draft.transcriptId||null,included:!draft.excluded,dialogue:draft.dialogue,submissionId:draft.submissionId,contextSourceIds:[...new Set(draft.log.map(l=>l.sourceId).filter(Boolean))]});
    const log=[...draft.log,{role:'user',sourceId:result.sourceId,text:draft.text||'（一段原声录音）'},...(result.response?[{role:'assistant',sourceId:result.sourceId,text:result.response.text}]:[])].slice(-6);
    draft.saving=false;const speak=state.settings.speakReplies;await cleanupDraft();bookData=null;await refresh();render();showSaved(result,log);if(speak&&result.response)speakText(result.response.text);
  }catch(e){if(draft){draft.saving=false;renderCompose();showComposeError(e.message);}}
}
function showSaved(result,log) {
  result.warning=result.warning||result.response?.warning;
  modalType='saved';const stories=state.stories.filter(s=>result.storyIds.includes(s.id));
  showModal('这段时光，收好了',`<div class="success-badge">${icon('check')}原始讲述已保存，故事会按时间自动归位。</div>${result.response?`<div class="reply-header">${icon('leaf')}小光 · ${result.response.mode==='cloud'?'AI 倾听助手':'本地规则回应'}</div><div class="assistant-reply">${escape(result.response.text)}</div><button class="text-button" data-speak="${escape(result.response.text)}">${icon('volume')}听小光说</button>`:'<p class="muted">今天愿意说这些，就已经很好了。</p>'}${result.warning?`<div class="notice warm">${escape(result.warning)}</div>`:''}<div class="saved-heading">${result.mode==='cloud'?'AI 提取草稿':'本地规则整理'} · 你可以随时校对</div>${stories.map(s=>`<div class="saved-item">${icon(s.included?'book':'lock')}<div><strong>${escape(s.title)}</strong><span>${escape(s.timeLabel)} · ${s.included?'纳入故事书':'不纳入故事书'}</span></div><button data-story="${s.id}">看看</button></div>`).join('')}`,`<button class="button" data-action="close-modal">今天先聊到这</button><button class="button primary" id="continue-chat">${icon('mic')}接着聊聊</button>`);
  $('#continue-chat').onclick=()=>openCompose({log});
}
function speakText(text) { if(!window.speechSynthesis){toast('当前浏览器不支持朗读。');return;}speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang='zh-CN';utterance.rate=.85;speechSynthesis.speak(utterance); }
function openStory(id) {
  const s=state.stories.find(s=>s.id===id);if(!s)return;selectedStory=id;modalType='story';
  showModal(escape(s.title),`<div class="detail-meta"><span>${escape(s.timeLabel)}</span><span>${escape(s.theme)}</span><span>${s.status==='confirmed'?'讲述者已确认':'自动整理 · 待确认'}</span>${s.isDemo?'<span>虚构示例</span>':''}</div><div class="detail-content">${escape(s.content||'原声已保存。你可以在“校对故事”里补充文字。')}</div>${s.people.length?`<p class="muted small">${icon('people')}故事里的人：${escape(s.people.join('、'))}</p>`:''}<div class="settings-row"><label class="toggle"><span>纳入故事书与导出</span><input type="checkbox" id="story-included" ${s.included?'checked':''} aria-label="纳入故事书与导出"></label><p>关闭后，保留在时光长廊中，故事书和导出不会使用这段内容。</p></div><details class="original-details"><summary>${icon('shield')}查看原始讲述 · ${friendlyDate(s.createdAt)}留存</summary><p>${escape(s.original||'这段讲述只保存了录音，尚未转写。')}</p>${s.audioId?`<audio controls src="/api/audio/${s.audioId}"></audio>`:''}<p>原始证据不会被校对或 AI 改写覆盖。</p></details><div class="detail-actions"><button class="text-button" data-speak="${escape(s.content)}">${icon('volume')}听听这段故事</button><div><button class="button small" id="favorite-story">${icon('heart')}${s.favorite?'已珍藏':'特别珍藏'}</button><button class="button small" id="edit-story">${icon('edit')}校对故事</button></div></div>`,`<button class="button danger" id="delete-source">${icon('trash')}删除这段讲述</button>${s.status!=='confirmed'?'<button class="button primary" id="confirm-story">'+icon('check')+'确认整理无误</button>':'<button class="button primary" data-action="close-modal">收好了</button>'}`);
  $('#story-included').onchange=async e=>{e.target.disabled=true;try{await updateStory(id,{included:e.target.checked});openStory(id);toast(e.target.checked?'已纳入故事书':'已排除，不会用于成书或导出');}catch(err){e.target.checked=!e.target.checked;toast(err.message);e.target.disabled=false;}};
  $('#favorite-story').onclick=async()=>{await updateStory(id,{favorite:!s.favorite});openStory(id);};$('#edit-story').onclick=()=>editStory(id);
  $('#confirm-story')?.addEventListener('click',async()=>{await updateStory(id,{status:'confirmed'});openStory(id);toast('已确认，这段故事还是你的原话');});
  $('#delete-source').onclick=()=>{const count=state.stories.filter(x=>x.sourceId===s.sourceId).length;confirmModal('删除这段原始讲述？',`它关联的 ${count} 段故事、对话和录音也会删除。删除后无法恢复。`,'确定删除',async()=>{await api(`/sources/${s.sourceId}`,{method:'DELETE'});await closeModal(true);bookData=null;await refresh();render();if(view==='book')await loadBook();toast('这段讲述和关联内容已删除');},()=>openStory(id));};
}
async function updateStory(id,patch) { await mutate(`/stories/${id}`,'PATCH',patch);bookData=null;await refresh();render();if(view==='book'&&state.stats.included)await loadBook(); }
function editStory(id) {
  const s=state.stories.find(s=>s.id===id);modalType='edit';
  showModal('校对这一段故事',`<p class="compose-hint">改的是故事草稿，原话与录音会完整保留。年份不确定就留空。</p><form id="edit-story-form"><label class="field"><span>故事标题</span><input id="edit-title" type="text" maxlength="60" required value="${escape(s.title)}"></label><label class="field"><span>发生年份（选填）</span><input id="edit-year" type="number" min="1800" max="${new Date().getFullYear()+1}" value="${s.year??''}"></label><label class="field"><span>故事正文</span><textarea id="edit-content" class="compose-text" maxlength="8000">${escape(s.content)}</textarea></label><p class="error-text" id="edit-error" role="alert"></p></form>`,`<button class="button" id="edit-cancel">返回故事</button><button class="button primary" type="submit" form="edit-story-form">${icon('check')}保存校对</button>`);
  $('#edit-cancel').onclick=()=>openStory(id);$('#edit-story-form').onsubmit=async e=>{e.preventDefault();const button=$('[form="edit-story-form"]');button.disabled=true;try{await updateStory(id,{title:$('#edit-title').value.trim(),year:$('#edit-year').value?Number($('#edit-year').value):null,content:$('#edit-content').value,status:'confirmed'});openStory(id);toast('故事已更新，原始讲述保留不变');}catch(err){$('#edit-error').textContent=err.message;$('#edit-error').classList.add('visible');button.disabled=false;}};
}
async function loadBook() {
  try{bookData=await mutate('/book','POST',{});if(view==='book')render();if(bookData.warning)toast(bookData.warning);}catch(e){toast(e.message);if(view==='book'){$('.book-chapters').innerHTML='<div class="notice warm">暂时没能整理故事书，请稍后点击“重新整理”。</div>';}}
}
async function requireBook() { if(!bookData)await loadBook();return bookData; }
async function readBook() { const book=await requireBook();if(!book)return;modalType='reader';showModal('翻开我的故事书',`<div class="reader-cover"><div class="eyebrow">STORIES WORTH KEEPING</div><h2>把日子说给你听</h2><p>${escape(state.settings.name)} · 口述</p></div>${chaptersHTML(book)}`,`<button class="button" data-action="print-book">${icon('print')}打印 / 存为 PDF</button><button class="button primary" data-action="close-modal">合上，慢慢再看</button>`,'reader'); }
async function printBook() {
  const book=await requireBook();if(!book)return;
  $('#print-book').innerHTML=`<h1>把日子说给你听</h1><p class="print-author">${escape(book.author)} · 口述<br>由讲述原文整理，记忆细节待讲述者确认。</p>${book.chapters.map(c=>`<section class="print-chapter"><h2>${escape(c.period)} · ${escape(c.title)}</h2>${c.narrative?`<p>${escape(c.narrative)}</p>`:c.stories.map(s=>`<h3>${escape(s.title)}</h3><time>${escape(s.timeLabel)}</time><p>${escape(s.content||'（原声录音，尚未转写）')}</p>`).join('')}<p class="print-source">来源：${c.sourceIds.map(escape).join('，')}</p></section>`).join('')}`;
  window.print();
}
async function filmScript() {
  // Use currently included source text only. This is an editable shot list, not a rendered film.
  const book=await requireBook();if(!book)return;
  let n=0;const text='# 把日子说给你听 · 影像分镜草稿\n\n此文件是制作脚本，不是已生成视频。画面为建议，需本人核对并另行授权肖像、声音及影像制作。\n\n'+book.chapters.map(c=>`## ${c.period}\n\n`+c.stories.map(s=>`### 镜头 ${++n}：${s.title}\n\n- 时间：${s.timeLabel}\n- 画面建议：以留白、旧物或手绘场景呈现回忆，具体画面由讲述者确认。\n- 原文旁白：${s.content||'使用原声，待转写与确认。'}\n- 来源：${s.sourceId}\n`).join('\n')).join('\n');
  downloadText('拾光-影像分镜草稿.md',text);toast('分镜脚本已导出，内容仅来自已收录的故事');
}
function downloadText(name,text) { const url=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
function searchModal() {
  modalType='search';showModal('找一段时光',`<div class="search-modal"><label class="search-field">${icon('search')}<input autofocus type="search" id="global-search" placeholder="故事、人物，或一句记得的话…" aria-label="搜索所有故事"></label><div class="search-results" id="search-results"></div></div>`);
  const update=()=>{const query=$('#global-search').value.trim();const matches=state.stories.filter(s=>!query||[s.title,s.content,...s.people].join(' ').includes(query));$('#search-results').innerHTML=matches.length?matches.map(s=>`<button class="search-result" data-story="${s.id}"><strong>${escape(s.title)}</strong><small>${escape(s.timeLabel)} · ${escape(s.theme)}</small></button>`).join(''):'<p class="muted small">还没找到。试试其他关键词，或先说一段自己的故事。</p>';};$('#global-search').oninput=update;update();
}
async function loadDemo() { try{await mutate('/demo','POST',{});await refresh();render();toast('已载入 4 段虚构示例，随时可以清除');if(view==='book')await loadBook();}catch(e){toast(e.message);} }
function clearDemo() { confirmModal('清除示例故事？','只删除标记为示例的内容，你自己保存的讲述会保留。','清除示例',async()=>{const ids=[...new Set(state.stories.filter(s=>s.isDemo).map(s=>s.sourceId))];for(const id of ids)await api(`/sources/${id}`,{method:'DELETE'});await closeModal(true);bookData=null;await refresh();render();if(view==='book'&&state.stats.included)await loadBook();toast('示例已清除');}); }

document.addEventListener('click',async e=>{
  if(e.target.closest('.skip-link')){e.preventDefault();$('#main').focus();return;}
  const story=e.target.closest('[data-story]');if(story){openStory(story.dataset.story);return;}
  const topic=e.target.closest('[data-topic]');if(topic){openCompose({topic:topic.dataset.topic});return;}
  const person=e.target.closest('[data-person]');if(person){filters={query:person.dataset.person,theme:'',privacy:'',sort:'asc'};navigate('timeline');return;}
  const speak=e.target.closest('[data-speak]');if(speak){speakText(speak.dataset.speak);return;}
  const el=e.target.closest('[data-action]');if(!el||el.disabled)return;
  try{switch(el.dataset.action){
    case 'record':openCompose({record:true});break;case 'write':openCompose();$('#draft-text').focus();break;
    case 'close-modal':await closeModal();break;case 'search':searchModal();break;
    case 'large-text':state.settings=await mutate('/settings','PATCH',{largeText:!state.settings.largeText});render();toast(state.settings.largeText?'字已经放大了':'已恢复常用字号');break;
    case 'demo':el.disabled=true;await loadDemo();break;case 'clear-demo':clearDemo();break;
    case 'refresh-topics':topicOffset=topicOffset===0?3:0;$('#topics').innerHTML=renderTopics();break;
    case 'sort':filters.sort=filters.sort==='asc'?'desc':'asc';render();break;
    case 'regenerate':el.disabled=true;bookData=null;await loadBook();break;
    case 'read-book':await readBook();break;case 'print-book':await printBook();break;case 'film-script':await filmScript();break;
  }}catch(err){toast(err.message);el.disabled=false;}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modalType)closeModal();if((e.key==='Enter'||e.key===' ')&&e.target.matches('.memory-card')){e.preventDefault();openStory(e.target.dataset.story);}});
window.addEventListener('hashchange',()=>{const next=location.hash.slice(1)||'home';if(next!==view)navigate(next);});
window.addEventListener('beforeunload',e=>{if(draft&&(draft.text.trim()||draft.recording||draft.blob)){e.preventDefault();e.returnValue='';}});
window.addEventListener('afterprint',()=>{const el=$('#print-book');if(el)el.innerHTML='';});
try { if(await ensureSession()){await refresh();render();if(view==='book'&&state.stats.included)await loadBook();} }
catch { app.innerHTML='<div class="loading-page">还没连上拾光<span>请确认后端已经启动，然后刷新页面。启动方法：在项目目录运行 npm start。</span><a class="button" href="/">重新打开</a></div>'; }
