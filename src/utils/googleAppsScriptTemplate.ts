export interface GoogleAppsScriptTemplateOptions {
  spreadsheetId?: string;
  driveFolderId?: string;
  apiToken?: string;
}

export function generateGoogleAppsScriptCode(
  options: GoogleAppsScriptTemplateOptions = {}
): string {
  const spreadsheetId = (options.spreadsheetId || '').trim();
  const driveFolderId = (options.driveFolderId || '').trim();
  const apiToken = (options.apiToken || '').trim();

  return `/**
 * ============================================================================
 * GOOGLE APPS SCRIPT DATABASE ENGINE — PORTAL HRGA PT SEIKOU SEAT COVER
 * Menghubungkan Aplikasi Web langsung ke Google Sheets (Tabel Database)
 * dan Google Drive (Penyimpanan Foto/Bukti/Dokumen & Backup Snapshot JSON).
 * Tanpa Firebase / Tanpa Biaya Kuota Read Harian!
 * ============================================================================
 * CARA PASANG:
 * 1. Buka https://script.google.com -> Klik "Project Baru" (New Project).
 * 2. Hapus kode bawaan, lalu TEMPEL (Paste) seluruh kode ini ke Code.gs.
 * 3. Klik tombol Simpan (Ctrl+S).
 * 4. Klik "Terapkan" (Deploy) -> "Deployment Baru" (New deployment).
 * 5. Pilih jenis: "Aplikasi Web" (Web app).
 *    - Jalankan sebagai (Execute as): Saya (Me / akun Google Anda)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 6. Klik "Terapkan" (Deploy), izinkan akses Google Sheets & Drive,
 *    lalu salin "URL Aplikasi Web" (.../exec) ke Pengaturan Database di Aplikasi.
 * ============================================================================
 */

var CONFIG = {
  SPREADSHEET_ID: ${JSON.stringify(spreadsheetId)},
  DRIVE_FOLDER_ID: ${JSON.stringify(driveFolderId)},
  API_TOKEN: ${JSON.stringify(apiToken)},
  DEFAULT_SPREADSHEET_NAME: 'DB Portal HRGA - PT Seikou Seat Cover',
  DEFAULT_FOLDER_NAME: 'PT Seikou HRGA Database (Drive)',
  MAX_CELL_JSON_CHARS: 45000
};

var ALL_COLLECTIONS = [
  'users',
  'requests',
  'vehicles',
  'vehicle_inspections',
  'vehicle_audit_logs',
  'vehicle_notifications',
  'driver_attendances',
  'vehicle_fuel_logs',
  'driver_schedules',
  'vehicle_repairs',
  'inventory_items',
  'inventory_transactions',
  'audit_5s_records',
  'audit_5s_schedules',
  'audit_5s_notifications',
  'settings'
];

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyToken(token) {
  if (!CONFIG.API_TOKEN) return true;
  return String(token || '') === String(CONFIG.API_TOKEN);
}

function getOrInitSpreadsheet() {
  var props = PropertiesService.getScriptProperties();
  var ssId = CONFIG.SPREADSHEET_ID || props.getProperty('SEIKOU_SS_ID') || '';
  var ss = null;

  if (ssId) {
    try {
      ss = SpreadsheetApp.openById(ssId);
    } catch (e) {
      ss = null;
    }
  }

  if (!ss) {
    var folder = getOrInitDriveFolder();
    ss = SpreadsheetApp.create(CONFIG.DEFAULT_SPREADSHEET_NAME);
    ssId = ss.getId();
    props.setProperty('SEIKOU_SS_ID', ssId);
    try {
      var file = DriveApp.getFileById(ssId);
      folder.addFile(file);
    } catch (err) {
      // Abaikan jika gagal memindahkan ke folder
    }
  }

  return ss;
}

function getOrInitDriveFolder() {
  var props = PropertiesService.getScriptProperties();
  var folderId = CONFIG.DRIVE_FOLDER_ID || props.getProperty('SEIKOU_DRIVE_FOLDER_ID') || '';
  var folder = null;

  if (folderId) {
    try {
      folder = DriveApp.getFolderById(folderId);
    } catch (e) {
      folder = null;
    }
  }

  if (!folder) {
    var existing = DriveApp.getFoldersByName(CONFIG.DEFAULT_FOLDER_NAME);
    if (existing.hasNext()) {
      folder = existing.next();
    } else {
      folder = DriveApp.createFolder(CONFIG.DEFAULT_FOLDER_NAME);
    }
    props.setProperty('SEIKOU_DRIVE_FOLDER_ID', folder.getId());
  }

  return folder;
}

function getSubfolder(parentFolder, name) {
  var it = parentFolder.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parentFolder.createFolder(name);
}

function saveBase64FileToDrive(base64DataUrl, fileNamePrefix, subfolderName) {
  var match = String(base64DataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;

  var mimeType = match[1] || 'application/octet-stream';
  var rawBase64 = match[2];
  var ext = 'bin';
  if (mimeType.indexOf('png') !== -1) ext = 'png';
  else if (mimeType.indexOf('jpeg') !== -1 || mimeType.indexOf('jpg') !== -1) ext = 'jpg';
  else if (mimeType.indexOf('webp') !== -1) ext = 'webp';
  else if (mimeType.indexOf('svg') !== -1) ext = 'svg';
  else if (mimeType.indexOf('pdf') !== -1) ext = 'pdf';
  else if (mimeType.indexOf('mp4') !== -1) ext = 'mp4';
  else if (mimeType.indexOf('webm') !== -1) ext = 'webm';
  else if (mimeType.indexOf('quicktime') !== -1 || mimeType.indexOf('mov') !== -1) ext = 'mov';
  else if (mimeType.indexOf('m4v') !== -1) ext = 'm4v';
  else if (mimeType.indexOf('ogg') !== -1) ext = 'ogg';
  else if (mimeType.indexOf('3gpp') !== -1 || mimeType.indexOf('3gp') !== -1) ext = '3gp';

  var rootFolder = getOrInitDriveFolder();
  var targetFolder = subfolderName ? getSubfolder(rootFolder, subfolderName) : rootFolder;
  var bytes = Utilities.base64Decode(rawBase64);
  var safeName = (fileNamePrefix || 'media') + '_' + Date.now() + '.' + ext;
  var blob = Utilities.newBlob(bytes, mimeType, safeName);
  var file = targetFolder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    // Tetap gunakan ID file meski policy domain membatasi sharing publik
  }

  var fileId = file.getId();
  var viewUrl = mimeType.indexOf('image/') === 0
    ? 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200'
    : file.getUrl();

  return {
    fileId: fileId,
    url: viewUrl,
    webViewLink: file.getUrl()
  };
}

/**
 * Otomatis memindahkan gambar base64 besar dari record ke Google Drive
 * agar Google Sheets selalu cepat dan tidak pernah melebihi batas 50.000 karakter/sel.
 */
function offloadLargeMediaToDrive(value, prefix) {
  if (typeof value === 'string') {
    if (
      (value.indexOf('data:image/') === 0 ||
        value.indexOf('data:video/') === 0 ||
        value.indexOf('data:application/pdf') === 0) &&
      value.length > 25000
    ) {
      var targetSub =
        value.indexOf('data:video/') === 0
          ? 'Media_Videos'
          : value.indexOf('data:application/pdf') === 0
          ? 'Media_Docs'
          : 'Media_Photos';
      var uploaded = saveBase64FileToDrive(value, prefix || 'lampiran', targetSub);
      if (uploaded && uploaded.fileId) {
        return '/api/media/drive/' + uploaded.fileId;
      }
      if (uploaded && uploaded.url) {
        return uploaded.url;
      }
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(function(item, idx) {
      return offloadLargeMediaToDrive(item, (prefix || 'item') + '_' + idx);
    });
  }
  if (value && typeof value === 'object') {
    var out = {};
    var keys = Object.keys(value);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      out[k] = offloadLargeMediaToDrive(value[k], (prefix || 'rec') + '_' + k);
    }
    return out;
  }
  return value;
}

function encodeJsonForSheetCell(obj, collectionName, recordId) {
  var cleaned = offloadLargeMediaToDrive(obj, collectionName + '_' + recordId);
  var str = JSON.stringify(cleaned);
  if (str.length <= CONFIG.MAX_CELL_JSON_CHARS) {
    return str;
  }
  var rootFolder = getOrInitDriveFolder();
  var overflowFolder = getSubfolder(rootFolder, 'Records_Overflow');
  var fileName = collectionName + '__' + recordId + '.json';
  var existing = overflowFolder.getFilesByName(fileName);
  var file;
  if (existing.hasNext()) {
    file = existing.next();
    file.setContent(str);
  } else {
    file = overflowFolder.createFile(fileName, str, MimeType.PLAIN_TEXT);
  }
  return JSON.stringify({ __driveFileId: file.getId(), id: recordId });
}

function decodeJsonFromSheetCell(cellStr) {
  if (!cellStr) return null;
  var parsed = JSON.parse(cellStr);
  if (parsed && parsed.__driveFileId) {
    try {
      var file = DriveApp.getFileById(parsed.__driveFileId);
      return JSON.parse(file.getBlob().getDataAsString());
    } catch (e) {
      return parsed;
    }
  }
  return parsed;
}

function getOrCreateSheet(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    var headers = ['id', 'label_ringkasan', 'status_atau_kategori', 'tanggal_referensi', 'updated_at', '_json'];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground('#0B2545')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(1, 180);
    sheet.setColumnWidth(2, 260);
    sheet.setColumnWidth(3, 180);
    sheet.setColumnWidth(4, 150);
    sheet.setColumnWidth(5, 180);
    sheet.setColumnWidth(6, 420);
  }
  return sheet;
}

function extractRowValues(item, collectionName, recordId) {
  var label = item.name || item.title || item.ticketNumber || item.auditNumber || item.plateNumber || item.destination || item.txNumber || item.driverName || recordId;
  var statusOrCat = item.status || item.role || item.category || item.type || item.grade || item.department || '-';
  var dateRef = item.date || item.auditDate || item.repairDate || item.createdAt || item.timestamp || '-';
  var updatedAt = item.updatedAt || new Date().toISOString();
  var jsonStr = encodeJsonForSheetCell(item, collectionName, recordId);
  return [String(recordId), String(label), String(statusOrCat), String(dateRef), String(updatedAt), jsonStr];
}

function readCollectionData(ss, collectionName) {
  var sheet = ss.getSheetByName(collectionName);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var lastCol = Math.max(sheet.getLastColumn(), 6);
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var jsonColIdx = headers.indexOf('_json');
  if (jsonColIdx === -1) jsonColIdx = 5;

  var items = [];
  for (var i = 0; i < values.length; i++) {
    var rawJson = values[i][jsonColIdx];
    if (!rawJson) continue;
    try {
      var parsed = decodeJsonFromSheetCell(String(rawJson));
      if (parsed) items.push(parsed);
    } catch (e) {
      // Lewati baris rusak
    }
  }
  return items;
}

function upsertRecord(ss, collectionName, recordId, item) {
  var sheet = getOrCreateSheet(ss, collectionName);
  var lastRow = sheet.getLastRow();
  var rowValues = extractRowValues(item, collectionName, recordId);

  if (lastRow >= 2) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(recordId)) {
        sheet.getRange(i + 2, 1, 1, rowValues.length).setValues([rowValues]);
        return;
      }
    }
  }
  sheet.appendRow(rowValues);
}

function deleteRecord(ss, collectionName, recordId) {
  var sheet = ss.getSheetByName(collectionName);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === String(recordId)) {
      sheet.deleteRow(i + 2);
    }
  }
}

function replaceCollectionBulk(ss, collectionName, items) {
  var sheet = getOrCreateSheet(ss, collectionName);
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, 6).clearContent();
  }
  if (!items || items.length === 0) return;

  var rows = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var id = item.id || item.key || ('row_' + i);
    rows.push(extractRowValues(item, collectionName, id));
  }
  sheet.getRange(2, 1, rows.length, 6).setValues(rows);
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!verifyToken(params.token)) {
      return jsonResponse({ ok: false, error: 'Token API tidak valid.' });
    }

    var action = params.action || 'ping';
    var ss = getOrInitSpreadsheet();
    var folder = getOrInitDriveFolder();

    if (action === 'ping') {
      var counts = {};
      for (var i = 0; i < ALL_COLLECTIONS.length; i++) {
        var name = ALL_COLLECTIONS[i];
        var sh = ss.getSheetByName(name);
        counts[name] = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
      }
      return jsonResponse({
        ok: true,
        message: 'Terhubung ke Google Sheets & Google Drive via Apps Script!',
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        driveFolderId: folder.getId(),
        driveFolderName: folder.getName(),
        driveFolderUrl: folder.getUrl(),
        counts: counts,
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'getCollection') {
      var colName = params.collection || '';
      if (!colName) return jsonResponse({ ok: false, error: 'Parameter collection wajib diisi.' });
      return jsonResponse({
        ok: true,
        collection: colName,
        items: readCollectionData(ss, colName),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'getAll') {
      var result = {};
      for (var j = 0; j < ALL_COLLECTIONS.length; j++) {
        var c = ALL_COLLECTIONS[j];
        result[c] = readCollectionData(ss, c);
      }
      return jsonResponse({
        ok: true,
        collections: result,
        spreadsheetUrl: ss.getUrl(),
        driveFolderUrl: folder.getUrl(),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'getFileBase64') {
      var targetFileId = params.fileId || '';
      if (!targetFileId) return jsonResponse({ ok: false, error: 'fileId wajib diisi.' });
      var targetFile = DriveApp.getFileById(targetFileId);
      var blob = targetFile.getBlob();
      var bytes = blob.getBytes();
      if (bytes.length > 18 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: 'Ukuran file melebihi batas transfer base64 GAS (18 MB).' });
      }
      return jsonResponse({
        ok: true,
        fileId: targetFileId,
        fileName: targetFile.getName(),
        mimeType: blob.getContentType(),
        base64: Utilities.base64Encode(bytes)
      });
    }

    return jsonResponse({ ok: false, error: 'Action GET tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(rawBody);

    if (!verifyToken(body.token)) {
      return jsonResponse({ ok: false, error: 'Token API tidak valid.' });
    }

    var action = body.action || '';
    var ss = getOrInitSpreadsheet();
    var folder = getOrInitDriveFolder();

    if (action === 'upsert') {
      var col = body.collection;
      var item = body.item;
      var id = body.id || (item && (item.id || item.key));
      if (!col || !item || !id) {
        return jsonResponse({ ok: false, error: 'collection, id, dan item wajib diisi.' });
      }
      upsertRecord(ss, col, id, item);
      return jsonResponse({ ok: true, id: id, collection: col });
    }

    if (action === 'delete') {
      var delCol = body.collection;
      var delId = body.id;
      if (!delCol || !delId) {
        return jsonResponse({ ok: false, error: 'collection dan id wajib diisi.' });
      }
      deleteRecord(ss, delCol, delId);
      return jsonResponse({ ok: true, deletedId: delId, collection: delCol });
    }

    if (action === 'saveSetting') {
      var key = body.key;
      var val = body.value;
      if (!key) return jsonResponse({ ok: false, error: 'key setting wajib diisi.' });
      upsertRecord(ss, 'settings', key, { id: key, key: key, value: val, updatedAt: new Date().toISOString() });
      return jsonResponse({ ok: true, key: key });
    }

    if (action === 'replaceCollection') {
      var rCol = body.collection;
      var rItems = body.items || [];
      replaceCollectionBulk(ss, rCol, rItems);
      return jsonResponse({ ok: true, collection: rCol, count: rItems.length });
    }

    if (action === 'pushAll') {
      var collections = body.collections || {};
      var keys = Object.keys(collections);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (Array.isArray(collections[k])) {
          replaceCollectionBulk(ss, k, collections[k]);
        }
      }
      return jsonResponse({
        ok: true,
        syncedCollections: keys.length,
        spreadsheetUrl: ss.getUrl(),
        driveFolderUrl: folder.getUrl(),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'uploadFile') {
      var base64Data = body.base64Data || '';
      var fileName = body.fileName || 'file_seikou';
      var subfolder = body.subfolder || 'Media_Photos';
      var saved = saveBase64FileToDrive(base64Data, fileName, subfolder);
      if (!saved) {
        return jsonResponse({ ok: false, error: 'Format base64Data tidak valid.' });
      }
      return jsonResponse({
        ok: true,
        fileId: saved.fileId,
        url: saved.url,
        webViewLink: saved.webViewLink
      });
    }

    if (action === 'backupDrive') {
      var backupPayload = body.snapshot || {};
      var backupsFolder = getSubfolder(folder, 'Backups');
      var stamp = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd_HHmmss');
      var bFileName = 'Backup-Seikou-HRGA-' + stamp + '.json';
      var bFile = backupsFolder.createFile(bFileName, JSON.stringify(backupPayload, null, 2), MimeType.PLAIN_TEXT);
      return jsonResponse({
        ok: true,
        fileId: bFile.getId(),
        fileName: bFileName,
        fileUrl: bFile.getUrl(),
        driveFolderUrl: backupsFolder.getUrl(),
        timestamp: new Date().toISOString()
      });
    }

    return jsonResponse({ ok: false, error: 'Action POST tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
`;
}
