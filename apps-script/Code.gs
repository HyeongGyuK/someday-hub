/**
 * 공연 공유 허브 — 구글 시트 연결 코드 (킹키부츠·썸데이가 이 파일을 똑같이 써요)
 *
 * ▼ 공연마다 다른 건 바로 아래 "공연 설정" 세 줄뿐이에요. 코드를 바꿔 붙여넣을 때 이 세 줄은 그 공연 것으로 남겨 두세요.
 *
 * 시트에서 [확장 프로그램 → Apps Script]를 열고 이 파일 내용을 통째로 붙여넣으세요.
 * 비밀번호 없이 사이트 링크를 아는 누구나 추가·편집·삭제할 수 있어요.
 * '비공개' 탭은 사이트에 보내지 않아요. 자세한 순서는 README.md에 있어요.
 *
 * 대사 연습 녹음은 이 계정의 구글 드라이브 "(공연 이름) 녹음" 폴더에 저장되고,
 * 목록은 이 시트의 "녹음" 탭에 쌓여요. 처음 한 번은 편집기에서 setupVoice 를 실행해서 권한을 승인해 주세요.
 * AR·MR 음원은 드라이브의 "(공연 이름) 음원" 폴더(안에 AR 폴더, MR 폴더)에 두면 사이트에서 틀 수 있어요.
 */

// ===== 공연 설정 =====
const SHOW_NAME = '썸데이';                         // 드라이브 폴더 이름 앞에 붙어요 ("○○ 음원", "○○ 녹음" …)
const NOTION_VIDEO_PAGE = 'b227901d7355838aa89581f162604373';   // 노션 "전체 수업영상" 페이지
const NOTION_SCHED_DB = 'a287901d735582f0b2a1817159c8b5c5';     // 노션 일정표 데이터베이스
// ====================


// 사이트 탭 이름 → 시트 탭 이름
const TABS = {
  schedule: '일정', score: '악보·음악', videos: '연습영상',
  cast: '캐스팅', shows: '공연일정', info: '정보·링크', settings: '기본정보', private: '비공개',
  notes: '연습노트', showday: '공연당일', feedback: '건의함', archive: '공연기록'
};
// 새로 생긴 탭: 시트에 없으면 처음 저장할 때 이 머리글로 만들어요
const NEW_TAB_HEAD = {
  notes: ['날짜 (date)', '제목 (title)', '내용 (body)', '쓴 사람 (who)', '공지 고정 (pin)', '쓴 시각 (at)'],
  feedback: ['종류 (kind)', '제목 (title)', '자세히 (body)', '이름 (who)', '기기 (device)', '처리 (status)', '날짜 (date)', '쓴 시각 (at)'],
  archive: ['종류 (kind)', '날짜 (date)', '제목 (title)', '링크 (url)', '내용 (body)', '올린 사람 (who)'],
  showday: ['구분 (kind)', '날짜 (date)', '시간 (time)', '내용 (title)', '배역·담당 (who)', '메모 (note)', '순서 (no)']
};
const TRASH_TAB = '휴지통';
const TRASH_HEAD = ['trashId', 'section', 'itemId', 'data', 'deletedAt', 'title'];
const TRASH_DAYS = 30;
const BACKUP_FOLDER = SHOW_NAME + ' 백업';
const BACKUP_KEEP = 8;
const PRIVATE_TABS = ['private'];

const VOICE_TAB = '녹음';
const VOICE_FOLDER = SHOW_NAME + ' 녹음';
const VOICE_HEAD = ['key', 'who', 'team', 'role', 'text', 'scene', 'fileId', 'mime', 'at', 'size', 'textKey'];

function doGet(e) {
  const p = e.parameter || {};
  if (p.action === 'voiceList') return out_(voiceList_());
  if (p.action === 'voiceGet') return out_(voiceGet_(p.id));
  if (p.action === 'tracks') return out_(trackList_(p.fresh === '1'));
  if (p.action === 'trackGet') return out_(trackGet_(p.id));
  if (p.action === 'syncList') return out_(syncList_());
  if (p.action === 'trash') return out_(trashList_());
  if (p.action === 'stagingMeta') return out_(stagingMeta_());
  if (p.action === 'notionSync') return out_(notionSync());
  if (p.action === 'progress') return out_(progressList_());
  if (p.action === 'stagingGet') return out_(stagingGet_());
  if (p.action === 'changelog') return out_(logList_(Number(p.n) || 300));
  return out_(listAll_());
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ error: '요청 형식이 잘못됐어요.' }); }
  if (req.action === 'login') return out_({ ok: true });
  // 녹음 파일 올리기(오래 걸림)는 잠금 없이 하고, 시트에 한 줄 쓸 때만 잠가요
  if (req.action === 'voiceSave') {
    let file;
    try { file = voiceUpload_(req); } catch (err) { return out_({ error: '드라이브 저장 중 문제가 생겼어요: ' + err.message, retry: true }); }
    if (file.error) return out_(file);
    return withLock_(function () { return voiceIndex_(req, file); }, function () { try { file.file.setTrashed(true); } catch (e) {} });
  }
  if (req.action === 'voiceDelete') return withLock_(function () { return voiceDelete_(req.key, req.who); });
  const ARCH_LOCK = { syncSave: 1, restore: 1, stagingSave: 1 };
  if ((ARCH_LOCK[req.action] || ((req.action === 'save' || req.action === 'delete') && ARCHIVE_OPEN.indexOf(req.section) < 0)) && archived_())
    return out_({ error: '공연이 끝나 기록 보관 중이에요. 고치려면 정보·링크 → 기본 정보 편집에서 "보관 모드"를 꺼 주세요.' });
  if (req.action === 'syncSave') return withLock_(function () { const r = syncSave_(req); if (r.ok) log_(req.who, '가사 싱크', 'sync', String(req.segKey || '').slice(0, 60), ''); return r; });
  if (req.action === 'restore') return withLock_(function () { const r = restore_(req.trashId); if (r.ok) log_(req.who, '복원', r.section, r.title, r.id); return r; });
  if (req.action === 'stagingSave') return withLock_(function () { const r = stagingSave_(req); if (r.ok) log_(req.who, '동선 공유본 저장', 'staging', req.note || '', ''); return r; });
  if (req.action === 'progressSave') return withLock_(function () { return progressSave_(req); });
  if (PRIVATE_TABS.indexOf(req.section) >= 0) return out_({ error: '비공개 탭은 시트에서만 고칠 수 있어요.' });

  if (!TABS[req.section]) return out_({ error: '알 수 없는 탭이에요.' });
  return withLock_(function () {
    if (req.action === 'save') {
      if (req.section === 'schedule' && req.data) req.data.mt = String(Date.now());   // 노션과 맞출 때 "누가 더 나중에 고쳤는지" 비교용
      const r = save_(req.section, req.id, req.data || {});
      if (r.ok && (r.created || Object.keys(r.diff || {}).length)) log_(req.who, r.created ? '추가' : '수정', req.section, titleOf_(req.data || {}), r.id, r.created ? null : r.diff);
      return r;
    }
    if (req.action === 'delete') {
      const r = remove_(req.section, req.id);
      if (r.ok) { log_(req.who, '삭제', req.section, r.title, req.id); if (req.section === 'schedule' && r.data && r.data.nid) schedDelQueue_(r.data.nid); }
      return r;
    }
    return { error: '알 수 없는 요청이에요.' };
  });
}

