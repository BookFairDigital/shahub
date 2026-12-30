/**
 * SHA HUB — print file upload to Google Drive
 * ------------------------------------------------------------
 * Paste this whole file into script.google.com (see
 * STORAGE-SETUP.md), set UPLOAD_TOKEN below to the same long
 * random word you enter in SHA HUB Admin -> Settings ->
 * "Upload token", then deploy as a Web app:
 *   Execute as: Me
 *   Who has access: Anyone
 * Copy the web app URL into Admin -> Settings ->
 * "Google Drive upload endpoint URL" and choose the
 * "Google Drive" storage provider.
 *
 * The endpoint URL is not a password: anyone who has it can
 * try to upload. The token check + size/type limits below
 * stop casual misuse. Keep the token long and private.
 */

var UPLOAD_TOKEN = "CHANGE-ME-long-random-word";
var MAX_BYTES = 20 * 1024 * 1024; // 20 MB
var ALLOWED = [
  "application/pdf",
  "image/png", "image/jpeg", "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (!body || body.token !== UPLOAD_TOKEN) {
      return json({ ok: false, error: "Bad token" });
    }
    if (ALLOWED.indexOf(body.mime) < 0) {
      return json({ ok: false, error: "File type not allowed" });
    }
    var bytes = Utilities.base64Decode(body.data || "");
    if (!bytes.length || bytes.length > MAX_BYTES) {
      return json({ ok: false, error: "File too large or empty" });
    }
    var folderName = String(body.folder || "SHA HUB Print Orders").slice(0, 80);
    var folders = DriveApp.getFoldersByName(folderName);
    var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

    var safeName = String(body.filename || "print-file").replace(/[\\/:*?"<>|]/g, "_").slice(0, 120);
    var prefix = [body.orderNo, body.pin].filter(Boolean).join("-");
    var blob = Utilities.newBlob(bytes, body.mime, (prefix ? prefix + " " : "") + safeName);
    var file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return json({ ok: true, fileId: file.getId(), url: file.getUrl(),
      directUrl: "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w900" });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() {
  return json({ ok: true, service: "SHA HUB print upload" });
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
