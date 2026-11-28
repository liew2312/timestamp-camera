/**
 * กล้อง Timestamp → Google Drive
 * Web App รับรูปจากแอป แล้วบันทึกลงโฟลเดอร์ใน Google Drive
 *
 * ROOT_FOLDER_ID : โฟลเดอร์หลัก
 * SECRET_KEY     : รหัสลับ ต้องตรงกับที่ตั้งในแอป
 */
const ROOT_FOLDER_ID = 'ใส่ ID โฟลเดอร์ Google Drive';
const SECRET_KEY = 'ใส่รหัสลับของคุณ';

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== SECRET_KEY) return json_({ ok: false, error: 'รหัสไม่ถูกต้อง' });
  const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
  const folders = [];
  const MAX = 500, DEPTH = 4;
  let truncated = false;
  (function walk(folder, prefix, depth) {
    const it = folder.getFolders();
    while (it.hasNext()) {
      if (folders.length >= MAX) { truncated = true; return; }
      const f = it.next();
      const path = prefix ? prefix + '/' + f.getName() : f.getName();
      folders.push(path);
      if (depth < DEPTH) walk(f, path, depth + 1);
    }
  })(root, '', 1);
  return json_({ ok: true, root: root.getName(), folders: folders, truncated: truncated });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.key !== SECRET_KEY) return json_({ ok: false, error: 'รหัสไม่ถูกต้อง' });
    if (!body.data || !body.name) return json_({ ok: false, error: 'ข้อมูลไม่ครบ' });

    const folder = resolveFolder_(body.folder || '');
    const bytes = Utilities.base64Decode(body.data);
    const blob = Utilities.newBlob(bytes, body.mime || 'image/jpeg', safeName_(body.name));
    const file = folder.createFile(blob);
    if (body.description) file.setDescription(String(body.description).slice(0, 500));
    return json_({ ok: true, id: file.getId(), url: file.getUrl(), folder: folder.getName() });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/** "Centro/แปลง A-12" → สร้างโฟลเดอร์ย่อยตามลำดับ (ถ้ายังไม่มี) ใต้โฟลเดอร์หลัก */
function resolveFolder_(path) {
  let folder = DriveApp.getFolderById(ROOT_FOLDER_ID);
  const parts = String(path).split('/').map(s => safeName_(s.trim())).filter(Boolean).slice(0, 5);
  if (!parts.length) return folder;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    for (const name of parts) {
      const it = folder.getFoldersByName(name);
      folder = it.hasNext() ? it.next() : folder.createFolder(name);
    }
  } finally {
    lock.releaseLock();
  }
  return folder;
}

function safeName_(s) {
  return String(s).replace(/[\\:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** กด Run ฟังก์ชันนี้ครั้งแรกเพื่ออนุญาตสิทธิ์ Drive */
function setup() {
  Logger.log('เชื่อมต่อโฟลเดอร์: ' + DriveApp.getFolderById(ROOT_FOLDER_ID).getName());
}