// 여러 명이 동시에 저장할 때 차례로 처리해요. 너무 오래 기다리면 "잠시 후 다시"를 돌려줘서 화면이 자동으로 다시 시도해요.
function withLock_(fn, onBusy) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) { if (onBusy) onBusy(); return out_({ error: '지금 저장하는 사람이 많아요. 잠시 후 다시 시도해요.', retry: true }); }
  try { return out_(fn()); }
  catch (err) { return out_({ error: '저장 중 문제가 생겼어요: ' + err.message, retry: true }); }
  finally { lock.releaseLock(); }
}

// ---------- 내부 함수 ----------

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// 머리글 "날짜 (date)" → "date"
function keyOf_(h) {
  const m = String(h).match(/\(([a-z_]+)\)\s*$/);
  return m ? m[1] : String(h).trim();
}

function sheet_(section) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(TABS[section]);
}

// 시트를 읽어 {header 키 목록, 행 목록}을 돌려줘요. id가 비어 있는 행에는 id를 채워 넣어요.
function read_(section) {
  const sh = sheet_(section);
  if (!sh || sh.getLastRow() < 1) return { sh: sh, keys: [], rows: [] };
  const values = sh.getDataRange().getDisplayValues();
  const keys = values[0].map(keyOf_);
  let idCol = keys.indexOf('id');
  if (idCol < 0) {
    idCol = keys.length;
    sh.getRange(1, idCol + 1).setValue('id');
    keys.push('id');
  }
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const v = values[r];
    if (v.every(function (c) { return c === ''; })) continue;
    let id = v[idCol];
    if (!id) {
      id = Utilities.getUuid().slice(0, 8);
      sh.getRange(r + 1, idCol + 1).setValue(id);
    }
    const data = {};
    keys.forEach(function (k, i) { if (k !== 'id' && v[i] !== '' && v[i] !== undefined) data[k] = v[i]; });
    rows.push({ id: section + ':' + id, rowId: id, row: r + 1, data: data });
  }
  return { sh: sh, keys: keys, rows: rows };
}

function listAll_() {
  const items = [];
  Object.keys(TABS).forEach(function (sec) {
    if (PRIVATE_TABS.indexOf(sec) >= 0) return;
    read_(sec).rows.forEach(function (r) { items.push({ id: r.id, section: sec, data: r.data }); });
  });
  return { items: items, authed: true };
}

function save_(section, id, data) {
  let t = read_(section);
  if (!t.sh && NEW_TAB_HEAD[section]) {
    const sh = SpreadsheetApp.getActiveSpreadsheet().insertSheet(TABS[section]);
    sh.getRange(1, 1, 1, NEW_TAB_HEAD[section].length + 1).setValues([NEW_TAB_HEAD[section].concat(['id'])]);
    sh.setFrozenRows(1);
    t = read_(section);
  }
  if (!t.sh) return { error: '시트에 "' + TABS[section] + '" 탭이 없어요.' };
  // 새 필드가 오면 머리글에 열을 추가해요.
  Object.keys(data).forEach(function (k) {
    if (t.keys.indexOf(k) < 0) { t.sh.getRange(1, t.keys.length + 1).setValue(k); t.keys.push(k); }
  });
  const rowId = id ? String(id).split(':').pop() : Utilities.getUuid().slice(0, 8);
  const found = t.rows.filter(function (r) { return r.rowId === rowId; })[0];
  const line = t.keys.map(function (k) { return k === 'id' ? rowId : (data[k] !== undefined ? String(data[k]) : ''); });
  const target = found ? found.row : t.sh.getLastRow() + 1;
  const range = t.sh.getRange(target, 1, 1, line.length);
  range.setNumberFormat('@');  // 날짜·시간이 자동 변환되지 않게 글자로 저장
  range.setValues([line]);
  // 무엇이 바뀌었는지 (변경 기록용)
  const diff = {};
  if (found) Object.keys(Object.assign({}, found.data, data)).forEach(function (k) {
    if (k === 'at' || k === 'notion' || k === 'web' || k === 'src' || k === 'nid' || k === 'nsig' || k === 'mt') return;
    const a = String(found.data[k] === undefined ? '' : found.data[k]), b = String(data[k] === undefined ? '' : data[k]);
    if (a !== b) diff[k] = [a.slice(0, 60), b.slice(0, 60)];
  });
  return { ok: true, id: section + ':' + rowId, created: !found, diff: diff };
}

function remove_(section, id) {
  const t = read_(section);
  const rowId = String(id || '').split(':').pop();
  const found = t.rows.filter(function (r) { return r.rowId === rowId; })[0];
  if (!found) return { error: '이미 지워졌거나 찾을 수 없어요.' };
  // 바로 지우지 않고 "휴지통" 탭에 30일 동안 보관해요 (사이트에서 되돌리기 가능)
  const d = found.data;
  appendText_(trashSheet_(), [Utilities.getUuid().slice(0, 8), section, found.rowId, JSON.stringify(d), String(Date.now()),
    String(d.title || d.name || d.label || d.role || d.date || '').slice(0, 80)]);
  t.sh.deleteRow(found.row);
  return { ok: true, title: titleOf_(d), data: d };
}
// 숫자(시각)가 "1.79E+12"처럼 바뀌지 않게 글자로 한 줄 추가해요
function appendText_(sh, line) {
  const r = sh.getRange(sh.getLastRow() + 1, 1, 1, line.length);
  r.setNumberFormat('@'); r.setValues([line]);
}
function titleOf_(d) { return String(d.title || d.name || d.label || d.role || d.date || '').slice(0, 80); }

