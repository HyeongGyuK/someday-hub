(() => {
'use strict';
const C = window.HUB_CONFIG || {};
// 공연마다 다른 내용은 show.js 에 있어요 (이 파일은 킹키부츠·썸데이가 똑같아요)
const SHOW = window.SHOW || {};
const SP = SHOW.store || '';            // 기기 저장소 이름 앞에 붙는 말 (공연끼리 섞이지 않게)
const EX = SHOW.ex || {};
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';

// ---- 탭(섹션) 정의: 필드 = [키, 이름, 입력형식] ----
const S = {
  schedule: { label:'일정', sort:'date', hidden:['nid','nsig','mt'], fields:[['date','날짜','date'],['start','시작','time'],['end','종료','time'],['title','내용 (예: 7회차 연습)','text'],['place','장소','text'],['kind','종류','select:|정규 연습|팀 연습|공연'],['target',`대상 (예: ${EX.target || 'C팀'})`,'text'],['attend','참석 (예: 15/20)','text'],['numbers',`진행 넘버 (예: ${EX.numbers || '3, 9'})`,'text'],['note','메모','textarea']] },
  notes:    { label:'연습노트', sort:'date', desc:true, hidden:['at'], fields:[['date','날짜','date'],['title','제목 (예: 12/20 연출 노트)','text'],['body','내용','textarea'],['who','쓴 사람','text'],['pin','📌 공지로 맨 위에 고정','check']] },
  score:    { label:SHOW.musicLabel || '음악', sort:'no', drive:true, fields:[['no','번호','text'],['title','곡 제목','text'],['drive','악보 드라이브 링크','url'],['audio','음원 드라이브 링크','url'],['note','메모','textarea']] },
  videos:   { label:'연습영상', sort:'date', desc:true, drive:true, hidden:['src','web','notion'], fields:[['date','날짜','date'],['title','제목','text'],['url','영상 링크 (드라이브·유튜브)','url'],['numbers','관련 넘버 (예: 4, 7 — 악보·음악에 연결돼요)','text'],['marks',`구간 메모 (한 줄에 하나씩, 예: 2:30 ${EX.mark || '등장'})`,'textarea']] },
  staging:  { label:'동선·대본', custom:true, fields:[] },
  practice: { label:'대사 연습', custom:true, fields:[] },
  cues:     { label:'큐시트', custom:true, hideTab:true, fields:[] },
  report:   { label:'연습 리포트', custom:true, hideTab:true, fields:[] },
  cast:     { label:'캐스팅', sort:'no', fields:[['no','순서','text'],['role','배역','text'],['a',(SHOW.castCols || {}).a || 'A팀','text'],['b',(SHOW.castCols || {}).b || 'B팀','text'],['c',(SHOW.castCols || {}).c || 'C팀','text'],['all','전 팀 공통 (팀 구분 없을 때)','text'],['note','비고','text']] },
  shows:    { label:'공연일정', sort:'date', table:true, fields:[['date','날짜','date'],['time','시간','time'],['venue','장소','text'],['note','메모','text']] },
  feedback: { label:'건의함', hideTab:true, sort:'date', desc:true, hidden:['at'], fields:[['kind','종류','select:문제 신고|건의|질문'],['title','제목 (예: 아이폰에서 녹음이 안 돼요)','text'],['body','자세히 (어느 화면에서, 무엇을 눌렀더니 어떻게 됐는지)','textarea'],['who','이름','text'],['device','기기 (예: 아이폰 15 사파리)','text'],['status','처리','select:접수|확인 중|해결'],['date','날짜','date']] },
  showday:  { label:'공연 당일', sort:'no', fields:[['kind','구분','select:콜타임|리허설·순서|의상|소품|퀵체인지|기타'],['date','날짜 (비우면 매회 공통)','date'],['time','시간 (예: 12:30)','text'],['title','내용','text'],['who',`배역·담당 (예: ${EX.who || '주인공'})`,'text'],['scene','장면 (언제 쓰는지)','text'],['note','메모','textarea'],['no','순서 (정렬용 숫자)','text']] },
  archive:  { label:'공연 기록', hideTab:true, sort:'date', desc:true, fields:[['kind','종류','select:사진·영상|커튼콜·순서|후기|자료|기타'],['date','날짜','date'],['title','제목 (예: 1/30 첫공 사진)','text'],['url','링크 (구글 포토·드라이브·유튜브)','url'],['body','내용','textarea'],['who','올린 사람','text']] },
  info:     { label:'정보·링크', sort:'label', drive:true, table:true, fields:[['label','항목','text'],['value','내용','text'],['url','링크','url']] },
};
const SETTINGS = { label:'기본 정보', fields:[['venue','연습실 이름','text'],['director','팀 · 연출','text'],['map','지도 링크','url'],['folder','팀 공용 드라이브 폴더 링크','url'],['m_label','D-day 항목 이름 (예: 중간 점검)','text'],['m_date','D-day 항목 날짜','date'],['archived','🗄 기록 보관 모드 (공연이 끝나면 "보관 중" — 편집·노션 연동이 멈춰요)','select:|보관 중']] };
// 기록 보관 모드: 공연이 끝난 뒤 읽기 전용. 공연 기록·건의함만 계속 쓸 수 있어요
const ARCH_OPEN = ['archive', 'feedback'];
const isArch = () => String(one('settings')?.data?.archived || '').trim() === '보관 중';
const canEdit = sec => !isArch() || ARCH_OPEN.includes(sec);
const PRIVATE  = { label:'비공개 정보 (팀원만 보임)', fields:[['door','연습실 비밀번호','text'],['memo','기타 메모','textarea']] };
const STAGING_V = 3;  // staging.html을 바꿔 올릴 때 숫자를 올려주세요
const PRACTICE_V = 20;
const CUES_V = 1;    // cuesheet.html을 바꿔 올릴 때 숫자를 올려주세요
const MUSIC_V = 4;   // music.html을 바꿔 올릴 때 숫자를 올려주세요 // practice.html을 바꿔 올릴 때 숫자를 올려주세요
const TABS = [['home','홈'], ...Object.entries(S).filter(([k,v]) => !v.hideTab).map(([k,v]) => [k, v.label])];

let items = [], authed = true, pw = '';
const API = C.scriptUrl || '';
try { pw = sessionStorage.getItem(SP + 'hub-pw') || ''; } catch (e) {}
// 여러 명이 동시에 저장해서 서버가 바쁘면("잠시 후 다시") 조금 기다렸다 자동으로 다시 보내요
async function api(body) {
  for (let n = 0; ; n++) {
    let j = null;
    try { const r = await fetch(API, { method: 'POST', body: JSON.stringify({ who: me().name || '', ...body, pw }) }); j = JSON.parse(await r.text()); }
    catch (e) { if (e instanceof TypeError || n >= 3) throw e; }   // 응답이 깨졌으면(서버 한도 초과) 다시
    if (j && !(j.error && j.retry)) { if (j.error) throw new Error(j.error); return j; }
    if (n >= 3) throw new Error(j?.error || '서버가 바빠요. 잠시 후 다시 시도해 주세요.');
    await new Promise(r => setTimeout(r, 1200 * 2 ** n + Math.random() * 1000));
  }
}

// ---- 날짜 ----
const DOW = '일월화수목금토';
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const pd = s => { const m = String(s || '').match(/^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/); return m ? new Date(+m[1], m[2]-1, +m[3]) : null; };
const iso = s => { const d = pd(s); return d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` : s; };
const fmt = s => { const d = pd(s); return d ? `${d.getMonth()+1}.${d.getDate()}(${DOW[d.getDay()]})` : '--.--'; };
const dday = s => { const d = pd(s); if (!d) return 'D-?'; const n = Math.round((d - today()) / 864e5); return n > 0 ? 'D-'+n : n === 0 ? 'D-DAY' : 'D+'+(-n); };
const time = d => [d.start, d.end].filter(Boolean).join('~');

// ---- 데이터 ----
const of = sec => items.filter(i => i.section === sec);
const one = sec => of(sec)[0];
const sorted = sec => { const s = S[sec], k = s.sort, v = x => String((k === 'date' ? iso(x.data[k]) : x.data[k]) ?? ''); return of(sec).slice().sort((a,b) => v(a).localeCompare(v(b), 'ko', {numeric:true}) * (s.desc ? -1 : 1)); };
const upcoming = () => sorted('schedule').filter(x => { const d = pd(x.data.date); return d && d >= today(); });

// ---- 나 (대사 연습에서 정한 이름·팀·배역, 이 기기에 저장된 진도) ----
const lp = k => { try { const v = localStorage.getItem(SP + 'lp-' + k); return v === null ? null : JSON.parse(v); } catch (e) { return null; } };
const me = () => ({ name: lp('myName') || '', team: lp('myTeam') || '', sum: lp('mySummary'), prog: lp('progress') || {} });
const SK = C.showKo || SHOW.name || '';   // 공유 글·캘린더에 쓰는 공연 이름
const teamWord = t => /^[ABC]$/.test(t || '') ? t + '팀' : '';
const mentionsTeam = (d, t) => { const w = teamWord(t); return !!w && Object.entries(d || {}).some(([k, v]) => k !== 'nsig' && k !== 'nid' && String(v).includes(w)); };
// 넘버 목록 (show.js)
const NUMS = SHOW.nums || {};
const mcode = n => 'M' + String(n).padStart(2, '0');
const numsIn = v => [...new Set(String(v || '').split(/[^0-9]+/).map(Number).filter(n => NUMS[n]))];
// 일정·영상 제목에서 넘버 알아보기 (show.js, 팀에서 쓰는 줄임말 포함)
const NUM_RE = SHOW.numRe || {};
// 일정의 "진행 넘버"(숫자나 곡 이름) → 넘버 목록. 진행 넘버가 비어 있으면 제목·메모에서 곡 이름을 찾아요
const schedNums = d => { const t = d.numbers || ''; const byNum = numsIn(t); const src = t || [d.title, d.note].join(' '); const byName = Object.keys(NUM_RE).map(Number).filter(n => NUM_RE[n].test(src)); return [...new Set([...byNum, ...byName])].sort((a, b) => a - b); };
const numChips = ns => ns.map(n => `<a class="numchip" href="#score:${n}">${mcode(n)} ${esc(NUMS[n])}</a>`).join('');
// 연습노트: 새 글 표시 (이 기기에서 마지막으로 연습노트를 본 뒤에 올라온 글)
const seenNotes = () => { try { return +localStorage.getItem(SP + 'hub-notes-seen') || 0; } catch (e) { return 0; } };
const isNew = i => +(i.data.at || 0) > seenNotes() && (i.data.who || '') !== me().name;
const newNotes = () => of('notes').filter(isNew);
const linkify = t => esc(t).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener" style="text-decoration:underline">${u}</a>`);

function notice(msg) { const n = $('#notice'); n.textContent = msg || ''; n.classList.toggle('hidden', !msg); }

let loading = false;
async function load() {
  if (!API || loading) return render();
  loading = true;
  try {
    let j;
    for (let n = 0; ; n++) {
      try { j = await (await fetch(API + '?pw=' + encodeURIComponent(pw))).json(); break; }
      catch (e) { if (n >= 2) throw e; await new Promise(r => setTimeout(r, 1500 * (n + 1) + Math.random() * 1000)); }
    }
    items = j.items || [];
    try { localStorage.setItem(SP + 'hub-cache', JSON.stringify(items.filter(i => i.section !== 'private'))); } catch (e) {}
    notice('');
  } catch (e) { notice('데이터를 불러오지 못했어요. 잠시 후 새로고침해 주세요.'); }
  loading = false;
  render();
}

// ---- 홈 ----
function renderHome() {
  const st = one('settings')?.data || {};
  const shows = sorted('shows').filter(x => pd(x.data.date));
  const marks = [[st.m_label || '중간 점검', st.m_date], ['첫공', shows[0]?.data.date], ['막공', shows.at(-1)?.data.date]];
  $('#ddays').innerHTML = marks.map(([n,d]) => `<div><span><b>${esc(n)}</b><small>${esc(fmt(d))}</small></span><span class="${pd(d)?'':'blank'}">${dday(d)}</span></div>`).join('');

  const up = upcoming();
  document.body.classList.toggle('archived', isArch());
  if (isArch()) {   // 공연이 끝난 뒤: 다음 연습 대신 공연 요약과 기록 바로가기
    const f = shows[0]?.data, l = shows.at(-1)?.data, fd = pd(f?.date);
    $('#ddays').innerHTML = '';
    $('#hero').innerHTML = `
    <div class="top"><span class="tag">ARCHIVE</span><span class="pill">기록 보관 중</span><span>${esc([f && fmt(f.date), l && l !== f && fmt(l.date)].filter(Boolean).join(' ~ '))}</span><span>· ${esc(f?.venue || st.venue || '')}</span></div>
    <div class="hrow">
      <div class="cal"><small>${fd ? fd.getFullYear() : ''}</small><strong>🎭</strong><small>${shows.length}회 공연</small></div>
      <div><h2>${esc(SHOW.name || C.show || '')} 공연을 마쳤어요</h2>
        <p>공연 기록 ${of('archive').length}개 · 연습영상 ${of('videos').length}개 · 연습노트 ${of('notes').length}개<br><span style="opacity:.75">사진·후기는 공연 기록에 계속 올릴 수 있어요</span></p></div>
      <div class="acts"><a class="btn" href="#archive">🎞 공연 기록</a><a class="btn w" href="#videos">연습영상 →</a></div>
    </div>`;
  } else {
  const nx = up[0]?.data, d = pd(nx?.date);
  $('#hero').innerHTML = `
    <div class="top"><span class="tag">NEXT CALL</span><span class="pill">예정</span>
      <span>${esc(nx ? time(nx) || '시간 미정' : '—')}</span><span>· ${esc(nx?.place || st.venue || '장소 미정')}</span>
      ${nx && mentionsTeam(nx, me().team) ? `<span class="pill">내 팀 ${esc(teamWord(me().team))} 포함</span>` : ''}
      <span class="pill o">연습 ${nx ? dday(nx.date) : 'D-?'}</span></div>
    <div class="hrow">
      <div class="cal"><small>${d ? d.getMonth()+1+'월' : '—'}</small><strong>${d ? d.getDate() : '--'}</strong><small>${d ? DOW[d.getDay()]+'요일' : ''}</small></div>
      <div><h2>${nx ? esc(fmt(nx.date) + (nx.title ? ' · ' + nx.title : '')) : '<span class="blank" style="color:#8f8a80">다음 연습 일정 없음</span>'}</h2>
        <p>${nx ? esc([nx.attend && '참석 ' + nx.attend, nx.numbers && '진행 ' + nx.numbers, nx.note].filter(Boolean).join(' · ') || `이번 주 포함 ${up.length}회 남음`) : '일정 탭에서 연습을 추가해주세요'}</p></div>
      <div class="acts"><a class="btn" href="#score">▶ 넘버 재생</a><a class="btn w" href="#schedule">일정 열기 →</a></div>
    </div>${nx && schedNums(nx).length ? `<div class="todaynums"><span>🎵 ${d && +d === +today() ? '오늘' : '이번'} 연습 넘버</span>${numChips(schedNums(nx))}</div>` : ''}`;
  }

  renderMe(); renderNotesHome();
  const showToday = shows.find(x => iso(x.data.date) === isoToday());
  let ban = $('#showBanner'); if (!ban) { ban = document.createElement('section'); ban.id = 'showBanner'; $('#ddays').after(ban); }
  ban.className = showToday ? 'showban' : 'hidden';
  ban.innerHTML = showToday ? `<b>🎭 오늘 공연이에요!</b><span>${esc(showToday.data.time || '')} ${esc(showToday.data.venue || '')}</span><button class="pbtn" data-act="showMode">🌙 공연 모드 열기</button>` : '';
  $('#scoreMeta').textContent = SHOW.musicMeta || `${Object.keys(NUMS).length}곡 · AR · MR`;
  $('#videoMeta').textContent = `${of('videos').length}개 · 날짜별 아카이브`;
  const sd = of('showday').length;
  const idx = [['▦','연습 일정',`${up.length}회 예정`,'schedule'],['✎','연습노트',`${of('notes').length}개${newNotes().length ? ` · 새 글 ${newNotes().length}` : ''}`,'notes'],['◫','동선 · 대본',SHOW.stagingLabel || '정리본','staging'],['🎤','대사 연습','상대역 읽어주기 · 채점 · 녹음','practice'],['📊','연습 리포트','장면별로 누가 얼마나 연습했는지','report'],['♙','캐스팅 표',`배역 ${of('cast').length}개 · A/B/C팀`,'cast'],['▤','공연 · 정기일정',shows.map(x=>fmt(x.data.date).replace(/\(.\)/,'')).join(' · ')||'—','shows'],['🎛','음향·조명 큐시트','노래·음향·조명 순서 · 진행 모드','cues'],['✓','공연 당일 시트',sd ? `${sd}개 항목` : '콜타임 · 의상 · 소품','showday'],['⚿','정보 · 링크',`${of('info').length}개`,'info'],['💬','건의함 · 문제 신고',`${of('feedback').filter(x => x.data.status !== '해결').length}건 처리 중`,'feedback'],['🎞','공연 기록',of('archive').length ? `${of('archive').length}개 · 사진 · 커튼콜 · 후기` : '공연 후 사진 · 후기 모아두기','archive'],['🕘','변경 기록','누가 무엇을 고쳤는지','log']];
  if (isArch()) { const k = idx.findIndex(x => x[3] === 'archive'); if (k > 0) idx.unshift(...idx.splice(k, 1)); }
  $('#index').innerHTML = idx.map(([i,n,m,h],k) => `<a class="item${k===idx.length-1&&idx.length%2?' full':''}" ${h === 'log' ? 'href="#" data-act="changelog"' : `href="#${h}"`}><span class="ic">${i}</span><b>${n}</b><small>${esc(m)}</small><small>→</small></a>`).join('');

  $('#venue').textContent = st.venue || '연습실 이름';
  $('#venue').classList.toggle('blank', !st.venue);
  $('#director').textContent = st.director || '팀 · 연출';
  const fo = safeUrl(st.folder); $('#folderBtn').href = fo || '#info'; $('#folderBtn').target = fo ? '_blank' : '';
  const map = safeUrl(st.map); $('#mapBtn').href = map || '#info'; $('#mapBtn').target = map ? '_blank' : '';
}

function renderMe() {
  const m = me(), s = m.sum, roles = (s && s.roles) || [];
  const box = $('#meCard');
  if (!m.name && !roles.length) {
    box.innerHTML = `<div class="me-hd"><span class="ic">🙋</span><div><b>내 홈</b><small>대사 연습에서 이름 · 팀 · 배역을 정하면 내 장면, 내 넘버, 대사 진도가 여기에 떠요.</small></div><a class="chip g" href="#practice">설정하러 가기 →</a></div>`;
    return;
  }
  const scenes = (s && s.scenes) || [], prog = m.prog;
  const rows = scenes.map(x => ({ ...x, p: prog[x.scene] })).sort((a, b) => (a.p ? a.p.best : -1) - (b.p ? b.p.best : -1));
  const done = rows.filter(x => x.p).length;
  const avg = done ? Math.round(rows.filter(x => x.p).reduce((a, x) => a + x.p.best, 0) / done) : 0;
  const songs = ((s && s.songs) || []).filter(n => NUMS[n]);
  box.innerHTML = `
    <div class="me-hd"><span class="ic">🙋</span><div><b>${esc(m.name || '이름 미정')}${teamWord(m.team) ? ` · ${esc(teamWord(m.team))}` : ''}</b><small>${roles.length ? esc(roles.join(', ')) : '배역을 아직 안 골랐어요'}</small></div><a class="chip" href="#practice">바꾸기</a></div>
    ${songs.length ? `<div class="me-sec"><small>🎵 내 넘버 ${songs.length}곡</small><div class="me-chips">${songs.map(n => `<a class="chip" href="#score:${n}">${mcode(n)} ${esc(NUMS[n])}</a>`).join('')}</div></div>` : ''}
    ${rows.length ? `<div class="me-sec"><small>📈 대사 진도 · 내 장면 ${rows.length}개 중 ${done}개 연습${done ? ` · 평균 최고 ${avg}%` : ''} <span class="blank">(이 기기 기록)</span></small>
      ${rows.slice(0, 4).map(x => `<button class="prow" data-act="practiceScene" data-scene="${esc(x.scene)}"><span class="pname">${esc(x.scene)}<small>내 대사 ${x.n}줄${x.p ? ` · ${x.p.times}번 연습` : ''}</small></span><span class="pbar"><i style="width:${x.p ? x.p.best : 0}%"></i></span><b>${x.p ? x.p.best + '%' : '아직'}</b></button>`).join('')}
      ${rows.length > 4 ? `<details><summary class="blank" style="font-size:12px;cursor:pointer;padding:4px 0">나머지 ${rows.length - 4}개 장면</summary>${rows.slice(4).map(x => `<button class="prow" data-act="practiceScene" data-scene="${esc(x.scene)}"><span class="pname">${esc(x.scene)}<small>내 대사 ${x.n}줄</small></span><span class="pbar"><i style="width:${x.p ? x.p.best : 0}%"></i></span><b>${x.p ? x.p.best + '%' : '아직'}</b></button>`).join('')}</details>` : ''}
      <small class="blank" style="display:block;margin-top:4px">약한 장면이 위에 있어요. 누르면 그 장면으로 대사 연습을 열어요.</small></div>` : ''}
    <div class="me-sec me-share"><label class="ckl" style="font-size:13px"><input type="checkbox" id="shareProg" ${lp('shareProgress') ? 'checked' : ''}> 📣 내 진도를 팀에 공유하기</label><button class="mini" data-act="teamProg">👥 팀 진도 보기</button></div>`;
}
async function pushProgress(off) {
  const m = me(); if (!m.name) { alert('대사 연습에서 이름을 먼저 정해 주세요.'); return false; }
  const rows = Object.entries(m.prog || {}).map(([scene, p]) => ({ scene, best: p.best, last: p.last, times: p.times, total: p.total, at: p.at }));
  await api({ action: 'progressSave', who: m.name, team: m.team, roles: (m.sum && m.sum.roles) || [], rows, off: !!off });
  return true;
}
async function teamProgDialog() {
  openDialog(`<h2>👥 팀 진도</h2><p class="blank" style="font-size:12.5px;margin:0 0 8px">대사 연습 진도를 공유한 사람만 보여요. 장면별 최고 점수 기준이에요.</p><div id="tpTeams" class="teams" style="padding:0 0 8px;border:0"></div><div id="tpList" class="trash">불러오는 중…</div>${buttons('닫기').replace('<button class="mini" value="cancel" formnovalidate>취소</button>', '')}`, async () => {});
  let j; try { j = await (await fetch(API + '?action=progress')).json(); } catch (e) { $('#tpList').textContent = '불러오지 못했어요.'; return; }
  const by = {}; (j.progress || []).forEach(r => { (by[r.who] = by[r.who] || { who: r.who, team: r.team, roles: r.roles, rows: [] }).rows.push(r); });
  const people = Object.values(by).map(p => ({ ...p, avg: Math.round(p.rows.reduce((a, r) => a + r.best, 0) / p.rows.length), at: Math.max(...p.rows.map(r => r.at)) }));
  let team = 'all';
  const draw = () => {
    const list = people.filter(p => team === 'all' || p.team === team).sort((a, b) => b.avg - a.avg);
    $('#tpTeams').innerHTML = [['all', '전체'], ['A', 'A팀'], ['B', 'B팀'], ['C', 'C팀']].map(([k, l]) => `<button type="button" class="team-chip t-${k === 'all' ? 'all' : k.toLowerCase()}" data-tp="${k}" aria-pressed="${team === k}">${l}</button>`).join('');
    $('#tpList').innerHTML = list.length ? list.map(p => `<details class="tp"><summary><span class="pname"><b>${esc(p.who)}</b><small>${esc([teamWord(p.team), p.roles].filter(Boolean).join(' · '))} · 장면 ${p.rows.length}개 · ${esc(whenTxt(p.at))}</small></span><span class="pbar"><i style="width:${p.avg}%"></i></span><b>${p.avg}%</b></summary>
      ${p.rows.sort((a, b) => a.best - b.best).map(r => `<div class="prow" style="cursor:default"><span class="pname">${esc(r.scene)}<small>${r.times}번 연습 · 최근 ${r.last}%</small></span><span class="pbar"><i style="width:${r.best}%"></i></span><b>${r.best}%</b></div>`).join('')}</details>`).join('')
      : '<div class="blank" style="padding:12px 0">아직 공유한 사람이 없어요. 홈의 "내 진도를 팀에 공유하기"를 켜 보세요.</div>';
    $('#tpTeams').querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { team = b.dataset.tp; draw(); });
  };
  draw();
}
function renderNotesHome() {
  const all = sortedNotes(), pins = all.filter(i => i.data.pin), rest = all.filter(i => !i.data.pin).slice(0, Math.max(0, 3 - pins.length));
  const show = [...pins, ...rest], nn = newNotes().length;
  $('#notesHome').innerHTML = `<div class="nh-hd"><b>✎ 연습노트 · 공지</b>${nn ? `<span class="newb">새 글 ${nn}</span>` : ''}<a class="blank" href="#notes" style="margin-left:auto;font-size:12px">전체 보기 →</a></div>` +
    (show.length ? show.map(i => `<a class="nh-row" href="#notes"><span>${i.data.pin ? '📌 ' : ''}${isNew(i) ? '<span class="newb">NEW</span> ' : ''}<b>${esc(i.data.title || '제목 없음')}</b></span><small>${esc(fmt(i.data.date))}${i.data.who ? ' · ' + esc(i.data.who) : ''}</small></a>`).join('')
      : '<div class="blank" style="padding:10px 0 2px;font-size:13px">연습이 끝나면 연출 노트나 수정사항을 남겨 주세요.</div>');
}
const sortedNotes = () => of('notes').slice().sort((a, b) => (!!b.data.pin - !!a.data.pin) || String(iso(b.data.date) || '').localeCompare(String(iso(a.data.date) || '')) || (+(b.data.at || 0) - +(a.data.at || 0)));

// ---- 공연 당일 모드: 어두운 화면 · 콜타임 카운트다운 · 큰 체크리스트 · 화면 켜짐 유지 ----
let showT = null, wake = null;
const isoToday = () => { const t = today(); return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`; };
function showModeOpen() {
  loadScenes();
  let box = $('#showMode');
  if (!box) { box = document.createElement('div'); box.id = 'showMode'; document.body.appendChild(box); }
  box.classList.remove('hidden'); document.body.style.overflow = 'hidden';
  try { navigator.wakeLock && navigator.wakeLock.request('screen').then(w => { wake = w; }).catch(() => {}); } catch (e) {}
  const draw = () => {
    const now = new Date(), td = isoToday(), m = me(), mine = new Set([...((m.sum && m.sum.roles) || []), m.name].filter(Boolean));
    const todays = of('showday').filter(i => !i.data.date || iso(i.data.date) === td);
    const at = i => { const h = hm(i.data.time); if (!h) return null; const d = new Date(now); d.setHours(h[0], h[1], 0, 0); return d; };
    const calls = todays.filter(i => at(i)).sort((a, b) => at(a) - at(b));
    const show = sorted('shows').find(x => iso(x.data.date) === td);
    if (show && hm(show.data.time)) calls.push({ id: 'show', data: { time: show.data.time, title: '🎭 공연 시작', kind: '공연' } });
    calls.sort((a, b) => at(a) - at(b));
    const next = calls.find(i => at(i) > now);
    const left = next ? Math.max(0, at(next) - now) : 0, hh = Math.floor(left / 3600e3), mm = Math.floor(left % 3600e3 / 60e3), ss = Math.floor(left % 60e3 / 1000);
    let ck = {}; try { ck = JSON.parse(localStorage.getItem(SP + 'hub-check') || '{}'); } catch (e) {}
    const mineRows = todays.filter(i => i.data.kind !== '콜타임' && i.data.kind !== '리허설·순서' && (!mine.size || [...mine].some(r => String(i.data.who || '').includes(r)) || !i.data.who));
    mineRows.sort((a, b) => (sceneIdx(a.data.scene) - sceneIdx(b.data.scene)) || String(a.data.no || '').localeCompare(String(b.data.no || ''), 'ko', { numeric: true }));
    const done = mineRows.filter(i => ck[i.id]).length;
    box.innerHTML = `<div class="sm-top"><b>🎭 ${esc(C.show || SHOW.en || '')} · 공연 모드</b><button class="sm-x" data-act="showModeClose">닫기 ✕</button></div>
      <div class="sm-clock">${pad2(now.getHours())}:${pad2(now.getMinutes())}<small>:${pad2(now.getSeconds())}</small></div>
      ${next ? `<div class="sm-next"><small>다음</small><b>${esc(next.data.time)} ${esc(next.data.title || '')}</b><span>${hh ? hh + '시간 ' : ''}${mm}분 ${pad2(ss)}초 남음</span></div>` : `<div class="sm-next"><small>오늘 남은 콜타임이 없어요</small></div>`}
      ${calls.length ? `<div class="sm-sec"><small>오늘 순서</small>${calls.map(i => `<div class="sm-row${at(i) <= now ? ' past' : ''}"><span>${esc(i.data.time)}</span>${esc(i.data.title || '')}</div>`).join('')}</div>` : ''}
      <div class="sm-sec"><small>${mine.size ? '내 준비물 · 의상 · 퀵체인지' : '준비물 · 의상 · 퀵체인지'} — ${done}/${mineRows.length} 완료</small>
        ${mineRows.map(i => `<label class="sm-ck${ck[i.id] ? ' done' : ''}"><input type="checkbox" class="sdck" data-ck="${i.id}" ${ck[i.id] ? 'checked' : ''}><span><b>${esc(i.data.title || '')}</b><small>${esc([i.data.scene ? '🎬 ' + sceneName(i.data.scene) : '', i.data.kind, i.data.who, i.data.note].filter(Boolean).join(' · '))}</small></span></label>`).join('') || '<div class="sm-row">공연 당일 탭에 의상·소품·퀵체인지를 넣으면 여기 체크리스트로 떠요.</div>'}</div>
      <p class="sm-foot">화면이 꺼지지 않게 해 둘게요 · 체크는 이 휴대폰에만 저장돼요</p>`;
  };
  draw(); clearInterval(showT); showT = setInterval(() => { if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest('#showMode label')) draw(); }, 1000);
}
function showModeClose() { clearInterval(showT); const b = $('#showMode'); if (b) b.classList.add('hidden'); document.body.style.overflow = ''; try { wake && wake.release(); } catch (e) {} wake = null; render(); }

// ---- 캘린더 (.ics · 구글 캘린더) ----
const pad2 = n => String(n).padStart(2, '0');
const hm = t => { const m = String(t || '').match(/(\d{1,2})\s*[:시]\s*(\d{2})?/); return m ? [+m[1], +(m[2] || 0)] : null; };
function evOf(i) {
  const d = i.data, dt = pd(d.date); if (!dt) return null;
  if (i.section === 'shows') return { id: i.id, dt, s: hm(d.time), e: null, title: `🎭 ${SK} 공연`, place: d.venue || '', desc: d.note || '' };
  let s = hm(d.start), e = hm(d.end);
  if (!s) { const r = String(d.title || '').match(/(\d{1,2})\s*~\s*(\d{1,2})시/); if (r) { s = [+r[1] < 9 ? +r[1] + 12 : +r[1], 0]; e = [+r[2] < 9 ? +r[2] + 12 : +r[2], 0]; } }
  return { id: i.id, dt, s, e, title: `${SK} · ${d.title || '연습'}`, place: d.place || one('settings')?.data.venue || '', desc: [d.numbers && '진행 ' + d.numbers, d.note].filter(Boolean).join('\n') };
}
const ymd = dt => `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}`;
const icsEsc = v => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function evTimes(ev) {
  if (!ev.s) { const n = new Date(ev.dt); n.setDate(n.getDate() + 1); return { allDay: true, a: ymd(ev.dt), b: ymd(n) }; }
  const e = ev.e || [Math.min(23, ev.s[0] + 3), ev.s[1]];
  return { allDay: false, a: `${ymd(ev.dt)}T${pad2(ev.s[0])}${pad2(ev.s[1])}00`, b: `${ymd(ev.dt)}T${pad2(e[0])}${pad2(e[1])}00` };
}
function ics(evs) {
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//IF Musical//${SHOW.slug || 'hub'}//KO`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEsc(SK + ' 연습'),
    'BEGIN:VTIMEZONE', 'TZID:Asia/Seoul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE'];
  evs.forEach(ev => {
    const t = evTimes(ev);
    L.push('BEGIN:VEVENT', `UID:${ev.id.replace(/[^\w:-]/g, '')}@${SHOW.slug || 'hub'}`, 'DTSTAMP:' + now,
      t.allDay ? `DTSTART;VALUE=DATE:${t.a}` : `DTSTART;TZID=Asia/Seoul:${t.a}`, t.allDay ? `DTEND;VALUE=DATE:${t.b}` : `DTEND;TZID=Asia/Seoul:${t.b}`,
      'SUMMARY:' + icsEsc(ev.title), ev.place ? 'LOCATION:' + icsEsc(ev.place) : '', ev.desc ? 'DESCRIPTION:' + icsEsc(ev.desc) : '', 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.filter(Boolean).join('\r\n');
}
function saveFile(text, name, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
const gcal = ev => { const t = evTimes(ev); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(ev.title)}&dates=${t.a}/${t.b}${t.allDay ? '' : '&ctz=Asia/Seoul'}&location=${encodeURIComponent(ev.place)}&details=${encodeURIComponent(ev.desc)}`; };
function calDialog(it) {
  if (it) {
    const ev = evOf(it); if (!ev) return notice('날짜가 없는 일정이에요.');
    openDialog(`<h2>📅 캘린더에 추가</h2><p style="margin:0 0 12px">${esc(fmt(it.data.date))} · ${esc(ev.title)}${ev.s ? '' : '<br><small class="blank">시간이 없어서 종일 일정으로 들어가요.</small>'}</p>
      <a class="pbtn" style="display:block;text-align:center;margin-bottom:8px" href="${esc(gcal(ev))}" target="_blank" rel="noopener">구글 캘린더에 추가 (안드로이드·PC)</a>
      <button type="button" class="pbtn l" style="width:100%" data-act="icsOne" data-id="${esc(it.id)}">아이폰 · 기타 캘린더 (.ics 파일)</button>${buttons('닫기').replace('<button class="mini" value="cancel" formnovalidate>취소</button>', '')}`, async () => {});
    return;
  }
  const evs = [...upcoming(), ...sorted('shows').filter(x => { const d = pd(x.data.date); return d && d >= today(); })].map(evOf).filter(Boolean);
  openDialog(`<h2>📅 일정을 캘린더에 한 번에 넣기</h2><p style="margin:0 0 12px">남은 연습 <b>${upcoming().length}개</b>와 공연 일정을 파일 하나로 받아요. 파일을 열면 휴대폰 캘린더에 추가돼요.</p>
    <p class="blank" style="font-size:12.5px;margin:0 0 12px">• 아이폰: 받은 파일을 누르면 "모두 추가"가 떠요.<br>• 안드로이드: 받은 파일을 열고 구글 캘린더를 고르세요. 잘 안 되면 일정마다 📅를 눌러 하나씩 넣을 수 있어요.<br>• 일정이 바뀌면 다시 받아서 넣어 주세요(같은 일정은 덮어써져요).</p>
    ${buttons(`📥 ${evs.length}개 받기 (.ics)`)}`, async () => { saveFile(ics(evs), `${SK} 연습일정 ${ymd(new Date())}.ics`, 'text/calendar'); });
}

// ---- 휴지통 ----
async function trashDialog() {
  openDialog(`<h2>🗑 휴지통</h2><p class="blank" style="font-size:12.5px;margin:0 0 10px">지운 항목은 30일 동안 여기 있어요. 되돌리면 원래 탭으로 돌아가요.</p><div id="trashList" class="trash">불러오는 중…</div>${buttons('닫기').replace('<button class="mini" value="cancel" formnovalidate>취소</button>', '')}`, async () => {});
  const fill = async () => {
    let j; try { j = await (await fetch(API + '?action=trash')).json(); } catch (e) { $('#trashList').textContent = '불러오지 못했어요. 잠시 후 다시 해 주세요.'; return; }
    const list = j.trash || [];
    if (j.error) { $('#trashList').textContent = j.error; return; }
    $('#trashList').innerHTML = list.length ? list.map(t => `<div class="trow"><span><b>${esc(t.title || t.data.title || '(제목 없음)')}</b><small>${esc(t.label)} · ${t.at ? new Date(t.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' 삭제' : ''}</small></span><button type="button" class="mini" data-act="restore" data-trash="${esc(t.trashId)}">되돌리기</button></div>`).join('') : '<div class="blank" style="padding:12px 0">휴지통이 비어 있어요.</div>';
  };
  fill(); trashFill = fill;
}
let trashFill = null;

// ---- 카톡 등으로 공유 ----
const siteUrl = h => location.origin + location.pathname + (h ? '#' + h : '');
function shareText(i) {
  const d = i.data, sec = i.section;
  if (sec === 'notes') return `[${SK} 연습노트] ${d.pin ? '📌 ' : ''}${d.title || ''}\n${[fmt(d.date), d.who].filter(Boolean).join(' · ')}\n\n${d.body || ''}`;
  if (sec === 'schedule') return `[${SK} 연습 일정] ${fmt(d.date)} ${time(d)}\n${d.title || '연습'}${d.place ? ' · ' + d.place : ''}${schedNums(d).length ? '\n🎵 ' + schedNums(d).map(n => mcode(n) + ' ' + NUMS[n]).join(', ') : ''}${d.note ? '\n' + d.note : ''}`;
  if (sec === 'showday') return `[공연 당일 · ${d.kind || '기타'}] ${d.time ? d.time + ' ' : ''}${d.title || ''}${d.who ? ' (' + d.who + ')' : ''}${d.scene ? ' · 🎬 ' + sceneName(d.scene) : ''}${d.date ? ' · ' + fmt(d.date) : ''}${d.note ? '\n' + d.note : ''}`;
  if (sec === 'videos') return `[${SK} 연습영상] ${fmt(d.date)} ${d.title || ''}\n${d.url || ''}${d.marks ? '\n' + parseMarks(d.marks).map(m => '⏱ ' + m.t + ' ' + m.label).join('\n') : ''}`;
  if (sec === 'archive') return `[${SK} 공연 기록] ${d.title || ''}${d.date ? ' · ' + fmt(d.date) : ''}\n${d.url || ''}${d.body ? '\n' + d.body : ''}`;
  return `${d.title || ''}`;
}
async function shareOut(text, hash) {
  const url = siteUrl(hash);
  try { if (navigator.share) { await navigator.share({ text: text + '\n\n' + url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text + '\n\n' + url); notice('📋 복사했어요. 카톡 대화방에 붙여넣기 하세요.'); }
  catch (e) { openDialog(`<h2>📤 공유할 내용</h2><p class="blank" style="font-size:12.5px;margin:0 0 8px">아래 글을 길게 눌러 복사한 뒤 카톡에 붙여넣으세요.</p><textarea style="min-height:200px" readonly>${esc(text + '\n\n' + url)}</textarea>${buttons('닫기').replace('<button class="mini" value="cancel" formnovalidate>취소</button>', '')}`, async () => {}); return; }
  setTimeout(() => notice(''), 3500);
}
const shareBtn = i => `<button class="mini" data-act="share" data-id="${i.id}" aria-label="카톡 등으로 공유" title="카톡 등으로 공유">📤</button>`;
function showdayShareAll() {
  const KINDS = ['콜타임', '리허설·순서', '의상', '소품', '퀵체인지', '기타'], list = of('showday');
  if (!list.length) return notice('공연 당일 시트가 비어 있어요.');
  const key = x => `${iso(x.data.date) || '0'} ${hm(x.data.time) ? pad2(hm(x.data.time)[0]) + pad2(hm(x.data.time)[1]) : '9999'} ${String(x.data.no || '').padStart(4, '0')}`;
  const kinds = KINDS.concat([...new Set(list.map(i => i.data.kind).filter(k => k && !KINDS.includes(k)))]);
  const txt = `[${SK} 공연 당일 시트]\n` + kinds.map(k => { const g = list.filter(i => (i.data.kind || '기타') === k).sort((a, b) => key(a).localeCompare(key(b))); return g.length ? `\n■ ${k}\n` + g.map(i => `· ${i.data.time ? i.data.time + ' ' : ''}${i.data.title || ''}${i.data.who ? ' (' + i.data.who + ')' : ''}${i.data.date ? ' ' + fmt(i.data.date) : ''}${i.data.note ? ' — ' + i.data.note.replace(/\n/g, ' ') : ''}`).join('\n') : ''; }).join('');
  shareOut(txt, 'showday');
}

// ---- 영상 구간 메모 ("2:30 OO 등장") ----
const secOf = t => { const p = String(t).split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
const tOf = n => { n = Math.max(0, Math.round(n)); const h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), x = n % 60; return h ? `${h}:${pad2(m)}:${pad2(x)}` : `${m}:${pad2(x)}`; };
function parseMarks(t) {
  return String(t || '').split(/\r?\n/).map(l => { const m = l.trim().match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-–·.)]?\s*(.*)$/); return m ? { s: secOf(m[1]), t: tOf(secOf(m[1])), label: m[2].trim() } : null; }).filter(Boolean).sort((a, b) => a.s - b.s);
}
const ytTime = new WeakMap();   // 미리보기로 재생 중인 유튜브의 현재 위치 (구간 추가할 때 자동으로 채워요)
window.addEventListener('message', e => {
  let host = ''; try { host = new URL(e.origin).hostname; } catch (err) { return; }
  if (!/youtube(-nocookie)?\.com$/.test(host)) return;
  let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
  const t = d && d.info && d.info.currentTime;
  if (typeof t !== 'number') return;
  document.querySelectorAll('.pv iframe').forEach(f => { if (f.contentWindow === e.source) ytTime.set(f, t); });
});
function ytListen(f) { f.addEventListener('load', () => { try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'hub', channel: 'widget' }), '*'); } catch (e) {} }); }
function openPreview(row, src) {
  const old = row.querySelector('.pv'); if (old) old.remove();
  const f = document.createElement('div'); f.className = 'pv';
  f.innerHTML = `<iframe src="${esc(src)}" allow="autoplay; fullscreen; encrypted-media" allowfullscreen></iframe>`;
  (row.querySelector('.main') || row).appendChild(f);
  if (/youtube/.test(src)) ytListen(f.querySelector('iframe'));
  return f;
}
function seekVideo(it, s, row) {
  const y = ytId(it.data.url);
  if (!y) { notice(`이 영상은 유튜브가 아니라서 바로 이동이 안 돼요. 재생한 뒤 ${tOf(s)}로 옮겨 주세요.`); setTimeout(() => notice(''), 5000); const pv = previewSrc(it.data.url); if (pv && !row.querySelector('.pv')) openPreview(row, pv); return; }
  const fr = row.querySelector('.pv iframe');
  if (fr && /youtube/.test(fr.src)) {
    try { fr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [s, true] }), '*'); fr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*'); return; } catch (e) {}
  }
  openPreview(row, `https://www.youtube.com/embed/${y}?enablejsapi=1&playsinline=1&autoplay=1&start=${Math.floor(s)}&origin=${encodeURIComponent(location.origin)}`);
}
function markDialog(it, row) {
  const fr = row && row.querySelector('.pv iframe'), cur = fr ? ytTime.get(fr) : null;
  openDialog(`<h2>⏱ 구간 메모 추가</h2><p class="blank" style="font-size:12.5px;margin:0 0 10px">${esc(it.data.title || '')}${cur != null ? '<br>지금 재생 중인 위치를 채워 뒀어요.' : '<br>▶ 미리보기로 재생하다가 누르면 지금 위치가 자동으로 들어가요.'}</p>
    <label>시간 (예: 2:30)<input name="t" value="${cur != null ? tOf(cur) : ''}" placeholder="2:30" inputmode="numeric" required></label>
    <label>메모<input name="label" placeholder="예: ${esc(EX.markLabel || EX.mark || '등장')}"></label>${buttons('추가')}`, async fd => {
    const t = String(fd.get('t') || '').trim().replace(/[.;]/g, ':').replace(/^(\d+)$/, '0:$1');
    if (!/^(\d{1,2}:)?\d{1,2}:\d{2}$/.test(t)) throw new Error('시간은 2:30 처럼 분:초로 써 주세요.');
    const label = String(fd.get('label') || '').trim();
    const lines = String(it.data.marks || '').split(/\r?\n/).filter(l => l.trim()).concat([`${tOf(secOf(t))} ${label}`.trim()]);
    const marks = parseMarks(lines.join('\n')).map(m => `${m.t} ${m.label}`.trim()).join('\n');
    await api({ action: 'save', section: 'videos', id: it.id, data: { ...it.data, marks } });
    await load();
  });
}

// ---- 변경 기록 ----
const fieldLabel = (sec, k) => { const f = ((S[sec] || (sec === 'settings' ? SETTINGS : null) || {}).fields || []).find(x => x[0] === k); return f ? f[1].replace(/\s*\(.*\)\s*$/, '') : k; };
let logCache = [], logSec = 'all';
async function changelogDialog() {
  openDialog(`<h2>🕘 변경 기록</h2><p class="blank" style="font-size:12.5px;margin:0 0 8px">사이트에서 추가·수정·삭제한 내용이 최근 순서로 남아요. 지운 건 🗑 휴지통에서 되돌릴 수 있어요.</p>
    <div class="teams" id="logChips" style="margin:0 0 8px"></div><div id="logList" class="trash">불러오는 중…</div>${buttons('닫기').replace('<button class="mini" value="cancel" formnovalidate>취소</button>', '')}`, async () => {});
  try { const j = await (await fetch(API + '?action=changelog&n=400')).json(); logCache = j.log || []; if (j.error) throw new Error(j.error); }
  catch (e) { $('#logList').textContent = '불러오지 못했어요. 잠시 후 다시 해 주세요.'; return; }
  logFill();
}
function logFill() {
  const secs = [...new Set(logCache.map(x => x.section))];
  if (!secs.includes(logSec)) logSec = 'all';
  $('#logChips').innerHTML = [['all', '전체'], ...secs.map(k => [k, logCache.find(x => x.section === k).label])].map(([k, l]) => `<button type="button" class="team-chip t-all" data-act="logSec" data-sec="${esc(k)}" aria-pressed="${logSec === k}">${esc(l)}</button>`).join('');
  const list = logCache.filter(x => logSec === 'all' || x.section === logSec);
  let day = '';
  const dv = (k, v) => k === 'date' ? (v ? fmt(v) : '(없음)') : k === 'pin' ? (v ? '고정' : '해제') : (v === '' ? '(없음)' : v);
  $('#logList').innerHTML = list.length ? list.map(x => {
    const dt = new Date(x.at), dk = dt.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short' });
    const head = dk !== day ? `<div class="logday">${esc(day = dk)}</div>` : '';
    const det = x.detail && typeof x.detail === 'object' ? Object.entries(x.detail).map(([k, [a, b]]) => `<div class="logdet"><b>${esc(fieldLabel(x.section, k))}</b> ${k === 'body' || k === 'marks' || k === 'note' ? '내용 바뀜' : `${esc(dv(k, a))} → ${esc(dv(k, b))}`}</div>`).join('') : '';
    const go = S[x.section] ? `#${x.section}` : x.section === 'staging' ? '#staging' : '';
    return head + `<div class="trow logrow"><span><b><span class="logact a-${esc(x.action)}">${esc(x.action)}</span> ${go ? `<a href="${go}" data-act="logGo">${esc(x.label)}</a>` : esc(x.label)}${x.title ? ' · ' + esc(x.title) : ''}</b><small>${dt.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} · ${esc(x.who || '이름 없음')}</small>${det}</span></div>`;
  }).join('') : '<div class="blank" style="padding:12px 0">아직 기록이 없어요.</div>';
}

// ---- 섹션 페이지 ----
const acts = i => authed && canEdit(i.section) ? `<span class="acts2"><button class="mini" data-act="edit" data-id="${i.id}">편집</button><button class="mini del" data-act="del" data-id="${i.id}">삭제</button></span>` : '';
const driveId = u => (String(u || '').match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{10,})/) || [])[1];
const ytId = u => (String(u || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/) || [])[1];
const previewSrc = u => { const d = driveId(u), y = ytId(u); return d ? `https://drive.google.com/file/d/${d}/preview` : y ? `https://www.youtube.com/embed/${y}?enablejsapi=1&playsinline=1&origin=${encodeURIComponent(location.origin)}` : ''; };
const link = (u, label) => {
  if (!safeUrl(u)) return '';
  const pv = previewSrc(u);
  return `<span class="links"><a class="file" href="${esc(u)}" target="_blank" rel="noopener">${driveId(u) ? '📎' : '↗'} ${esc(label || (driveId(u) ? '드라이브에서 열기' : '링크 열기'))}</a>${pv ? `<button class="file" data-act="preview" data-src="${esc(pv)}">▶ 미리보기</button>` : ''}</span>`;
};
const folderBtn = () => { const f = safeUrl(one('settings')?.data.folder); return f ? `<a class="pbtn l" href="${esc(f)}" target="_blank" rel="noopener">📁 공용 드라이브</a>` : ''; };

// 팀 구분 없는 배역: '전 팀 공통' 칸이 있거나, A·B·C 이름이 모두 같을 때
const common = d => d.all || (d.a && d.a === d.b && d.a === d.c ? d.a : '');
const TEAM = [['a','A팀','앙상블 B'],['b','B팀','앙상블 C'],['c','C팀','앙상블 A']];
let castTeam = 'all', sdMine = false, sdScene = false;
// ---- 장면 목록 (동선·대본 정리본의 탭 이름) — 공연 당일 시트를 장면 순서로 보기 ----
let SCENES = [], scenesAsked = false, stgStateP = null;
// 동선·대본: 팀 공유본(☁️)과 정리본 파일 중 최신 것
const stgState = () => stgStateP || (stgStateP = (async () => {
  await stagingPrepare();
  let st = null;
  try { if (window.__STAGING_SHARED_JSON__) st = JSON.parse(window.__STAGING_SHARED_JSON__); } catch (e) {}
  let file = null; try { file = stagingState(await (await fetch('staging.html?v=' + STAGING_V)).text()); } catch (e) {}
  if (!st || (file && (+file.lastSavedAt || 0) > (+st.lastSavedAt || 0))) st = file || st;
  return st;
})());
async function loadScenes() {
  if (scenesAsked) return; scenesAsked = true;
  try {
    const st = await stgState();
    SCENES = ((st && st.tabs) || []).map(t => htmlToText(t.tabName || t.title || '')).filter(Boolean);
    const f = S.showday.fields.find(x => x[0] === 'scene');
    if (f && SCENES.length) f[2] = 'select:|' + SCENES.join('|');
    if (location.hash.startsWith('#showday')) render();
  } catch (e) {}
}

// ---- 연습 리포트: 진도를 공유한 사람 기준, 장면별로 누가 얼마나 연습했는지 ----
let repTeam = 'all';
async function renderReport() {
  $('#page').innerHTML = `<div class="page-hd"><h1>연습 리포트<small>진도를 공유한 사람 기준 · 장면별 최고 점수</small></h1><button class="pbtn l" data-act="teamProg">👥 사람별 진도</button><button class="pbtn" data-act="repShare">📤 요약 공유</button></div><div id="rep" class="rep"><div class="empty">불러오는 중…</div></div>`;
  let prog = [], st = null;
  try { prog = (await (await fetch(API + '?action=progress')).json()).progress || []; } catch (e) {}
  try { st = await stgState(); } catch (e) {}
  if (!location.hash.startsWith('#report')) return;
  const box = $('#rep');
  if (!st) { box.innerHTML = '<div class="empty">동선·대본 정리본을 불러오지 못했어요.</div>'; return; }
  const S0 = parseScript(stateToScript(st).text), segs = songSegments(S0.lines);
  // 장면마다 나오는 배역과 넘버
  const scenes = S0.scenes.map(name => {
    const L = S0.lines.filter(l => l.scene === name);
    const roles = new Set(); L.forEach(l => { if (l.type === 'dialogue') tokens(l.role).forEach(t => { if (!GROUP.has(t) && !GROUP.has(t.toUpperCase())) roles.add(t); }); });
    const nums = [...new Set(segs.filter(g => S0.lines[g.start] && S0.lines[g.start].scene === name).map(g => g.num))];
    return { name, roles, nums, lines: L.filter(l => l.type === 'dialogue').length };
  }).filter(x => x.lines);
  const by = {}; prog.forEach(r => { (by[r.who] = by[r.who] || { who: r.who, team: r.team, roles: String(r.roles || '').split(/[,·/\s]+/).filter(Boolean), rows: {} }).rows[r.scene] = r; });
  const people = Object.values(by).filter(p => repTeam === 'all' || p.team === repTeam);
  const wk = Date.now() - 7 * 864e5, recent = people.filter(p => Object.values(p.rows).some(r => r.at >= wk)).length;
  const inScene = (p, sc) => p.roles.some(r => sc.roles.has(r));
  // 장면 이름이 바뀌어도 같은 번호(#04)면 같은 장면으로 봐요
  people.forEach(p => scenes.forEach(sc => { if (p.rows[sc.name]) return; const n = sceneNo(sc.name.replace(/^SCENE\s*/i, '')); const k = n === null ? null : Object.keys(p.rows).find(x => sceneNo(x.replace(/^SCENE\s*/i, '')) === n); if (k) p.rows[sc.name] = p.rows[k]; }));
  const shows = sorted('shows').filter(x => pd(x.data.date) && pd(x.data.date) >= today()), dd = shows[0] ? Math.round((pd(shows[0].data.date) - today()) / 864e5) : null;
  const rows = scenes.map(sc => {
    const who = people.filter(p => inScene(p, sc)), did = who.filter(p => p.rows[sc.name]);
    const avg = did.length ? Math.round(did.reduce((a, p) => a + p.rows[sc.name].best, 0) / did.length) : null;
    return { sc, who, did, avg, miss: who.filter(p => !p.rows[sc.name]), low: did.filter(p => p.rows[sc.name].best < 70) };
  });
  window.__REP__ = { rows, people, recent, dd };
  const teamChips = [['all', '전체'], ['A', 'A팀'], ['B', 'B팀'], ['C', 'C팀']].map(([k, l]) => `<button class="team-chip t-${k === 'all' ? 'all' : k.toLowerCase()}" data-act="repTeam" data-t="${k}" aria-pressed="${repTeam === k}">${l}</button>`).join('');
  if (!people.length) { box.innerHTML = `<div class="teams">${teamChips}</div><div class="empty">아직 진도를 공유한 사람이 없어요.<br><small>홈의 "내 정보"에서 <b>📣 내 진도를 팀에 공유하기</b>를 켜면, 대사 연습 점수가 여기 모여요.</small></div>`; return; }
  const color = v => v === null ? 'var(--mute)' : v >= 80 ? '#2b8a3e' : v >= 60 ? '#e67700' : '#c92a2a';
  const weak = rows.filter(r => r.who.length && (r.avg === null || r.avg < 60 || r.miss.length > r.who.length / 2));
  box.innerHTML = `<div class="teams">${teamChips}</div>
    <div class="rep-sum"><div><b>${people.length}</b><small>공유한 사람</small></div><div><b>${recent}</b><small>최근 7일 연습</small></div><div><b>${weak.length}</b><small>더 연습할 장면</small></div>${dd !== null ? `<div><b>D-${dd}</b><small>첫 공연</small></div>` : ''}</div>
    ${rows.map(r => `<div class="rep-row${weak.includes(r) ? ' weak' : ''}">
      <div class="rep-hd"><b>${esc(r.sc.name)}</b>${r.sc.nums.map(n => `<a class="chip" href="#score:${n}">M${n}</a>`).join('')}</div>
      <div class="rep-bar"><i style="width:${r.avg || 0}%;background:${color(r.avg)}"></i></div>
      <small>${r.who.length ? `나오는 사람 ${r.who.length}명 중 <b>${r.did.length}명</b> 연습 · 평균 <b style="color:${color(r.avg)}">${r.avg === null ? '—' : r.avg + '%'}</b>` : '공유한 사람 중 이 장면에 나오는 사람이 없어요'}</small>
      ${r.miss.length ? `<small class="rep-miss">아직 안 함: ${r.miss.map(p => esc(p.who)).join(', ')}</small>` : ''}
      ${r.low.length ? `<small class="rep-low">70% 아래: ${r.low.map(p => `${esc(p.who)} ${p.rows[r.sc.name].best}%`).join(', ')}</small>` : ''}
      <a class="blank rep-go" href="#practice" data-act="practiceScene" data-scene="${esc(r.sc.name)}">🎤 이 장면 연습 →</a></div>`).join('')}
    <p class="blank" style="font-size:12px">진도는 <b>대사 연습</b>에서 장면을 3줄 넘게 연습하면 기록돼요. 공유를 켠 사람만 보이고, 배역은 각자 대사 연습에서 고른 배역 기준이에요.</p>`;
}
function reportShare() {
  const R = window.__REP__; if (!R) return;
  const weak = R.rows.filter(r => r.who.length && (r.avg === null || r.avg < 60 || r.miss.length > r.who.length / 2));
  const txt = `[${SK} 연습 리포트${R.dd !== null ? ' · 첫 공연 D-' + R.dd : ''}]\n공유한 사람 ${R.people.length}명 · 최근 7일 연습 ${R.recent}명\n` +
    (weak.length ? '\n■ 더 연습하면 좋은 장면\n' + weak.map(r => `· ${r.sc.name} — 평균 ${r.avg === null ? '기록 없음' : r.avg + '%'}${r.miss.length ? ` (아직: ${r.miss.map(p => p.who).join(', ')})` : ''}`).join('\n') : '\n모든 장면이 고르게 연습되고 있어요 👏');
  shareOut(txt, 'report');
}
const sceneNo = v => { const m = String(v || '').match(/#?\s*(\d{1,2})/); return m ? +m[1] : null; };
// 장면 칸 값 → 정리본 순서 (이름이 그대로 같거나, 같은 번호로 시작하면)
const sceneIdx = v => {
  if (!v) return -1;
  let k = SCENES.indexOf(v); if (k >= 0) return k;
  const n = sceneNo(v); if (n === null) return 999;
  k = SCENES.findIndex(t => sceneNo(t) === n); return k >= 0 ? k : 500 + n;
};
const sceneName = v => { const k = sceneIdx(v); return k >= 0 && k < SCENES.length ? SCENES[k] : v; };
try { castTeam = localStorage.getItem(SP + 'hub-team') || ({ A: 'a', B: 'b', C: 'c' })[me().team] || 'all'; sdMine = localStorage.getItem(SP + 'hub-sdmine') === '1'; sdScene = localStorage.getItem(SP + 'hub-sdscene') === '1'; } catch (e) {}
const RENDER = {
  cast: list => {
    const shown = castTeam === 'all' ? TEAM : TEAM.filter(t => t[0] === castTeam);
    const chips = [['all','전체 보기'], ...TEAM.map(t => [t[0], t[1]])].map(([k, l]) =>
      `<button class="team-chip t-${k}" data-act="team" data-team="${k}" aria-pressed="${castTeam === k}">${l}</button>`).join('');
    return `<div class="teams">${chips}<span class="blank">내 팀만 골라 볼 수 있어요</span></div>
    <table class="cast${castTeam === 'all' ? '' : ' one'}"><thead><tr><th>배역</th>${shown.map(t => `<th class="t-${t[0]}"><span class="dot"></span>${t[1]} <small>${t[2]}</small></th>`).join('')}<th>비고</th>${authed ? '<th></th>' : ''}</tr></thead><tbody>${
      list.map(i => `<tr><td class="c-role">${esc(i.data.role)}</td>${common(i.data) ? `<td class="team t-all" colspan="${shown.length}" data-l="전 팀">${esc(common(i.data))}</td>` : shown.map(t => `<td class="team t-${t[0]}" data-l="${t[1]}">${esc(i.data[t[0]])}</td>`).join('')}<td class="c-note" data-l="비고">${esc(i.data.note)}</td>${authed ? `<td class="c-act">${acts(i)}</td>` : ''}</tr>`).join('')
    }</tbody></table>`;
  },
  schedule: list => list.map(i => { const d = i.data, dt = pd(d.date); return `<div class="row${dt && dt < today() ? ' past' : ''}">
    <div class="cal"><small>${dt ? dt.getMonth()+1+'월' : '—'}</small><strong>${dt ? dt.getDate() : '--'}</strong><small>${dt ? DOW[dt.getDay()] : ''}</small></div>
    <div class="main"><b>${esc(d.title || '연습')} <span class="blank" style="font-weight:400">${esc(dday(d.date))}</span>${mentionsTeam(d, me().team) ? ` <span class="myteam">내 팀</span>` : ''}</b>
    <small>${esc([time(d), d.place, d.kind && d.kind !== '정규 연습' ? d.kind : '', d.target && '대상 ' + d.target, d.attend && '참석 ' + d.attend, d.numbers && '진행 ' + d.numbers].filter(Boolean).join(' · '))}${d.note ? '\n' + esc(d.note) : ''}</small>${schedNums(d).length ? `<div class="numrow">${numChips(schedNums(d))}</div>` : ''}</div>${dt && dt >= today() ? `<button class="mini" data-act="cal" data-id="${i.id}" aria-label="캘린더에 추가">📅</button>${shareBtn(i)}` : ''}${acts(i)}</div>`; }).join(''),
  score: list => list.map(i => `<div class="row"><div class="ic">${esc(i.data.no || '♪')}</div><div class="main"><b>${esc(i.data.title || '제목 없음')}</b>${i.data.note ? `<small>${esc(i.data.note)}</small>` : ''}<div>${link(i.data.drive, '악보')} ${link(i.data.audio, '음원')}</div></div>${acts(i)}</div>`).join(''),
  videos: list => list.map(i => { const mk = parseMarks(i.data.marks); return `<div class="row" data-row="${i.id}"><div class="main"><b>${esc(i.data.title || '연습 영상')}</b><small>${esc(fmt(i.data.date))}</small><div>${link(i.data.url)}${numsIn(i.data.numbers).map(n => `<a class="file" href="#score:${n}">🎵 ${mcode(n)} ${esc(NUMS[n])}</a>`).join(' ')}</div>
    <div class="marks">${mk.map(m => `<button class="mk" data-act="seek" data-id="${i.id}" data-s="${m.s}"><b>${m.t}</b> ${esc(m.label)}</button>`).join('')}${authed && safeUrl(i.data.url) ? `<button class="mk add" data-act="markAdd" data-id="${i.id}">＋ 구간 메모</button>` : ''}</div></div>${shareBtn(i)}${acts(i)}</div>`; }).join(''),
  archive: list => { const KINDS = ['사진·영상', '커튼콜·순서', '후기', '자료', '기타']; const groups = KINDS.concat([...new Set(list.map(i => i.data.kind).filter(k => k && !KINDS.includes(k)))]).map(k => [k, list.filter(i => (i.data.kind || '기타') === k)]).filter(g => g[1].length);
    return groups.map(([k, g]) => `<div class="sd-grp"><div class="sd-k">${esc(k)} <small>${g.length}</small></div>${g.map(i => `<div class="row note"><div class="main"><b>${esc(i.data.title || '제목 없음')}</b><small>${esc([i.data.date ? fmt(i.data.date) : '', i.data.who].filter(Boolean).join(' · '))}</small>${i.data.body ? `<div class="nbody">${linkify(i.data.body)}</div>` : ''}<div>${link(i.data.url)}</div></div>${shareBtn(i)}${acts(i)}</div>`).join('')}</div>`).join(''); },
  notes: list => list.slice().sort((a, b) => (!!b.data.pin - !!a.data.pin) || String(iso(b.data.date) || '').localeCompare(String(iso(a.data.date) || '')) || (+(b.data.at || 0) - +(a.data.at || 0))).map(i => `<div class="row note${i.data.pin ? ' pin' : ''}"><div class="main">
    <b>${i.data.pin ? '📌 ' : ''}${isNew(i) ? '<span class="newb">NEW</span> ' : ''}${esc(i.data.title || '제목 없음')}</b>
    <small>${esc(fmt(i.data.date))}${i.data.who ? ' · ' + esc(i.data.who) : ''}</small>
    ${i.data.body ? `<div class="nbody">${linkify(i.data.body)}</div>` : ''}</div>${shareBtn(i)}${acts(i)}</div>`).join(''),
  feedback: list => list.slice().sort((a, b) => ((a.data.status === '해결') - (b.data.status === '해결')) || (+(b.data.at || 0) - +(a.data.at || 0))).map(i => { const d = i.data, st = d.status || '접수'; return `<div class="row"><div class="main">
    <b><span class="fbk ${st === '해결' ? 'ok' : st === '확인 중' ? 'mid' : ''}">${esc(st)}</span> ${esc(d.kind || '건의')} · ${esc(d.title || '')}</b>
    <small>${esc([fmt(d.date), d.who, d.device].filter(Boolean).join(' · '))}</small>${d.body ? `<div class="nbody">${linkify(d.body)}</div>` : ''}</div>${acts(i)}</div>`; }).join(''),
  showday: list => {
    const KINDS = ['콜타임', '리허설·순서', '의상', '소품', '퀵체인지', '기타'], m = me(), mine = new Set([...((m.sum && m.sum.roles) || []), m.name].filter(Boolean));
    let checked = {}; try { checked = JSON.parse(localStorage.getItem(SP + 'hub-check') || '{}'); } catch (e) {}
    const onlyMine = sdMine && mine.size;
    const isMineRow = d => [...mine].some(r => String(d.who || '').includes(r));
    const rows = list.filter(i => !onlyMine || isMineRow(i.data) || !i.data.who);
    const groups = KINDS.concat([...new Set(rows.map(i => i.data.kind).filter(k => k && !KINDS.includes(k)))]).map(k => [k, rows.filter(i => (i.data.kind || '기타') === k)]).filter(g => g[1].length);
    const key = x => `${iso(x.data.date) || '0'} ${String(hm(x.data.time) ? pad2(hm(x.data.time)[0]) + pad2(hm(x.data.time)[1]) : '9999')} ${String(x.data.no || '').padStart(4, '0')}`;
    const sceneGroups = () => {
      const ws = rows.filter(i => i.data.scene), wo = rows.filter(i => !i.data.scene);
      const names = [...new Set(ws.map(i => sceneName(i.data.scene)))].sort((a, b) => sceneIdx(a) - sceneIdx(b));
      return [...(wo.length ? [['공연 전 · 장면 상관없이', wo]] : []), ...names.map(n => [n, ws.filter(i => sceneName(i.data.scene) === n)])];
    };
    const grpHtml = (sdScene ? sceneGroups() : groups).map(([k, g]) => `<div class="sd-grp"><div class="sd-k">${esc(k)} <small>${g.length}</small></div>${g.sort((a, b) => key(a).localeCompare(key(b))).map(i => `<div class="row sd${checked[i.id] ? ' done' : ''}${isMineRow(i.data) ? ' minerow' : ''}">
        <input type="checkbox" class="sdck" data-ck="${i.id}" ${checked[i.id] ? 'checked' : ''} aria-label="준비 완료">
        <div class="main"><b>${i.data.time ? `<span class="sd-t">${esc(i.data.time)}</span> ` : ''}${esc(i.data.title || '')}</b><small>${esc([sdScene ? i.data.kind : '', i.data.date ? fmt(i.data.date) : '', i.data.who, !sdScene && i.data.scene ? '🎬 ' + sceneName(i.data.scene) : ''].filter(Boolean).join(' · '))}${i.data.note ? '\n' + esc(i.data.note) : ''}</small></div>${shareBtn(i)}${acts(i)}</div>`).join('')}</div>`).join('');
    if (!list.length) return '<div class="empty">아직 내용이 없어요. 콜타임, 리허설 순서, 배역별 의상·소품·퀵체인지를 <b>+ 추가</b>로 넣어 주세요.<br><small>체크 표시는 각자 휴대폰에만 저장돼서, 공연 전 내 준비물 확인용으로 쓸 수 있어요.</small></div>';
    return `<div class="teams"><button class="team-chip t-all" data-act="showMode" style="background:#141416;color:#f1efe9">🌙 공연 모드</button><button class="team-chip t-all" data-act="sdShareAll">📤 시트 통째로 공유</button><button class="team-chip t-all" data-act="sdScene" aria-pressed="${sdScene}">${sdScene ? '🎬 장면 순서로 보는 중' : '🎬 장면 순서로 보기'}</button>${mine.size ? `<button class="team-chip t-all" data-act="sdMine" aria-pressed="${!!onlyMine}">${onlyMine ? '내 배역만 보는 중' : '내 배역만 보기'}</button>` : ''}<span class="blank">☑ 체크는 이 기기에만 저장돼요 (공연 전 내 준비물 확인용)</span>${Object.keys(checked).length ? '<button class="mini" data-act="sdReset">체크 모두 풀기</button>' : ''}</div>` +
      (grpHtml || '<div class="empty">내 배역에 해당하는 항목이 없어요.</div>');
  },
};
function table(sec, list) {
  const f = S[sec].fields.filter(x => x[2] !== 'url' && x[0] !== 'no' || (sec === 'numbers' && x[0] === 'no'));
  const hasExtra = S[sec].fields.some(x => x[2] === 'url');
  return `<table class="stack"><thead><tr>${f.map(x => `<th>${esc(x[1])}</th>`).join('')}${hasExtra ? '<th>링크·파일</th>' : ''}${authed && canEdit(sec) ? '<th></th>' : ''}</tr></thead><tbody>${
    list.map(i => `<tr>${f.map(x => `<td data-l="${esc(x[1])}">${esc(x[2] === 'date' ? (i.data[x[0]] ? fmt(i.data[x[0]]) : '') : i.data[x[0]])}</td>`).join('')}${hasExtra ? `<td data-l="링크">${link(i.data.url)}</td>` : ''}${authed && canEdit(sec) ? `<td>${acts(i)}</td>` : ''}</tr>`).join('')
  }</tbody></table>`;
}

function body(sec, list) {
  if (sec !== 'schedule') return S[sec].table ? table(sec, list) : RENDER[sec](list);
  const t0 = today(), up = list.filter(x => !pd(x.data.date) || pd(x.data.date) >= t0), past = list.filter(x => { const d = pd(x.data.date); return d && d < t0; }).reverse();
  return (up.length ? RENDER.schedule(up) : '<div class="empty">남은 일정이 없어요.</div>') +
    (past.length ? `<details class="past-box"><summary>지난 일정 ${past.length}개</summary>${RENDER.schedule(past)}</details>` : '');
}
const EMBED = {
  staging: () => `
    <div class="page-hd"><h1>동선·대본<small>${esc(SHOW.stagingSub || '')}</small></h1>
      <a class="pbtn l" href="staging.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <p class="blank" style="font-size:12.5px;margin:6px 0 0">여기서 고친 내용은 내 브라우저에만 저장돼요. 모두에게 반영하려면 편집기에서 HTML로 저장한 파일을 저장소의 staging.html로 바꿔 올려주세요.</p>
    <iframe class="staging" data-sec="staging" src="staging.html?v=${STAGING_V}" title="동선·대본 정리본"></iframe>`,
  practice: () => `
    <div class="page-hd"><h1>대사 연습<small>정리본 대본으로 상대역과 맞춰보기</small></h1>
      <a class="pbtn l" href="practice.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <p class="blank" style="font-size:12.5px;margin:6px 0 0">마이크·녹음은 새 창에서 더 잘 돼요. 위장(ESC)은 연습 화면을 한 번 누른 뒤에 동작해요.</p>
    <iframe class="staging" data-sec="practice" src="practice.html?v=${PRACTICE_V}" title="대사 연습 파트너" allow="microphone; autoplay; display-capture"></iframe>`,
  cues: () => `
    <div class="page-hd"><h1>음향·조명 큐시트<small>정리본에서 자동으로 만든 노래·음향·조명 순서</small></h1>
      <a class="pbtn l" href="cuesheet.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <iframe class="staging" data-sec="cues" src="cuesheet.html?v=${CUES_V}" title="음향·조명 큐시트"></iframe>`
};
// ---- 동선·대본: 팀 공유본 ----
const stgIdb = () => new Promise((res, rej) => { const r = indexedDB.open(SP + 'kb-staging', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const stgGet = async k => { try { const db = await stgIdb(); return await new Promise(r => { const q = db.transaction('s').objectStore('s').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); } catch (e) { return null; } };
const stgPut = async (k, v) => { try { const db = await stgIdb(); db.transaction('s', 'readwrite').objectStore('s').put(v, k); } catch (e) {} };
let stgMeta = null, stgReady = null;
// 공유본을 미리 받아 window.__STAGING_SHARED_JSON__에 올려둬요 (정리본이 열릴 때 이걸 보고 더 최신이면 이걸로 열어요)
function stagingPrepare(force) {
  if (stgReady && !force) return stgReady;
  stgReady = (async () => {
    try {
      const m = (await (await fetch(API + '?action=stagingMeta')).json()).meta;
      stgMeta = m;
      if (!m) return;
      const c = await stgGet('shared');
      if (c && c.savedAt === m.savedAt && c.text) { window.__STAGING_SHARED_JSON__ = c.text; return; }
      const j = await (await fetch(API + '?action=stagingGet')).json();
      if (j.state) { window.__STAGING_SHARED_JSON__ = j.state; stgPut('shared', { savedAt: m.savedAt, text: j.state }); }
    } catch (e) {}
  })();
  return stgReady;
}
// 대사 연습(같은 사이트)이 팀 공유본을 쓸 수 있게 열어둬요
window.hubStagingShared = () => stagingPrepare().then(() => window.__STAGING_SHARED_JSON__ || null);
// 동선·대본은 사진이 많아 큰 파일이에요(약 2.5MB). 홈을 연 뒤 한가할 때 미리 받아 두면 탭을 누를 때 바로 열려요.
function stagingPrefetch() {
  try {
    const c = navigator.connection || {};
    if (c.saveData || /(^|-)2g|3g/.test(c.effectiveType || '') || c.type === 'cellular') return;
    if (localStorage.getItem(SP + 'hub-stg-pre') === String(STAGING_V)) return;
    const go = () => fetch('staging.html?v=' + STAGING_V).then(r => { if (r.ok) localStorage.setItem(SP + 'hub-stg-pre', String(STAGING_V)); }).catch(() => {});
    (window.requestIdleCallback || (f => setTimeout(f, 4000)))(() => setTimeout(go, 3000));
  } catch (e) {}
}
const whenTxt = t => t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
function stagingInfo() {
  const el = $('#stgInfo'); if (!el) return;
  const fr = $('#page iframe[data-sec="staging"]');
  let opened = false; try { opened = !!fr?.contentWindow?.__OPENED_SHARED__; } catch (e) {}
  el.innerHTML = stgMeta ? `☁️ 팀 공유본: <b>${esc(stgMeta.who || '이름 없음')}</b> · ${esc(whenTxt(stgMeta.savedAt))}${stgMeta.note ? ' · ' + esc(stgMeta.note) : ''}${opened ? ' — <b>지금 이 공유본으로 열려 있어요</b>' : ''}` : '☁️ 아직 팀 공유본이 없어요. 고친 뒤 <b>모두에게 저장</b>을 누르면 팀 전체에 반영돼요.';
}
async function stagingPublish() {
  const fr = $('#page iframe[data-sec="staging"]'), w = fr && fr.contentWindow;
  if (!w || !w.appState) return alert('정리본이 아직 열리지 않았어요. 잠시 후 다시 눌러 주세요.');
  openDialog(`<h2>☁️ 모두에게 저장</h2><p style="margin:0 0 10px">지금 이 화면의 동선·대본을 <b>팀 공유본</b>으로 올려요. 다른 팀원이 허브에서 열면 이 내용으로 보여요.</p>
    <label>무엇을 고쳤나요? (선택)<input name="note" placeholder="예: 2막 엔딩 동선 수정"></label>
    <label>올리는 사람<input name="who" value="${esc(me().name)}"></label>
    <p class="blank" style="font-size:12.5px;margin:0">예전 공유본은 드라이브 "${esc(SK)} 동선 공유" 폴더에 최근 10개까지 남아요.</p>${buttons('올리기')}`, async fd => {
    try { w.syncAllCurrentEdits && w.syncAllCurrentEdits(false); } catch (e) {}
    w.appState.lastSavedAt = Date.now();
    try { w.saveState && w.saveState(); } catch (e) {}
    const text = JSON.stringify(w.appState);
    const r = await api({ action: 'stagingSave', state: text, who: (fd.get('who') || '').trim(), note: (fd.get('note') || '').trim() });
    stgMeta = r.meta; window.__STAGING_SHARED_JSON__ = text; stgPut('shared', { savedAt: r.meta.savedAt, text });
    stagingInfo(); notice('✅ 팀 공유본으로 올렸어요. 다른 팀원이 동선·대본을 다시 열면 반영돼요.'); setTimeout(() => notice(''), 5000);
  });
}
async function renderStagingPage(sub) {
  let fr = $('#page iframe[data-sec="staging"]');
  if (!fr) {
    $('#page').innerHTML = `
      <div class="page-hd"><h1>동선·대본<small>${esc(SHOW.stagingSub || '')}</small></h1>
        <button class="pbtn" data-act="stgPublish">☁️ 모두에게 저장</button>
        <button class="pbtn l" data-act="stgWindow">↗ 새 창으로 크게 보기</button></div>
      <p class="blank" id="stgInfo" style="font-size:12.5px;margin:6px 0 0">☁️ 팀 공유본 확인 중…</p>
      <div id="stgHold" class="empty">동선·대본을 여는 중…</div>`;
    await Promise.race([stagingPrepare(), new Promise(r => setTimeout(r, 12000))]);
    if (!$('#stgHold')) return;   // 그사이 다른 탭으로 갔어요
    $('#stgHold').outerHTML = `<iframe class="staging" data-sec="staging" src="staging.html?v=${STAGING_V}" title="동선·대본 정리본"></iframe>`;
    fr = $('#page iframe[data-sec="staging"]');
    fr.addEventListener('load', () => setTimeout(stagingInfo, 300));
    stagingInfo();
  }
  if (sub) stagingFind(fr, decodeURIComponent(sub));
}
function renderEmbed(sec, sub) {
  if (sec === 'staging') return renderStagingPage(sub);
  let fr = $(`#page iframe[data-sec="${sec}"]`);
  if (!fr) { $('#page').innerHTML = EMBED[sec](); fr = $(`#page iframe[data-sec="${sec}"]`); }  // 이미 열려 있으면 다시 그리지 않아요 (보던 위치 유지)
  if (sec === 'staging' && sub) stagingFind(fr, decodeURIComponent(sub));
}
// 동선·대본 정리본에서 찾기 (정리본의 검색창에 넣어줘요)
function stagingFind(fr, q) {
  let n = 0;
  const go = () => {
    try {
      const doc = fr.contentDocument, box = doc && doc.getElementById('searchInput');
      if (!box) { if (++n < 40) setTimeout(go, 500); return; }
      box.value = q; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
      box.scrollIntoView({ block: 'center' });
    } catch (e) {}
  };
  setTimeout(go, 300);
}
function renderStaging() {
  if ($('#page iframe.staging')) return;
  $('#page').innerHTML = `
    <div class="page-hd"><h1>동선·대본<small>${esc(SHOW.stagingSub || '')}</small></h1>
      <a class="pbtn l" href="staging.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <p class="blank" style="font-size:12.5px;margin:6px 0 0">여기서 고친 내용은 내 브라우저에만 저장돼요. 모두에게 반영하려면 편집기에서 HTML로 저장한 파일을 저장소의 staging.html로 바꿔 올려주세요.</p>
    <iframe class="staging" src="staging.html?v=${STAGING_V}" title="동선·대본 정리본"></iframe>`;
}
// 악보·음악: 드라이브의 AR·MR·악보(넘버별) 페이지 + 팀이 올린 링크 목록
function renderScore(sub) {
  const list = sorted('score');
  const links = `<details class="past-box" ${list.length ? '' : 'open'}><summary>📎 팀이 올린 음원·악보 링크 ${list.length}개</summary>
      <div class="page-hd" style="margin-top:8px">${folderBtn()}${authed && canEdit('score') ? `<button class="pbtn" data-act="add" data-sec="score">+ 추가</button>` : ''}</div>
      <div class="list">${list.length ? body('score', list) : '<div class="empty">아직 내용이 없어요.</div>'}</div></details>`;
  const fr = $('#page iframe[data-sec="score"]');
  if (fr) { $('#scoreLinks').innerHTML = links; if (sub) try { fr.contentWindow.location.hash = 'm=' + sub; } catch (e) {} return; }
  $('#page').innerHTML = `
    <div class="page-hd"><h1>${esc(SHOW.musicLabel || '음악')}<small>${esc(SHOW.musicSub || '넘버별 AR · MR')}</small></h1>
      <a class="pbtn l" href="#cues">🎛 큐시트</a><a class="pbtn l" href="music.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <iframe class="staging" data-sec="score" src="music.html?v=${MUSIC_V}${sub ? '#m=' + sub : ''}" title="${esc(SHOW.musicLabel || '음악')}" allow="autoplay"></iframe>
    <div id="scoreLinks">${links}</div>`;
}
function renderPage(sec, sub) {
  if (sec === 'report') return renderReport();
  if (sec === 'showday') loadScenes();
  if (sec === 'score') return renderScore(sub);
  if (S[sec].custom) return renderEmbed(sec, sub);
  const s = S[sec], list = sorted(sec);
  const extra = (sec === 'info' ? '<button class="pbtn l" data-act="settings">기본 정보 편집</button>' : '') +
    (sec === 'schedule' ? '<button class="pbtn l" data-act="calAll">📅 캘린더에 추가</button>' : '') +
    (sec === 'videos' || sec === 'schedule' ? `<button class="pbtn l" data-act="notionSync" title="노션 ${sec === 'videos' ? '전체 수업영상' : '일정표'}과 지금 맞추기">🔄 노션과 맞추기</button>` : '') +
    `<button class="pbtn l" data-act="trash" title="지운 항목 되돌리기">🗑 휴지통</button><button class="pbtn l" data-act="changelog" title="누가 무엇을 고쳤는지">🕘 기록</button>`;
  const priv = '';
  $('#page').innerHTML = `
    <div class="page-hd"><h1>${esc(s.label)}<small>${list.length}개</small></h1>${s.drive ? folderBtn() : ''}${extra}
      ${authed && safeUrl(C.sheetUrl) ? `<a class="pbtn l" href="${esc(C.sheetUrl)}" target="_blank" rel="noopener">📊 시트에서 편집</a>` : ''}${authed && canEdit(sec) ? `<button class="pbtn" data-act="add" data-sec="${sec}">+ 추가</button>` : isArch() ? '<span class="pbtn l" style="cursor:default">🗄 기록 보관 중</span>' : '<button class="pbtn l" data-act="login">🔒 편집하려면 잠금 해제</button>'}</div>
    ${priv}${sec === 'videos' ? '<p class="blank" style="font-size:12.5px;margin:6px 0 0">🔗 노션 "전체 수업영상"과 연동돼요. 여기서 올리면 노션의 같은 날짜 표에, 노션 표에 넣으면 여기에 5분 안에 올라와요. 유튜브 링크를 넣어 주세요.<br>⏱ <b>＋ 구간 메모</b>로 "2:30 ' + esc(EX.mark || '등장') + '"처럼 표시해 두면, 누를 때 그 시점부터 재생돼요.</p>' : ''}${sec === 'schedule' ? '<p class="blank" style="font-size:12.5px;margin:6px 0 0">🔗 노션 「' + esc(SHOW.notionSched || '일정표') + '」와 연동돼요. 어느 쪽에서 추가·수정·삭제해도 5분 안에 반대쪽에 반영돼요(여기서 저장하면 바로). 참석·진행 넘버·메모는 사이트에만 있어요.</p>' : ''}${sec === 'archive' ? '<p class="blank" style="font-size:12.5px;margin:6px 0 0">공연 사진·영상 앨범 링크, 커튼콜 순서, 후기, 자료를 모아 두는 곳이에요. 사진은 구글 포토·드라이브 앨범을 만들어 "링크 공유"한 주소를 넣어 주세요.</p>' : ''}
    <div class="list">${list.length || sec === 'showday' ? body(sec, list) : '<div class="empty">아직 내용이 없어요.</div>'}</div>`;
  if (sec === 'notes') { setTimeout(() => { try { localStorage.setItem(SP + 'hub-notes-seen', String(Date.now())); } catch (e) {} renderTabs(); }, 1500); }
}

// ---- 라우팅 ----
// 주소 끝: #score:4 → 악보·음악의 4번, #staging:SONG.4 → 동선·대본에서 찾기
function render() {
  const [id, sub] = location.hash.slice(1).split(/:(.*)/s);
  const cur = S[id] ? id : 'home';
  renderTabs();
  $('#tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.id === cur));
  $('#home').classList.toggle('hidden', cur !== 'home');
  $('#page').classList.toggle('hidden', cur === 'home');
  if (cur === 'home') renderHome(); else renderPage(cur, sub);
}
function renderTabs() {
  const nn = newNotes().length;
  $('#tabs').querySelectorAll('button').forEach(b => { if (b.dataset.id === 'notes') b.innerHTML = '연습노트' + (nn ? ` <span class="newb">${nn}</span>` : ''); });
}

// ---- 대화상자 ----
const dlg = $('#dlg'), form = $('#dlgForm');
function openDialog(html, onSubmit) {
  form.innerHTML = html + '<p class="err" id="err"></p>';
  form.onsubmit = async e => {
    e.preventDefault();
    if (e.submitter?.value === 'cancel') return dlg.close();
    const btns = form.querySelectorAll('button'); btns.forEach(b => b.disabled = true);
    try { await onSubmit(new FormData(form)); dlg.close(); }
    catch (err) { $('#err').textContent = err.message || String(err); }
    finally { btns.forEach(b => b.disabled = false); }
  };
  dlg.showModal();
  form.querySelector('input,textarea')?.focus();
}
const buttons = ok => `<div class="dlg-acts"><button class="mini" value="cancel" formnovalidate>취소</button><button class="pbtn" value="ok">${ok}</button></div>`;

function loginDialog() {
  if (!API) return notice('config.js에 구글 시트 연결 주소(scriptUrl)를 먼저 넣어주세요.');
  openDialog(`<h2>편집 잠금 해제</h2><label>팀 비밀번호<input type="password" name="pw" required autocomplete="current-password"></label>${buttons('해제')}`,
    async fd => {
      const prev = pw; pw = fd.get('pw');
      try { await api({ action: 'login' }); } catch (e) { pw = prev; throw e; }
      try { sessionStorage.setItem(SP + 'hub-pw', pw); } catch (e) {}
      await load();
    });
}

function editDialog(sec, item, def) {
  const s = def || S[sec], d = item?.data || {};
  const tdy = iso(`${today().getFullYear()}-${today().getMonth() + 1}-${today().getDate()}`);
  const def0 = !item && sec === 'notes' ? { date: tdy, who: me().name } : !item && sec === 'feedback' ? { date: tdy, who: me().name, device: /iphone|ipad/i.test(navigator.userAgent) ? '아이폰' : /android/i.test(navigator.userAgent) ? '안드로이드' : 'PC' } : {};
  const val = k => d[k] ?? def0[k] ?? '';
  const fields = s.fields.map(([k, l, type]) => type === 'textarea'
    ? `<label>${esc(l)}<textarea name="${k}"${k === 'body' ? ' style="min-height:160px"' : ''}>${esc(val(k))}</textarea></label>`
    : type === 'check' ? `<label class="ckl"><input type="checkbox" name="${k}" value="1" ${val(k) ? 'checked' : ''}> ${esc(l)}</label>`
    : type.startsWith('select:') ? `<label>${esc(l)}<select name="${k}">${[...new Set(type.slice(7).split('|').concat(val(k) ? [val(k)] : []))].map(o => `<option ${o === val(k) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`
    : `<label>${esc(l)}<input type="${type}" name="${k}" value="${esc(type === 'date' ? iso(val(k)) : val(k))}"></label>`).join('');
  openDialog(`<h2>${esc(s.label)} ${item ? '편집' : '추가'}</h2>${whoField()}${fields}${s.drive ? '<p class="blank" style="font-size:12px;margin:0">파일은 팀 공용 드라이브에 올린 뒤 “링크 복사”한 주소를 붙여넣어 주세요.</p>' : ''}${buttons('저장')}`, async fd => {
    keepWho(fd);
    const data = {}; s.fields.forEach(([k]) => { const v = (fd.get(k) || '').trim(); if (v) data[k] = v; });
    (s.hidden || []).forEach(k => { if (d[k]) data[k] = d[k]; });
    if ((sec === 'notes' || sec === 'feedback') && !item) data.at = String(Date.now());
    if (sec === 'videos' && !item) data.web = '1';   // 사이트에서 올린 영상 → 노션에도 올려요
    await api({ action: 'save', section: sec, id: item?.id, data });
    await load();
    if (sec === 'videos' || sec === 'schedule') notionSyncNow(true);
  });
}
// 노션 "전체 수업영상"·일정표와 맞추기 (5분마다 자동 + 영상·일정 저장 직후)
async function notionSyncNow(quiet) {
  try {
    if (!quiet) notice('🔄 노션과 맞추는 중…');
    const r = await (await fetch(API + '?action=notionSync')).json();
    if (r.skipped) { if (!quiet) notice('노션 연동: ' + r.skipped); }
    else {
      await load();
      const sc = r.schedule || {}, sIn = (sc.imported || 0) + (sc.pulled || 0) + (sc.deleted || 0), sOut = (sc.created || 0) + (sc.pushed || 0) + (sc.archived || 0);
      const msg = `노션 연동 ✅ 영상 노션→사이트 ${r.added || 0} · 사이트→노션 ${r.pushed || 0} / 일정 노션→사이트 ${sIn} · 사이트→노션 ${sOut}${r.errors && r.errors.length ? ' · ⚠️ ' + r.errors.join(', ') : ''}`;
      if (!quiet || r.added || r.pushed || sIn || (r.errors && r.errors.length)) notice(msg);
    }
    setTimeout(() => notice(''), 6000);
  } catch (e) { if (!quiet) notice('노션과 맞추지 못했어요. 잠시 후 다시 해 주세요.'); }
}

// 이름이 아직 없으면 한 번만 물어봐요 (변경 기록에 "누가"로 남아요. 대사 연습의 이름과 같아요)
const whoField = () => me().name ? '' : `<label>내 이름 <small class="blank">(처음 한 번만 · 변경 기록에 남아요)</small><input name="__who" required placeholder="예: 김형규" autocomplete="name"></label>`;
function keepWho(fd) { const w = String(fd.get('__who') || '').trim().slice(0, 20); if (w) try { localStorage.setItem(SP + 'lp-myName', JSON.stringify(w)); } catch (e) {} }
function deleteDialog(item) {
  openDialog(`<h2>삭제할까요?</h2><p>“${esc(item.data.title || item.data.name || item.data.label || item.data.role || '이 항목')}” 항목을 지워요. 실수로 지웠으면 <b>🗑 휴지통</b>에서 30일 안에 되돌릴 수 있어요. (드라이브의 파일은 그대로 남아요.)</p>${whoField()}${buttons('삭제')}`, async fd => {
    keepWho(fd);
    await api({ action: 'delete', section: item.section, id: item.id });
    await load();
    if (item.section === 'schedule') notionSyncNow(true);
  });
}

// ---- 이벤트 ----
$('#tabs').innerHTML = TABS.map(([id, l]) => `<button role="tab" data-id="${id}">${l}</button>`).join('');
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.id === 'home') { history.pushState(null, '', location.pathname); render(); } else location.hash = b.dataset.id; });
$('#homeLink').addEventListener('click', e => { e.preventDefault(); history.pushState(null, '', location.pathname); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
window.addEventListener('hashchange', render);
window.addEventListener('popstate', render);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const it = items.find(x => x.id === b.dataset.id), sec = location.hash.slice(1);
  ({ team: () => { castTeam = b.dataset.team; try { localStorage.setItem(SP + 'hub-team', castTeam); } catch (e) {} render(); }, preview: () => { const box = b.closest('.row, tr')?.querySelector('.pv'); if (box) return box.remove(); const f = document.createElement('div'); f.className = 'pv'; f.innerHTML = `<iframe src="${esc(b.dataset.src)}" allow="autoplay; fullscreen; encrypted-media" allowfullscreen></iframe>`; (b.closest('.main, td') || b.parentNode).appendChild(f); if (/youtube/.test(b.dataset.src)) ytListen(f.querySelector('iframe')); }, add: () => editDialog(b.dataset.sec), edit: () => editDialog(it.section, it), del: () => deleteDialog(it), login: loginDialog,
     settings: () => editDialog('settings', one('settings'), SETTINGS),
     cal: () => calDialog(it), calAll: () => calDialog(null),
     icsOne: () => { const x = items.find(y => y.id === b.dataset.id), ev = x && evOf(x); if (ev) saveFile(ics([ev]), `${SK} ${ymd(ev.dt)}.ics`, 'text/calendar'); },
     trash: trashDialog,
     changelog: () => { e.preventDefault(); changelogDialog(); },
     logSec: () => { logSec = b.dataset.sec; logFill(); },
     logGo: () => dlg.close(),
     share: () => it && shareOut(shareText(it), it.section),
     sdShareAll: showdayShareAll,
     seek: () => it && seekVideo(it, +b.dataset.s, b.closest('.row')),
     markAdd: () => it && markDialog(it, b.closest('.row')),
     notionSync: () => notionSyncNow(false),
     teamProg: teamProgDialog,
     showMode: showModeOpen, showModeClose,
     stgPublish: stagingPublish,
     stgWindow: async () => { await stagingPrepare(); window.open('staging.html?v=' + STAGING_V, '_blank'); },
     restore: async () => { b.disabled = true; b.textContent = '되돌리는 중…'; try { await api({ action: 'restore', trashId: b.dataset.trash }); await load(); b.textContent = '✅ 되돌렸어요'; setTimeout(() => trashFill && trashFill(), 900); } catch (err) { b.disabled = false; b.textContent = '되돌리기'; alert(err.message); } },
     practiceScene: () => { try { localStorage.setItem(SP + 'lp-scene', JSON.stringify(b.dataset.scene)); } catch (e) {} const fr = $('#page iframe[data-sec="practice"]'); if (fr) fr.remove(); location.hash = 'practice'; },
     repTeam: () => { repTeam = b.dataset.t; renderReport(); },
     repShare: reportShare,
     sdScene: () => { sdScene = !sdScene; try { localStorage.setItem(SP + 'hub-sdscene', sdScene ? '1' : '0'); } catch (e) {} render(); },
     sdMine: () => { sdMine = !sdMine; try { localStorage.setItem(SP + 'hub-sdmine', sdMine ? '1' : '0'); } catch (e) {} render(); },
     sdReset: () => { if (confirm('이 기기의 체크를 모두 풀까요?')) { try { localStorage.removeItem(SP + 'hub-check'); } catch (e) {} render(); } }})[b.dataset.act]?.();
});
document.addEventListener('change', async e => {
  if (e.target.id === 'shareProg') {
    const on = e.target.checked;
    try { if (!(await pushProgress(!on))) { e.target.checked = false; return; } localStorage.setItem(SP + 'lp-shareProgress', JSON.stringify(on)); notice(on ? '📣 내 진도를 팀에 공유했어요. 대사 연습을 할 때마다 같이 올라가요.' : '진도 공유를 껐어요. 팀 진도에서 내 기록을 지웠어요.'); setTimeout(() => notice(''), 4000); }
    catch (err) { e.target.checked = !on; alert(err.message); }
    return;
  }
  const c = e.target.closest('.sdck'); if (!c) return;
  let ck = {}; try { ck = JSON.parse(localStorage.getItem(SP + 'hub-check') || '{}'); } catch (err) {}
  if (c.checked) ck[c.dataset.ck] = 1; else delete ck[c.dataset.ck];
  try { localStorage.setItem(SP + 'hub-check', JSON.stringify(ck)); } catch (err) {}
  c.closest('.row, .sm-ck')?.classList.toggle('done', c.checked);
  if (c.closest('#showMode')) c.blur();
});

// ---- 새 버전 자동 반영 ----
// 휴대폰 브라우저가 예전 index.html을 붙잡고 있어도, 서버에 새 버전이 있으면 한 번 새로고침해요.
async function checkUpdate() {
  try {
    const mine = (document.querySelector('script[src*="app.js"]')?.getAttribute('src').match(/v=(\d+)/) || [])[1];
    const html = await fetch('index.html', { cache: 'no-cache' }).then(r => r.text());
    const live = (html.match(/app\.js\?v=(\d+)/) || [])[1];
    if (!mine || !live || mine === live) return;
    if (sessionStorage.getItem(SP + 'hub-reloaded') === live) return;  // 같은 버전으로 두 번 새로고침하지 않게
    sessionStorage.setItem(SP + 'hub-reloaded', live);
    await fetch('app.js?v=' + live, { cache: 'reload' });
    await fetch('config.js?v=' + live, { cache: 'reload' });
    location.reload();
  } catch (e) {}
}
checkUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });

// ---- 휴대폰 앱처럼 설치 (홈 화면에 추가) ----
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
(() => {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let dismissed = false; try { dismissed = localStorage.getItem(SP + 'hub-install-x') === '1'; } catch (e) {}
  if (standalone || dismissed) return;
  const box = $('#installBox'), ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let ev = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; box.classList.remove('hidden'); });
  if (ios) { box.classList.remove('hidden'); $('#installBtn').textContent = '방법 보기'; }
  $('#installBtn').onclick = async () => {
    if (ev) { ev.prompt(); await ev.userChoice; ev = null; box.classList.add('hidden'); return; }
    openDialog(`<h2>📲 홈 화면에 추가하기</h2><p>${ios ? '사파리 아래쪽의 <b>공유 버튼(□↑)</b> → <b>홈 화면에 추가</b>를 누르세요.<br><small class="blank">카카오톡에서 열었다면 먼저 오른쪽 아래 메뉴에서 "Safari로 열기"를 해 주세요.</small>' : '브라우저 메뉴(⋮) → <b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 누르세요.'}</p><p class="blank" style="font-size:12.5px">설치하면 앱처럼 전체 화면으로 열리고, 인터넷이 약해도 마지막으로 본 일정·대본이 열려요.</p>${buttons('알겠어요').replace('<button class="mini" value="cancel" formnovalidate>취소</button>', '')}`, async () => {});
  };
  $('#installX').onclick = () => { box.classList.add('hidden'); try { localStorage.setItem(SP + 'hub-install-x', '1'); } catch (e) {} };
})();

// ---- 시작 ----
$('#show').textContent = C.show || SHOW.en || '';
$('#musicTag').textContent = SHOW.musicTag || 'MUSIC · AR & MR';
$('#musicH').textContent = SHOW.musicH || SHOW.musicLabel || '음악';
$('#troupe').textContent = C.troupe || '';
$('#logo').textContent = C.logo || 'IF';
document.title = `${C.show || ''} — ${C.troupe || ''} 공유 허브`;

if (API) {
  try { items = JSON.parse(localStorage.getItem(SP + 'hub-cache') || '[]'); } catch (e) { items = []; }
  if (!items.length) notice('불러오는 중이에요…');
  render();
  load();
  if ('serviceWorker' in navigator) stagingPrefetch();
  // 다른 사람이 고친 내용 반영: 1분마다, 그리고 탭으로 돌아올 때
  setInterval(() => { if (!document.hidden && !dlg.open) load(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !dlg.open) load(); });
} else {
  notice('config.js에 구글 시트 연결 주소(scriptUrl)를 넣으면 내용이 보여요. (README 참고)');
  render();
}
})();
