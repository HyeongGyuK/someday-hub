// 대본 읽기 공통 코드 — 대사 연습(practice.html)과 큐시트(cuesheet.html)가 같이 써요.
// 공연마다 다른 부분은 show.js(SHOW.practice)에서 읽어요.
(function () {
'use strict';
const SHOW = window.SHOW || {}, SPR = SHOW.practice || {};
const GROUP = new Set(['ALL','모두','합창','코러스','다같이','전원','앙상블','전체']);
const IGNORE = new Set(['쪽','제외','두명','들','']);
// ───────────────────────── 대본 해석 ─────────────────────────
const SCENE_RE = /^(?:SCENE|scene|Scene|#\s*SCENE|#\s*\d|#\d|장면|씬\s*\d|\[\s*(?:SCENE|장면|씬))/;
const SONG_RE = /^(?:SONG|song|Song|#\s*SONG|노래|가창|M\d+\.?\s)/;
// "배역: 대사" — 배역은 15자 이하, 숫자만이거나 시간(13:00)·주소(http:)이면 배역이 아님
function splitRole(line) {
  const m = line.match(/^\s*([^:：]{1,15}?)\s*[:：]\s*(.*)$/);
  if (!m) return null;
  const role = m[1].trim();
  if (!role || /^\d+$/.test(role) || /^https?$/i.test(role) || /^\d{1,2}\s*$/.test(role) || /^[\d\s~\-.]+$/.test(role)) return null;
  if (/^\d{2}/.test(m[2]) && /^\d{1,2}$/.test(role)) return null;
  return { role, text: m[2].trim() };
}
function tokens(role) {
  return String(role).split(/[,/&()（）·\s]+/).map(t => t.trim()).filter(t => t && !IGNORE.has(t));
}
function parseScript(text) {
  const lines = [], scenes = [], count = new Map();
  let scene = '기본 장면';
  const addScene = t => { scene = t; if (!scenes.includes(t)) scenes.push(t); };
  String(text).split(/\r?\n/).forEach(raw => {
    const t = raw.trim();
    if (!t) return;
    if (SCENE_RE.test(t) && !splitRole(t)) { addScene(t.replace(/^SCENE\s*[:：]?\s*/i, 'SCENE ')); return; }
    if (/^[(（][\s\S]*[)）]$/.test(t)) { lines.push({ scene, type: 'action', role: '', text: t.replace(/^[(（]\s*([\s\S]*?)\s*[)）]$/, '$1') }); return; }
    if (SONG_RE.test(t)) { lines.push({ scene, type: 'song', role: '', text: t }); return; }
    const r = splitRole(t);
    if (r) {
      lines.push({ scene, type: 'dialogue', role: r.role, text: r.text, sung: /^♪/.test(r.text) });
      tokens(r.role).forEach(k => { if (!GROUP.has(k.toUpperCase()) && !GROUP.has(k)) count.set(k, (count.get(k) || 0) + 1); });
    } else {
      lines.push({ scene, type: 'action', role: '', text: t.replace(/^\(\s*([\s\S]*?)\s*\)$/, '$1') });
    }
  });
  if (!scenes.length && lines.length) scenes.push('기본 장면');
  const roles = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
  return { lines, scenes, roles };
}


function htmlToText(h) {
  const d = new DOMParser().parseFromString('<div>' + String(h).replace(/<br\s*\/?>/gi, ' ') + '</div>', 'text/html');
  return d.body.textContent.replace(/\s+/g, ' ').trim();
}
// 정리본 HTML 안의 데이터: 예전 저장 방식(decodeURIComponent)과 새 방식(JSON 글자 그대로) 둘 다 읽어요
function stagingState(html) {
  let m = html.match(/__EMBEDDED_STATE__\s*=\s*JSON\.parse\(decodeURIComponent\("([^"]+)"\)\)/);
  if (m) return JSON.parse(decodeURIComponent(m[1]));
  m = html.match(/__EMBEDDED_STATE__\s*=\s*JSON\.parse\(("(?:[^"\\]|\\.)*")\)/);
  if (m) return JSON.parse(JSON.parse(m[1]));
  throw new Error('정리본 데이터를 찾지 못했어요. 동선·대본 편집기에서 저장한 HTML 파일인지 확인해 주세요.');
}
function stagingToScript(html) { return stateToScript(typeof html === 'string' ? stagingState(html) : html); }
// 「SOMEDAY」 정리본 형식:
//  - 노래 시작: 배역 칸이 "M3. 동물처럼" (본문은 "<b>(연희)</b> 가사…")
//  - 노래 가사: 배역 칸이 "(연수)", "(모두)" 처럼 괄호 → 그 배역의 노래(♪)
//  - 대사 안의 동선 메모(<span class="hl-…">① 연희 등장</span>)는 읽지 않게 빼요
const noCue = h => htmlToText(String(h || '').replace(/<span class="hl-[^"]*">[\s\S]*?<\/span>/g, ' ').replace(/\[[^\]]*\]/g, ' '));
function sungParts(html, fallback) {
  // "<b>(연희)</b> 가사 <b>(모두)</b> 가사" → [[연희, 가사], [모두, 가사]]
  const segs = String(html || '').split(/<b>\s*[(（]([^)）<]{1,20})[)）]\s*<\/b>/);
  const out = []; if (noCue(segs[0])) out.push([fallback, noCue(segs[0])]);
  for (let i = 1; i < segs.length; i += 2) { const t = noCue(segs[i + 1]); if (t) out.push([segs[i].trim(), t]); }
  return out;
}
function stateToScript(st) {
  const out = [];
  if (SPR.scriptFormat !== 'someday') {
    // 킹키부츠 정리본 형식: 배역 칸 그대로, 노래는 "🎵 SONG …" 상자
    (st.tabs || []).forEach(tab => {
      out.push('SCENE ' + htmlToText(tab.tabName || tab.title || ''));
      (tab.blocks || []).forEach(bl => (bl.lines || []).forEach(l => {
        if (l.role) out.push(`${htmlToText(l.role)}: ${htmlToText(l.text)}`);
        else if (l.type === 'direction') out.push(`(${htmlToText(l.text)})`);
        else if (l.type === 'box') { const t = htmlToText(l.text); if (/^🎵?\s*SONG/i.test(t)) out.push(t.replace(/^🎵\s*/, '').replace(/\s*\(대본[^)]*\)\s*$/, '')); }
      }));
    });
    return { text: out.join('\n'), title: st.meta ? `${st.meta.title || ''} ${st.meta.version || ''}`.trim() : '', at: +st.lastSavedAt || 0 };
  }
  (st.tabs || []).forEach(tab => {
    out.push('SCENE ' + htmlToText(tab.tabName || tab.title || ''));
    let inSong = false;   // 노래 시작(M1. …) 뒤의 괄호 배역만 노래로 봐요 (오프닝 오디션 "(지해) 안녕하세요…"는 대사)
    (tab.blocks || []).forEach(bl => (bl.lines || []).forEach(l => {
      const role = htmlToText(l.role || '');
      if (role) {
        const song = role.match(/^M\s*(\d+)(?:-\d+)?\.?\s*(.*)$/);
        if (song) {                                   // 노래 시작
          inSong = true;
          out.push(`SONG ${song[1]}. ${song[2] || songTitle(+song[1])}`);
          sungParts(l.text, '모두').forEach(([r, t]) => out.push(`${r.replace(/·/g, ', ')}: ♪ ${t}`));
          return;
        }
        const paren = role.match(/^[(（]\s*(.+?)\s*[)）]$/), numbered = role.match(/^\d+\.\s*(.+)$/);
        if ((paren || numbered) && inSong) {          // 노래 안의 괄호 배역 = 노래 가사
          const who = (paren || numbered)[1];
          sungParts(l.text, who).forEach(([r, t]) => out.push(`${r.replace(/·/g, ', ')}: ♪ ${t}`));
          return;
        }
        if (paren || numbered) { const t = noCue(l.text); if (t) out.push(`${(paren || numbered)[1].replace(/·/g, ', ')}: ${t}`); return; }
        inSong = false;
        const t = noCue(l.text); if (t) out.push(`${role.replace(/·/g, ', ')}: ${t}`);
      } else if (l.type === 'direction') { const t = noCue(l.text); if (t) out.push(`(${t})`); }
    }));
  });
  return { text: out.join('\n'), title: st.meta ? `${st.meta.title || ''} ${st.meta.version || ''}`.trim() : '', at: +st.lastSavedAt || 0 };
}
const SONGS = SPR.songs || [];
// songNumFirst: 대본의 "SONG 3." / "M3." 번호를 먼저 봐요 (썸데이). 아니면 곡 이름으로만 (킹키부츠)
const songOf = text => { if (SPR.songNumFirst) { const m = String(text).match(/(?:SONG|\bM)\s*\.?\s*(\d{1,2})\b/i); if (m && SONGS.some(x => x[0] === +m[1])) return +m[1]; } for (const [n, re] of SONGS) if (re.test(text)) return n; return 0; };
// 음원 파일 → 넘버: trackMatch 'number' = 파일 앞 번호("4. Land of Lola.mp3"), 'title' = 곡 이름 ("M4-1.동물처럼_MR.mp3" → 3번)
const trackNum = name => { const b = String(name).normalize('NFC').replace(/\.\w+$/, ''); if (SPR.trackMatch === 'number') { const m = b.match(/^\s*(\d+)(?:\s*-\s*(\d+))?\s*[.)_ -]/); return m ? +m[1] : 0; } for (const [n, re] of SONGS) if (re.test(b)) return n; return 0; };
const songTitle = n => (SONGS.find(s => s[0] === n) || [, , `${n}번 곡`])[2];
// 노래 구간: SONG 표시(장면 제목이나 SONG 줄)부터 그 안의 마지막 노래(♪) 줄까지. 같은 곡이 이어지면 합쳐요.
function songSegments(lines) {
  const segs = []; let cur = null;
  const close = () => {
    if (cur && cur.end >= cur.start) {
      const prev = segs[segs.length - 1];
      if (prev && prev.num === cur.num && cur.start - prev.end <= 14) { prev.end = cur.end; prev.title += ' · ' + cur.title; }
      else segs.push(cur);
    }
    cur = null;
  };
  lines.forEach((L, i) => {
    const sceneStart = i === 0 || L.scene !== lines[i - 1].scene;
    const marker = L.type === 'song' ? L.text : (sceneStart && /SONG/i.test(L.scene) ? L.scene : null);
    if (marker !== null) {
      close();
      const n = songOf(marker);
      cur = n ? { start: i, end: -1, num: n, title: marker.replace(/^SCENE\s*/i, '').replace(/^🎵\s*/, '') } : null;
      return;
    }
    if (sceneStart) close();
    if (cur && L.type === 'dialogue' && L.sung) cur.end = i;
  });
  close();
  return segs;
}

Object.assign(window, { SCENE_RE, SONG_RE, GROUP, IGNORE, splitRole, tokens, parseScript, htmlToText, stagingState, stagingToScript, noCue, sungParts, stateToScript, SONGS, songOf, trackNum, songTitle, songSegments });
})();