// ---------- 변경 기록 ("변경기록" 탭) ----------
// 사이트에서 추가·수정·삭제·복원할 때마다 한 줄씩 남겨요. 누가(이름) 무엇을 바꿨는지 사이트의 🕘 변경 기록에서 볼 수 있어요.
const LOG_TAB = '변경기록';
const LOG_HEAD = ['at', 'who', 'action', 'section', 'title', 'itemId', 'detail'];
const LOG_MAX = 3000;
function logSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(LOG_TAB);
  if (!sh) { sh = ss.insertSheet(LOG_TAB); sh.getRange(1, 1, 1, LOG_HEAD.length).setValues([LOG_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function log_(who, action, section, title, itemId, detail) {
  try {
    const sh = logSheet_();
    let dj = detail ? JSON.stringify(detail) : '';
    if (dj.length > 2000) dj = JSON.stringify(Object.keys(detail).reduce(function (o, k) { o[k] = ['…', '…']; return o; }, {}));
    appendText_(sh, [String(Date.now()), String(who || '').slice(0, 30), action, section || '', String(title || '').slice(0, 80), itemId || '', dj]);
    if (sh.getLastRow() > LOG_MAX + 300) sh.deleteRows(2, 300);   // 오래된 기록은 300줄씩 정리
  } catch (e) {}
}
function logList_(n) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOG_TAB);
  if (!sh || sh.getLastRow() < 2) return { log: [] };
  const cnt = Math.min(Math.max(n, 1), 1000), last = sh.getLastRow(), from = Math.max(2, last - cnt + 1);
  const v = sh.getRange(from, 1, last - from + 1, LOG_HEAD.length).getDisplayValues();
  return { log: v.map(function (r) { let d = null; try { d = r[6] ? JSON.parse(r[6]) : null; } catch (e) {} return { at: Number(r[0]) || 0, who: r[1], action: r[2], section: r[3], label: TABS[r[3]] || ({ staging: '동선·대본', sync: '가사 싱크' })[r[3]] || r[3], title: r[4], id: r[5], detail: d }; }).reverse() };
}

// ---------- 휴지통 ----------
function trashSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(TRASH_TAB);
  if (!sh) { sh = ss.insertSheet(TRASH_TAB); sh.getRange(1, 1, 1, TRASH_HEAD.length).setValues([TRASH_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function trashRows_() {
  const sh = trashSheet_(), v = sh.getDataRange().getDisplayValues(), rows = [];
  for (let i = 1; i < v.length; i++) if (v[i][0]) rows.push({ row: i + 1, trashId: v[i][0], section: v[i][1], itemId: v[i][2], data: v[i][3], at: Number(v[i][4]) || 0, title: v[i][5] });
  return { sh: sh, rows: rows };
}
function trashList_() {
  const t = trashRows_(), limit = Date.now() - TRASH_DAYS * 864e5;
  // 30일 지난 건 정리해요 (아래 행부터 지워야 번호가 안 밀려요)
  t.rows.filter(function (r) { return r.at && r.at < limit; }).sort(function (a, b) { return b.row - a.row; })
    .forEach(function (r) { try { t.sh.deleteRow(r.row); } catch (e) {} });
  return {
    trash: t.rows.filter(function (r) { return !r.at || r.at >= limit; }).map(function (r) {
      let data = {}; try { data = JSON.parse(r.data); } catch (e) {}
      return { trashId: r.trashId, section: r.section, label: TABS[r.section] || r.section, data: data, at: r.at, title: r.title };
    }).reverse()
  };
}
function restore_(trashId) {
  const t = trashRows_(), r = t.rows.filter(function (x) { return x.trashId === trashId; })[0];
  if (!r) return { error: '휴지통에서 찾지 못했어요. 이미 되돌렸을 수 있어요.' };
  let data = {}; try { data = JSON.parse(r.data); } catch (e) {}
  if (r.section === 'schedule') { delete data.nid; delete data.nsig; data.mt = String(Date.now()); }   // 되돌린 일정은 노션에 새로 올라가요
  const res = save_(r.section, r.section + ':' + r.itemId, data);
  if (res.error) return res;
  t.sh.deleteRow(r.row);
  return { ok: true, id: res.id, section: r.section, title: titleOf_(data) };
}

// ---------- 시트 자동 백업 ----------
// 편집기에서 setupBackup 을 한 번 실행하면, 매주 일요일 새벽에 이 시트의 사본을 드라이브 "(공연 이름) 백업" 폴더에 만들어요 (최근 8개 보관).
function setupBackup() {
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'backupNow') ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('backupNow').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(4).create();
  backupNow();
  Logger.log('매주 일요일 새벽 4시에 백업해요. 지금 첫 백업도 만들었어요.');
}
function backupNow() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  const name = ss.getName() + ' 백업 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HHmm');
  DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  const files = [], fi = folder.getFiles();
  while (fi.hasNext()) { const f = fi.next(); if (f.getName().indexOf(ss.getName() + ' 백업') === 0) files.push(f); }
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
}

// ---------- 대사 연습 녹음 (구글 드라이브) ----------

// 편집기에서 한 번 실행하면 폴더·탭을 만들고 드라이브 권한을 승인받아요.
function setupVoice() {
  voiceSheet_();
  const f = voiceFolder_();
  Logger.log('녹음 폴더: ' + f.getUrl());
}

function voiceSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(VOICE_TAB);
  if (!sh) {
    sh = ss.insertSheet(VOICE_TAB);
    sh.getRange(1, 1, 1, VOICE_HEAD.length).setValues([VOICE_HEAD]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function voiceFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('VOICE_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = DriveApp.getFoldersByName(VOICE_FOLDER);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(VOICE_FOLDER);
  props.setProperty('VOICE_FOLDER_ID', f.getId());
  return f;
}

function voiceRows_() {
  const sh = voiceSheet_();
  const v = sh.getDataRange().getDisplayValues();
  const head = v[0];
  const rows = [];
  for (let i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    const o = {};
    head.forEach(function (k, j) { o[k] = v[i][j]; });
    rows.push({ row: i + 1, o: o });
  }
  return { sh: sh, rows: rows };
}

function voiceList_() {
  return {
    voices: voiceRows_().rows.map(function (r) {
      const o = r.o;
      return { key: o.key, who: o.who, team: o.team, role: o.role, textKey: o.textKey, scene: o.scene, id: o.fileId, mime: o.mime, at: Number(o.at) || 0, size: Number(o.size) || 0 };
    })
  };
}

function safeName_(s) { return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 20) || 'x'; }

// 1단계(잠금 없이): 드라이브에 파일 만들기
function voiceUpload_(q) {
  if (!q.who || !q.role || !q.textKey || !q.data) return { error: '녹음 정보가 부족해요.' };
  if (String(q.data).length > 10 * 1024 * 1024) return { error: '녹음이 너무 길어요 (한 줄에 7MB까지).' };
  const mime = /^audio\/[\w.+-]+(;.*)?$/.test(q.mime || '') ? q.mime : 'audio/webm';
  const bytes = Utilities.base64Decode(q.data);
  const ext = /mp4|aac/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'webm';
  const name = safeName_(q.who) + '_' + safeName_(q.role) + '_' + Utilities.getUuid().slice(0, 8) + '.' + ext;
  const file = voiceFolder_().createFile(Utilities.newBlob(bytes, mime.split(';')[0], name));
  file.setDescription(String(q.text || '').slice(0, 500));
  return { file: file, mime: mime, size: bytes.length };
}
// 2단계(잠금 안에서): "녹음" 탭에 한 줄 쓰기
function voiceIndex_(q, up) {
  const file = up.file, mime = up.mime, bytes = { length: up.size };
  const key = [q.who, q.role, q.textKey].join('|');
  const t = voiceRows_();
  const found = t.rows.filter(function (r) { return r.o.key === key; })[0];
  const line = [key, q.who, q.team || '', q.role, String(q.text || '').slice(0, 1000), q.scene || '', file.getId(), mime, String(q.at || Date.now()), String(bytes.length), q.textKey];
  const target = found ? found.row : t.sh.getLastRow() + 1;
  const range = t.sh.getRange(target, 1, 1, line.length);
  range.setNumberFormat('@');
  range.setValues([line]);
  if (found && found.o.fileId) { try { DriveApp.getFileById(found.o.fileId).setTrashed(true); } catch (e) {} }
  return { ok: true, key: key, id: file.getId() };
}

function voiceSave_(q) { const up = voiceUpload_(q); return up.error ? up : voiceIndex_(q, up); }

// 목록("녹음" 탭)에 있는 파일만 내보내요. 다른 드라이브 파일은 절대 읽지 않아요.
function voiceGet_(id) {
  const r = voiceRows_().rows.filter(function (x) { return x.o.fileId === id; })[0];
  if (!r) return { error: '녹음을 찾지 못했어요.' };
  const blob = DriveApp.getFileById(id).getBlob();
  return { mime: r.o.mime, data: Utilities.base64Encode(blob.getBytes()) };
}

function voiceDelete_(key, who) {
  const t = voiceRows_();
  const found = t.rows.filter(function (r) { return r.o.key === key; })[0];
  if (!found) return { ok: true };
  if (who && found.o.who !== who) return { error: '내 녹음만 지울 수 있어요.' };
  try { DriveApp.getFileById(found.o.fileId).setTrashed(true); } catch (e) {}
  t.sh.deleteRow(found.row);
  return { ok: true };
}

// ---------- AR · MR 음원 (구글 드라이브 "(공연 이름) 음원" 폴더, 또는 스크립트 속성 TRACK_FOLDER_ID 의 폴더) ----------
const TRACK_FOLDER = SHOW_NAME + ' 음원';

function trackFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('TRACK_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = DriveApp.getFoldersByName(TRACK_FOLDER);
  if (!it.hasNext()) return null;
  const f = it.next();
  props.setProperty('TRACK_FOLDER_ID', f.getId());
  return f;
}

// 폴더·파일 이름에 mr / ar 이 있으면 그걸로 구분해요 (예: "킹키mr", "TalkFile_킹키ar")
function trackKind_(path) {
  if (/\.pdf$/i.test(path)) return 'score';   // 악보
  // 가장 안쪽 폴더부터 봐요 ("MR & AR/AR/…" 는 AR). 파일 이름에만 있으면 파일 이름으로
  const parts = String(path).split('/').reverse();
  const isMr = x => /(^|[^a-z])mr([^a-z]|$)/i.test(x), isAr = x => /(^|[^a-z])ar([^a-z]|$)/i.test(x);
  for (let i = 1; i < parts.length; i++) {        // parts[0] = 파일 이름
    const m = isMr(parts[i]), r = isAr(parts[i]);
    if (m && !r) return 'mr';
    if (r && !m) return 'ar';
  }
  if (isMr(parts[0]) && !isAr(parts[0])) return 'mr';
  if (isAr(parts[0]) && !isMr(parts[0])) return 'ar';
  return '';
}

function trackList_(fresh) {
  const cache = CacheService.getScriptCache();
  if (!fresh) { const c = cache.get('tracks'); if (c) return JSON.parse(c); }
  const root = trackFolder_();
  if (!root) return { tracks: [], error: '드라이브에 "' + TRACK_FOLDER + '" 폴더가 없어요.' };
  const out = [];
  (function walk(folder, path, depth) {
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      const name = f.getName();
      if (!/\.(mp3|m4a|wav|aac|ogg|pdf)$/i.test(name) && !/^audio\//.test(f.getMimeType())) continue;
      out.push({ id: f.getId(), name: name, folder: path, size: f.getSize(), kind: trackKind_(path + '/' + name) });
    }
    if (depth > 3) return;
    const subs = folder.getFolders();
    while (subs.hasNext()) { const sub = subs.next(); walk(sub, path ? path + '/' + sub.getName() : sub.getName(), depth + 1); }
  })(root, '', 0);
  const res = { tracks: out };
  try { cache.put('tracks', JSON.stringify(res), 600); } catch (e) {}
  return res;
}

// "(공연 이름) 음원" 폴더 안의 파일(음원·악보 PDF)만 내보내요.
function trackGet_(id) {
  let list = trackList_(false).tracks;
  if (!list.some(function (t) { return t.id === id; })) list = trackList_(true).tracks;
  const t = list.filter(function (x) { return x.id === id; })[0];
  if (!t) return { error: '음원을 찾지 못했어요.' };
  const blob = DriveApp.getFileById(id).getBlob();
  const mime = /\.pdf$/i.test(t.name) ? 'application/pdf' : (blob.getContentType() || 'audio/mpeg');
  return { mime: mime, name: t.name, data: Utilities.base64Encode(blob.getBytes()) };
}


// ---------- 노래 가사 싱크 ("싱크" 탭) ----------
// 음원(trackId)마다, 그 노래 구간(segKey)의 각 가사 줄이 몇 초에 시작하는지 저장해요.
// times = [[줄번호(구간 안에서 0부터), 초], ...]  — 한 사람이 탭해서 맞춰두면 모두가 써요.
const SYNC_TAB = '싱크';
const SYNC_HEAD = ['key', 'trackId', 'segKey', 'times', 'who', 'at', 'prevTimes', 'prevWho', 'history'];
const SYNC_KEEP = 10;   // 예전 싱크를 몇 개까지 남길지

function syncSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SYNC_TAB);
  if (!sh) {
    sh = ss.insertSheet(SYNC_TAB);
    sh.getRange(1, 1, 1, SYNC_HEAD.length).setValues([SYNC_HEAD]);
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < SYNC_HEAD.length) {
    sh.getRange(1, 1, 1, SYNC_HEAD.length).setValues([SYNC_HEAD]);   // 예전 탭에 새 칸(이전 싱크·기록) 추가
  }
  return sh;
}

function syncRows_() {
  const sh = syncSheet_();
  const v = sh.getDataRange().getDisplayValues();
  const head = v[0], rows = [];
  for (let i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    const o = {};
    head.forEach(function (k, j) { o[k] = v[i][j]; });
    rows.push({ row: i + 1, o: o });
  }
  return { sh: sh, rows: rows };
}

function syncList_() {
  return {
    syncs: syncRows_().rows.map(function (r) {
      let times = [];
      try { times = JSON.parse(r.o.times); } catch (e) {}
      const history = syncHistory_(r.o);
      return { key: r.o.key, trackId: r.o.trackId, segKey: r.o.segKey, times: times, who: r.o.who, at: Number(r.o.at) || 0,
        prev: history[0] ? history[0].times : null, prevWho: history[0] ? history[0].who : '', history: history };
    })
  };
}

function syncSave_(q) {
  if (!q.trackId || !q.segKey || !Array.isArray(q.times)) return { error: '싱크 정보가 부족해요.' };
  const times = q.times.filter(function (x) { return Array.isArray(x) && x.length === 2 && isFinite(x[0]) && isFinite(x[1]); })
    .slice(0, 400).map(function (x) { return [Math.round(x[0]), Math.round(x[1] * 100) / 100]; });
  const json = JSON.stringify(times);
  if (json.length > 40000) return { error: '싱크가 너무 길어요.' };
  const key = String(q.trackId).slice(0, 80) + '|' + String(q.segKey).slice(0, 120);
  const t = syncRows_();
  const found = t.rows.filter(function (r) { return r.o.key === key; })[0];
  // 덮어쓰기 전 싱크는 기록(history)에 남겨서, 나중에 골라서 되돌릴 수 있게 해요 (최근 SYNC_KEEP개)
  let history = found ? syncHistory_(found.o) : [];
  if (found && found.o.times && found.o.times !== json) {
    let cur = []; try { cur = JSON.parse(found.o.times); } catch (e) {}
    history.unshift({ times: cur, who: found.o.who || '', at: Number(found.o.at) || 0 });
  }
  history = history.filter(function (h) { return JSON.stringify(h.times) !== json; });   // 지금 것과 같은 건 빼요
  const seen = {};
  history = history.filter(function (h) { const k = JSON.stringify(h.times); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, SYNC_KEEP);
  let hjson = JSON.stringify(history);
  while (hjson.length > 45000 && history.length) { history.pop(); hjson = JSON.stringify(history); }
  const prevTimes = history[0] ? JSON.stringify(history[0].times) : '', prevWho = history[0] ? history[0].who : '';
  const line = [key, String(q.trackId).slice(0, 80), String(q.segKey).slice(0, 120), json, String(q.who || '').slice(0, 20), String(Date.now()), prevTimes, prevWho, hjson];
  const target = found ? found.row : t.sh.getLastRow() + 1;
  const range = t.sh.getRange(target, 1, 1, line.length);
  range.setNumberFormat('@');
  range.setValues([line]);
  return { ok: true, key: key };
}

// 기록 칸(history)을 읽어요. 예전 방식(prevTimes 하나만 있음)도 기록 1개로 바꿔서 돌려줘요.
function syncHistory_(o) {
  let h = [];
  try { h = o.history ? JSON.parse(o.history) : []; } catch (e) { h = []; }
  if (!h.length && o.prevTimes) { try { h = [{ times: JSON.parse(o.prevTimes), who: o.prevWho || '', at: 0 }]; } catch (e) {} }
  return h.filter(function (x) { return x && Array.isArray(x.times); });
}


// ---------- 동선·대본 정리본: 팀 공유본 ----------
// 누가 사이트에서 "모두에게 저장"을 누르면, 그 사람의 편집본(JSON)을 드라이브 "(공연 이름) 동선 공유" 폴더에 저장해요.
// 다른 팀원이 허브에서 동선·대본을 열면 더 최신인 공유본으로 열려요. 예전 공유본은 최근 10개까지 남겨요.
const STAGING_FOLDER = SHOW_NAME + ' 동선 공유';
const STAGING_KEEP = 10;
function stagingFolder_() {
  const it = DriveApp.getFoldersByName(STAGING_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(STAGING_FOLDER);
}
function stagingMeta_() {
  const raw = PropertiesService.getScriptProperties().getProperty('STAGING_META');
  return { meta: raw ? JSON.parse(raw) : null };
}
function stagingGet_() {
  const m = stagingMeta_().meta;
  if (!m || !m.fileId) return { meta: null, state: null };
  const text = DriveApp.getFileById(m.fileId).getBlob().getDataAsString('UTF-8');
  return { meta: m, state: text };
}
function stagingSave_(q) {
  const text = String(q.state || '');
  if (text.length < 100) return { error: '저장할 동선 데이터가 없어요.' };
  if (text.length > 20 * 1024 * 1024) return { error: '동선 데이터가 너무 커요.' };
  let st; try { st = JSON.parse(text); } catch (e) { return { error: '동선 데이터 형식이 잘못됐어요.' }; }
  if (!st || !Array.isArray(st.tabs)) return { error: '동선 데이터 형식이 잘못됐어요.' };
  const folder = stagingFolder_();
  const stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HHmm');
  const who = String(q.who || '').slice(0, 20);
  const file = folder.createFile(Utilities.newBlob(text, 'application/json', '동선 공유본 ' + stamp + (who ? ' ' + who : '') + '.json'));
  const meta = { fileId: file.getId(), at: Number(st.lastSavedAt) || Date.now(), savedAt: Date.now(), who: who, note: String(q.note || '').slice(0, 100), size: text.length };
  PropertiesService.getScriptProperties().setProperty('STAGING_META', JSON.stringify(meta));
  const files = [], fi = folder.getFiles();
  while (fi.hasNext()) files.push(fi.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(STAGING_KEEP).forEach(function (f) { f.setTrashed(true); });
  return { ok: true, meta: meta };
}


// ---------- 노션 "전체 수업영상" ↔ 사이트 연습영상 ----------
// 노션: "링크 목록" 아래 날짜 토글(예: 261213 …) 안의 표(제목 | 링크), "바로 재생" 아래 날짜 토글 안의 영상.
// · 노션 표에 있는 영상 중 사이트에 없는 것 → 사이트(시트 "연습영상")에 추가
// · 사이트에서 올린 영상 중 노션에 없는 것 → 노션의 같은 날짜 토글 표에 한 줄 + "바로 재생"에 영상 추가 (날짜 토글이 없으면 새로 만들어요)
// 같은 영상인지는 유튜브 영상 ID(없으면 주소)로 확인해요. 지우거나 고친 건 서로 따라가지 않아요.
// 설정: README의 "노션 연동" 순서대로 NOTION_TOKEN 을 넣고 setupNotionSync 를 한 번 실행하세요.
const NOTION_LINK_HEAD = '링크 목록', NOTION_PLAY_HEAD = '바로 재생';

function setupNotionSync() {
  if (!PropertiesService.getScriptProperties().getProperty('NOTION_TOKEN')) throw new Error('먼저 프로젝트 설정 → 스크립트 속성에 NOTION_TOKEN 을 넣어 주세요.');
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'notionSync') ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('notionSync').timeBased().everyMinutes(5).create();
  Logger.log(JSON.stringify(notionSync()));
}

function notion_(method, path, body) {
  const token = PropertiesService.getScriptProperties().getProperty('NOTION_TOKEN');
  const res = UrlFetchApp.fetch('https://api.notion.com/v1/' + path, {
    method: method, muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28' },
    payload: body ? JSON.stringify(body) : undefined
  });
  const code = res.getResponseCode(), j = JSON.parse(res.getContentText() || '{}');
  if (code >= 300) throw new Error('노션 ' + code + ': ' + (j.message || ''));
  return j;
}
function notionChildren_(id) {
  let out = [], cursor = null;
  do {
    const j = notion_('get', 'blocks/' + id + '/children?page_size=100' + (cursor ? '&start_cursor=' + cursor : ''));
    out = out.concat(j.results || []); cursor = j.has_more ? j.next_cursor : null;
  } while (cursor);
  return out;
}
const ntext_ = rt => (rt || []).map(function (t) { return t.plain_text != null ? t.plain_text : (t.text && t.text.content) || ''; }).join('');
const nhref_ = rt => { for (const t of (rt || [])) { const h = t.href || (t.text && t.text.link && t.text.link.url); if (h) return h; } const m = ntext_(rt).match(/https?:\/\/\S+/); return m ? m[0] : ''; };
const nhead_ = b => { const h = b[b.type]; return /^heading_/.test(b.type) ? ntext_(h.rich_text) : ''; };
const vkey_ = u => { const m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/)([\w-]{11})/); return m ? 'yt:' + m[1] : String(u || '').trim().replace(/[?#].*$/, ''); };
const ymd6_ = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[1].slice(2) + m[2] + m[3] : ''; };
const d6iso_ = t => { const m = String(t || '').match(/^\s*(\d{2})(\d{2})(\d{2})/); return m ? '20' + m[1] + '-' + m[2] + '-' + m[3] : ''; };

// 노션 페이지 구조 읽기
function notionRead_() {
  const top = notionChildren_(NOTION_VIDEO_PAGE);
  const li = top.findIndex(function (b) { return nhead_(b).indexOf(NOTION_LINK_HEAD) >= 0; });
  const pi = top.findIndex(function (b) { return nhead_(b).indexOf(NOTION_PLAY_HEAD) >= 0; });
  if (li < 0) throw new Error('노션 페이지에서 "' + NOTION_LINK_HEAD + '" 제목을 찾지 못했어요.');
  const toggles = function (from, to) { return top.slice(from + 1, to < 0 ? top.length : to).filter(function (b) { return /^heading_|^toggle$/.test(b.type) && b.has_children; }); };
  const linkT = toggles(li, pi > li ? pi : -1), playT = pi >= 0 ? toggles(pi, pi < li ? li : -1) : [];
  const items = [];
  linkT.forEach(function (tg) {
    const title = nhead_(tg) || ntext_((tg.toggle || {}).rich_text), date = d6iso_(title);
    const tables = notionChildren_(tg.id).filter(function (b) { return b.type === 'table'; });
    tables.forEach(function (tb) {
      notionChildren_(tb.id).forEach(function (row, i) {
        const cells = (row.table_row || {}).cells || [];
        const name = ntext_(cells[0]), url = nhref_(cells[1]) || nhref_(cells[0]);
        if (!url || (i === 0 && /^제목$/.test(name.trim()))) return;
        items.push({ date: date, title: name.trim() || ntext_(cells[1]).trim(), url: url, key: vkey_(url), table: tb.id });
      });
    });
  });
  return { top: top, linkHead: top[li], playHead: pi >= 0 ? top[pi] : null, linkT: linkT, playT: playT, items: items };
}
const rt_ = (content, url) => [{ type: 'text', text: url ? { content: content, link: { url: url } } : { content: content } }];
const row_ = (a, b, url) => ({ object: 'block', type: 'table_row', table_row: { cells: [rt_(a), rt_(b, url)] } });

function notionPush_(N, v) {
  const d6 = ymd6_(v.date) || ymd6_(Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'));
  const title = v.title || '연습 영상', url = v.url;
  // 1) 링크 목록: 같은 날짜 토글의 표에 한 줄
  const lt = N.linkT.filter(function (t) { return (nhead_(t) || '').trim().indexOf(d6) === 0; })[0];
  if (lt) {
    const tb = notionChildren_(lt.id).filter(function (b) { return b.type === 'table'; })[0];
    if (tb) notion_('patch', 'blocks/' + tb.id + '/children', { children: [row_(title, d6 + ' ' + title, url)] });
    else notion_('patch', 'blocks/' + lt.id + '/children', { children: [{ object: 'block', type: 'table', table: { table_width: 2, has_column_header: true, has_row_header: false, children: [row_('제목', '링크'), row_(title, d6 + ' ' + title, url)] } }] });
  } else {
    notion_('patch', 'blocks/' + NOTION_VIDEO_PAGE + '/children', { after: N.linkHead.id, children: [{ object: 'block', type: 'heading_2', heading_2: { rich_text: rt_(d6 + ' 연습 영상'), is_toggleable: true,
      children: [{ object: 'block', type: 'table', table: { table_width: 2, has_column_header: true, has_row_header: false, children: [row_('제목', '링크'), row_(title, d6 + ' ' + title, url)] } }] } }] });
  }
  // 2) 바로 재생: 같은 날짜 토글에 제목 + 영상
  if (N.playHead && /youtu|vimeo/.test(url)) {
    const play = [{ object: 'block', type: 'paragraph', paragraph: { rich_text: rt_(title) } }, { object: 'block', type: 'video', video: { type: 'external', external: { url: url } } }];
    const pt = N.playT.filter(function (t) { return (nhead_(t) || '').trim().indexOf(d6) === 0; })[0];
    if (pt) notion_('patch', 'blocks/' + pt.id + '/children', { children: play });
    else notion_('patch', 'blocks/' + NOTION_VIDEO_PAGE + '/children', { after: N.playHead.id, children: [{ object: 'block', type: 'heading_2', heading_2: { rich_text: rt_(d6 + ' 연습 영상'), is_toggleable: true, children: play } }] });
  }
}

// 기록 보관 모드: 기본정보 탭의 "보관 모드"가 "보관 중"이면 공연이 끝난 것 — 편집과 노션 연동을 멈춰요
function archived_() {
  try { const r = read_('settings').rows[0]; return !!(r && String(r.data.archived || '').trim() === '보관 중'); } catch (e) { return false; }
}
const ARCHIVE_OPEN = ['archive', 'feedback', 'settings'];   // 보관 중에도 쓸 수 있는 탭 (공연 기록·건의함·기본정보)
function notionSync() {
  if (archived_()) return { skipped: '기록 보관 중이라 노션과 맞추지 않아요.' };
  if (!PropertiesService.getScriptProperties().getProperty('NOTION_TOKEN')) return { skipped: '노션 연동이 설정되지 않았어요.' };
  const cache = CacheService.getScriptCache();
  if (cache.get('notionSyncRunning')) return { skipped: '이미 맞추는 중이에요.' };
  cache.put('notionSyncRunning', '1', 120);
  const res = { added: 0, pushed: 0, errors: [] };
  try {
    let N = notionRead_();
    const nkeys = {}; N.items.forEach(function (x) { nkeys[x.key] = 1; });
    const V = read_('videos').rows, vkeys = {};
    V.forEach(function (r) { vkeys[vkey_(r.data.url)] = 1; });
    // 노션 → 사이트
    const add = N.items.filter(function (x, i, a) { return !vkeys[x.key] && a.findIndex(function (y) { return y.key === x.key; }) === i; });
    if (add.length) lockDo_(function () { add.forEach(function (x) { const sr = save_('videos', null, { date: x.date, title: x.title, url: x.url, src: 'notion' }); log_('노션', '추가', 'videos', x.title, sr.id); res.added++; }); });
    // 사이트 → 노션 (사이트에서 올린 것만)
    V.filter(function (r) { return r.data.web === '1' && r.data.notion !== '1' && r.data.url && !nkeys[vkey_(r.data.url)]; }).forEach(function (r) {
      try {
        notionPush_(N, r.data); res.pushed++;
        lockDo_(function () { const d = Object.assign({}, r.data, { notion: '1' }); save_('videos', r.id, d); });
        N = notionRead_();
      } catch (e) { res.errors.push(String(r.data.title || '') + ': ' + e.message); }
    });
    // 이미 노션에 있는 사이트 영상은 표시만
    V.filter(function (r) { return r.data.web === '1' && r.data.notion !== '1' && nkeys[vkey_(r.data.url)]; }).forEach(function (r) {
      lockDo_(function () { save_('videos', r.id, Object.assign({}, r.data, { notion: '1' })); });
    });
  } catch (e) { res.errors.push(e.message); }
  // 일정 (영상과 따로: 한쪽이 실패해도 다른 쪽은 맞춰요)
  try { res.schedule = schedSync_(); res.errors = res.errors.concat(res.schedule.errors); delete res.schedule.errors; }
  catch (e) { res.errors.push('일정: ' + e.message); }
  finally {
    PropertiesService.getScriptProperties().setProperty('NOTION_LAST', JSON.stringify({ at: Date.now(), added: res.added, pushed: res.pushed, schedule: res.schedule || null, errors: res.errors.length }));
    cache.remove('notionSyncRunning');
  }
  return res;
}
// ---------- 일정 ↔ 노션 일정표 데이터베이스 (NOTION_SCHED_DB) ----------
// 노션 속성: 일정(제목) · 날짜(시간 포함) · 장소 · 종류 · 대상   ↔   사이트: title · date+start/end · place · kind · target
// 사이트의 참석·진행 넘버·메모는 사이트에만 있어요(노션에 안 보내요).
// 양쪽에서 고친 칸만 반대쪽에 옮기고, 같은 칸을 양쪽이 다르게 고쳤으면 더 나중에 고친 쪽이 이겨요.
// 노션 "종류 = 공연" 줄은 사이트의 공연일정 탭이 따로 있어서 맞추지 않아요.
const SF_ = ['t', 'd', 's', 'e', 'p', 'k', 'g'];   // (x = 노션 날짜 칸의 끝 날짜: 여러 날 일정은 사이트에 없는 값이라 노션 것을 그대로 지켜요)
let SCHED_TYPES = {};   // 노션 일정표 칸 종류 (장소가 "선택"인지 "텍스트"인지 등). 맞출 때마다 노션에서 읽어요
const propText_ = v => !v ? '' : v.type === 'select' ? ((v.select || {}).name || '') : v.type === 'multi_select' ? (v.multi_select || []).map(function (x) { return x.name; }).join(', ') : ntext_(v[v.type]);
function propVal_(name, val) {
  const ty = SCHED_TYPES[name] || (name === '일정' ? 'title' : name === '대상' ? 'rich_text' : 'select');
  if (ty === 'select') return { select: val ? { name: val.replace(/,/g, ' ') } : null };
  if (ty === 'multi_select') return { multi_select: val ? val.split(/\s*,\s*/).filter(Boolean).map(function (x) { return { name: x }; }) : [] };
  if (ty === 'title') return { title: [{ type: 'text', text: { content: val || '(제목 없음)' } }] };
  return { rich_text: val ? [{ type: 'text', text: { content: val } }] : [] };
}
const propSame_ = (name, v, val) => { const ty = SCHED_TYPES[name] || (v && v.type); return clean_(propText_(v)) === (ty === 'select' ? String(val || '').replace(/,/g, ' ') : String(val || '')); };
const hm_ = x => { const m = String(x || '').match(/^(\d{1,2}):(\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; };
const clean_ = x => String(x || '').replace(/\s+/g, ' ').trim();
function schedDelQueue_(nid) {
  const P = PropertiesService.getScriptProperties();
  let q = []; try { q = JSON.parse(P.getProperty('NOTION_SCHED_DEL') || '[]'); } catch (e) {}
  if (q.indexOf(nid) < 0) q.push(nid);
  P.setProperty('NOTION_SCHED_DEL', JSON.stringify(q.slice(-200)));
}
function siteRec_(d) { return { t: clean_(d.title), d: String(d.date || '').slice(0, 10), s: hm_(d.start), e: hm_(d.end), p: clean_(d.place), k: clean_(d.kind), g: clean_(d.target), x: '' }; }
// 노션 제목 끝의 "(14~16시)", "(13시 ~ 19시)", "(8-10)" 같은 시간을 시작·종료로 바꿔요 (날짜에 시간이 없는 줄만)
function titleTime_(t) {
  const m = t.match(/\s*\(\s*(\d{1,2})(?::(\d{2}))?\s*시?\s*[~\-–]\s*(\d{1,2})(?::(\d{2}))?\s*시?\s*\)\s*$/);
  if (!m) return null;
  const rest = t.slice(0, m.index);
  if (/\d+\s*(?::\d{2})?\s*시?\s*[~\-–]\s*\d+\s*(?::\d{2})?\s*시/.test(rest)) return null;   // 다른 시간이 또 있으면 손대지 않아요
  let a = +m[1], b = +m[3];
  if (a > 24 || b > 24) return null;
  if (a < 10) a += 12;                       // 연습은 오전 10시 전에 시작하지 않으니 "8-10"은 저녁 8~10시
  if (b <= a && b + 12 <= 24) b += 12;
  if (b <= a) return null;
  return { t: clean_(rest.replace(/[\s/·,]+$/, '')), s: ('0' + a).slice(-2) + ':' + (m[2] || '00'), e: ('0' + b).slice(-2) + ':' + (m[4] || '00') };
}
function notionRec_(pg) {
  const P = pg.properties || {};
  const r = { t: clean_(propText_(P['일정'])), d: '', s: '', e: '', p: clean_(propText_(P['장소'])), k: clean_(propText_(P['종류'])), g: clean_(propText_(P['대상'])), x: '' };
  const dt = P['날짜'] && P['날짜'].date;
  if (dt && dt.start) {
    if (/T/.test(dt.start)) {
      const a = new Date(dt.start);
      r.d = Utilities.formatDate(a, 'Asia/Seoul', 'yyyy-MM-dd'); r.s = Utilities.formatDate(a, 'Asia/Seoul', 'HH:mm');
      if (dt.end && /T/.test(dt.end)) r.e = Utilities.formatDate(new Date(dt.end), 'Asia/Seoul', 'HH:mm');
    } else {
      r.d = dt.start.slice(0, 10);
      if (dt.end && !/T/.test(dt.end) && dt.end.slice(0, 10) > r.d) r.x = dt.end.slice(0, 10);   // 여러 날 일정
      else { const tt = titleTime_(r.t); if (tt) { r.t = tt.t; r.s = tt.s; r.e = tt.e; } }
    }
  }
  return r;
}
function notionProps_(r) {
  const z = x => x ? x : null;
  const date = !r.d ? null : r.s ? { start: r.d + 'T' + r.s + ':00+09:00', end: r.e && r.e > r.s ? r.d + 'T' + r.e + ':00+09:00' : null } : { start: r.d, end: r.x && r.x > r.d ? r.x : null };
  const out = { '일정': propVal_('일정', r.t), '날짜': { date: date } };
  // 노션 일정표에 있는 칸만 보내요 (칸이 없으면 노션이 거절해요)
  [['장소', r.p], ['종류', r.k], ['대상', r.g]].forEach(function (x) { if (!Object.keys(SCHED_TYPES).length || SCHED_TYPES[x[0]]) out[x[0]] = propVal_(x[0], x[1]); });
  return out;
}
// 노션에 적힌 모습이 r 과 똑같은지 (제목 속 시간을 날짜 칸으로 옮겨야 하면 다른 걸로 봐요)
function notionSame_(pg, r) {
  const P = pg.properties || {}, dt = (P['날짜'] || {}).date, want = notionProps_(r)['날짜'].date;
  const iso = x => x ? (/T/.test(x) ? new Date(x).getTime() : x) : null;
  return clean_(propText_(P['일정'])) === (r.t || '(제목 없음)')
    && iso(dt && dt.start) === iso(want && want.start) && iso(dt && dt.end) === iso(want && want.end)
    && ['장소', '종류', '대상'].every(function (n, i) { return !P[n] && !SCHED_TYPES[n] ? true : propSame_(n, P[n], [r.p, r.k, r.g][i]); });
}
function similar_(a, b) {
  const g = x => { x = String(x || '').replace(/[\s\/·,()&~\-]+/g, '').toLowerCase(); const o = {}; for (let i = 0; i < x.length - 1; i++) o[x.substr(i, 2)] = 1; return o; };
  const A = g(a), B = g(b), ka = Object.keys(A), kb = Object.keys(B);
  if (!ka.length || !kb.length) return 0;
  return ka.filter(function (k) { return B[k]; }).length * 2 / (ka.length + kb.length);
}
function schedSync_() {
  const out = { pulled: 0, pushed: 0, created: 0, imported: 0, deleted: 0, archived: 0, errors: [] };
  const P = PropertiesService.getScriptProperties();
  // 1) 사이트에서 지운 일정 → 노션 보관(archive)
  let q = []; try { q = JSON.parse(P.getProperty('NOTION_SCHED_DEL') || '[]'); } catch (e) {}
  if (q.length) {
    const left = q.filter(function (nid) { try { notion_('patch', 'pages/' + nid, { archived: true }); out.archived++; return false; } catch (e) { return !/ 404/.test(e.message); } });
    P.setProperty('NOTION_SCHED_DEL', JSON.stringify(left));
  }
  // 2) 노션 일정표 칸 종류 + 전부 읽기
  try { const db = notion_('get', 'databases/' + NOTION_SCHED_DB); SCHED_TYPES = {}; Object.keys(db.properties || {}).forEach(function (k) { SCHED_TYPES[k] = db.properties[k].type; }); } catch (e) { SCHED_TYPES = {}; }
  let pages = [], cursor = null;
  do {
    const j = notion_('post', 'databases/' + NOTION_SCHED_DB + '/query', cursor ? { page_size: 100, start_cursor: cursor } : { page_size: 100 });
    pages = pages.concat(j.results || []); cursor = j.has_more ? j.next_cursor : null;
  } while (cursor);
  pages = pages.filter(function (pg) { return !pg.archived && !pg.in_trash; });
  const byId = {}; pages.forEach(function (pg) { byId[pg.id.replace(/-/g, '')] = pg; });
  const idOf = x => String(x || '').replace(/-/g, '');
  const ops = [];    // 노션에 할 일: { kind: 'create'|'patch', rowId, rec, nid }
  // 3) 사이트 쪽은 잠그고 한 번에
  lockDo_(function () {
    const rows = read_('schedule').rows;
    const linked = {}; rows.forEach(function (r) { if (r.data.nid) linked[idOf(r.data.nid)] = r; });
    // 3-a) 노션에서 지운(보관한) 일정 → 사이트에서도 휴지통으로 (한 번에 너무 많으면 사고일 수 있어 멈춰요)
    const gone = rows.filter(function (r) { return r.data.nid && !byId[idOf(r.data.nid)]; });
    if (gone.length > 5) out.errors.push('노션에서 사라진 일정이 ' + gone.length + '개나 돼서 사이트에서 지우지 않았어요. 노션 일정표를 확인해 주세요.');
    else gone.forEach(function (r) { const x = remove_('schedule', r.id); if (x.ok) { log_('노션', '삭제', 'schedule', x.title, r.id); out.deleted++; } });
    const free = rows.filter(function (r) { return !r.data.nid; });
    // 3-b) 노션 일정 하나씩
    pages.forEach(function (pg) {
      const N = notionRec_(pg), nid = idOf(pg.id);
      if (N.k === '공연' || /^공연$/.test(N.t)) return;     // 공연은 사이트의 공연일정 탭에 따로 있어요
      if (!N.t && !N.d) return;                      // 빈 줄
      let r = linked[nid], base = null;
      if (r) { try { base = JSON.parse(r.data.nsig || 'null'); } catch (e) {} }
      else {
        // 아직 짝이 없으면 같은 날짜의 사이트 일정 중 제목이 가장 비슷한 것과 짝지어요
        const same = free.filter(function (x) { return String(x.data.date || '').slice(0, 10) === N.d; });
        const nSame = pages.filter(function (p2) { const x = notionRec_(p2); return x.d === N.d && x.k !== '공연' && !/^공연$/.test(x.t) && !linked[idOf(p2.id)]; }).length;
        let best = null, bs = 0;
        same.forEach(function (x) { const sc = similar_(x.data.title, N.t); if (sc > bs) { bs = sc; best = x; } });
        if (best && (bs >= 0.3 || (same.length === 1 && nSame === 1))) { r = best; free.splice(free.indexOf(best), 1); }
      }
      if (!r) {     // 노션에만 있는 일정 → 사이트에 추가
        const sr = save_('schedule', null, { date: N.d, start: N.s, end: N.e, title: N.t, place: N.p, kind: N.k, target: N.g, nid: nid, nsig: JSON.stringify(N) });
        log_('노션', '추가', 'schedule', N.t, sr.id); out.imported++;
        if (!notionSame_(pg, N)) ops.push({ kind: 'patch', rowId: sr.id, rec: N, nid: nid });
        return;
      }
      const S = siteRec_(r.data), M = {};
      SF_.forEach(function (f) {
        if (S[f] === N[f]) M[f] = S[f];
        else if (!base) M[f] = N[f] !== '' ? N[f] : S[f];                       // 처음 짝지을 때: 노션 기준, 노션이 비었으면 사이트 값
        else if (S[f] === base[f]) M[f] = N[f];                                  // 노션만 고침
        else if (N[f] === base[f]) M[f] = S[f];                                  // 사이트만 고침
        else M[f] = (Number(r.data.mt) || 0) > new Date(pg.last_edited_time).getTime() ? S[f] : N[f];   // 둘 다 고침 → 나중 것
      });
      M.x = N.x;   // 여러 날 일정의 끝 날짜는 노션 것 그대로
      const siteChanged = SF_.some(function (f) { return M[f] !== S[f]; });
      const notionChanged = !notionSame_(pg, M);
      const d = Object.assign({}, r.data, { date: M.d, start: M.s, end: M.e, title: M.t, place: M.p, kind: M.k, target: M.g, nid: nid });
      // 노션에 보내야 하면 nsig 는 보낸 뒤에 바꿔요 (실패하면 다음에 다시 보내요)
      if (!notionChanged) d.nsig = JSON.stringify(M); else if (!base) d.nsig = JSON.stringify(N);
      if (siteChanged || d.nsig !== r.data.nsig || d.nid !== r.data.nid) {
        const before = r.data; save_('schedule', r.id, d);
        if (siteChanged) { const diff = {}; [['title', 't'], ['date', 'd'], ['start', 's'], ['end', 'e'], ['place', 'p'], ['kind', 'k'], ['target', 'g']].forEach(function (x) { if (S[x[1]] !== M[x[1]]) diff[x[0]] = [S[x[1]], M[x[1]]]; }); log_('노션', '수정', 'schedule', M.t, r.id, diff); out.pulled++; }
      }
      if (notionChanged) ops.push({ kind: 'patch', rowId: r.id, rec: M, nid: nid });
    });
    // 3-c) 사이트에만 있는 일정 → 노션에 새로 (이 기능 전부터 있던 옛 일정은 올리지 않고, 사이트에서 추가·수정한 것만)
    free.forEach(function (r) {
      const S = siteRec_(r.data);
      if ((!S.t && !S.d) || !r.data.mt) return;
      ops.push({ kind: 'create', rowId: r.id, rec: S });
    });
  });
  // 4) 노션에 반영 (잠금 밖에서), 성공한 것만 사이트에 표시
  const done = [];
  ops.forEach(function (op) {
    try {
      if (op.kind === 'create') { const pg = notion_('post', 'pages', { parent: { database_id: NOTION_SCHED_DB }, properties: notionProps_(op.rec) }); op.nid = idOf(pg.id); out.created++; }
      else { notion_('patch', 'pages/' + op.nid, { properties: notionProps_(op.rec) }); out.pushed++; }
      done.push(op);
    } catch (e) { out.errors.push('일정 "' + op.rec.t + '": ' + e.message); }
  });
  if (done.length) lockDo_(function () {
    const rows = read_('schedule').rows;
    done.forEach(function (op) {
      const r = rows.filter(function (x) { return x.id === op.rowId; })[0];
      if (!r) return;
      save_('schedule', r.id, Object.assign({}, r.data, { nid: op.nid, nsig: JSON.stringify(op.rec) }));
    });
  });
  return out;
}

function lockDo_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('시트가 바빠요');
  try { return fn(); } finally { lock.releaseLock(); }
}


// ---------- 팀 진도 (공유를 켠 사람만) — "진도" 탭 ----------
const PROG_TAB = '진도';
const PROG_HEAD = ['key', 'who', 'team', 'roles', 'scene', 'best', 'last', 'times', 'total', 'at'];
function progSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(PROG_TAB);
  if (!sh) { sh = ss.insertSheet(PROG_TAB); sh.getRange(1, 1, 1, PROG_HEAD.length).setValues([PROG_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function progRows_() {
  const sh = progSheet_(), v = sh.getDataRange().getDisplayValues(), rows = [];
  for (let i = 1; i < v.length; i++) if (v[i][0]) { const o = {}; PROG_HEAD.forEach(function (k, j) { o[k] = v[i][j]; }); rows.push({ row: i + 1, o: o }); }
  return { sh: sh, rows: rows };
}
function progressList_() {
  return { progress: progRows_().rows.map(function (r) { const o = r.o; return { who: o.who, team: o.team, roles: o.roles, scene: o.scene, best: +o.best || 0, last: +o.last || 0, times: +o.times || 0, total: +o.total || 0, at: +o.at || 0 }; }) };
}
// 한 사람의 장면별 진도를 통째로 바꿔요. off=true 이면 그 사람 줄을 모두 지워요 (공유 끄기)
function progressSave_(q) {
  const who = String(q.who || '').trim().slice(0, 20);
  if (!who) return { error: '이름이 없어요.' };
  const t = progRows_();
  t.rows.filter(function (r) { return r.o.who === who; }).sort(function (a, b) { return b.row - a.row; }).forEach(function (r) { t.sh.deleteRow(r.row); });
  if (q.off) return { ok: true, removed: true };
  const list = (q.rows || []).slice(0, 80), now = String(Date.now());
  list.forEach(function (x) {
    t.sh.appendRow([who + '|' + String(x.scene).slice(0, 80), who, String(q.team || '').slice(0, 4), String((q.roles || []).join(', ')).slice(0, 60), String(x.scene).slice(0, 80),
      String(+x.best || 0), String(+x.last || 0), String(+x.times || 0), String(+x.total || 0), String(x.at || now)]);
  });
  return { ok: true, saved: list.length };
}
