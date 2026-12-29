// 宛名印刷ツールのサーバー側（Google Apps Script）
// 「アクセスしているユーザー」として動くので、各自が自分のファイルだけを使う。
// 権限は drive.file だけ。このツールで作ったスプレッドシート以外は読めない。

const STATE = 'state'; // ファイルのIDと名前、印刷の設定。利用者ごとに保存し、住所は保存しない

function doGet() {
  const boot = {
    state: PropertiesService.getUserProperties().getProperty(STATE) || '',
  };
  // </script> などで途切れないように < を置き換える
  const json = JSON.stringify(boot).replace(/</g, '\\u003c');
  const html = HtmlService.createHtmlOutputFromFile('index').getContent().replace('"%BOOT%"', () => json);
  return HtmlService.createHtmlOutput(html)
    .setTitle('宛名印刷ツール')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function saveState(s) {
  PropertiesService.getUserProperties().setProperty(STATE, String(s));
}

// このツールで作ったスプレッドシートの一覧（新しい順）
function listFiles() {
  const r = Drive.Files.list({
    q: "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false",
    orderBy: 'modifiedTime desc',
    pageSize: 50,
    fields: 'files(id,name,modifiedTime)',
  });
  return r.files || [];
}

// names の順に、各シートの値を返す。シートがなければ値は返さず、いまあるシート名を返す
function loadFile(id, names) {
  let m;
  try {
    m = Sheets.Spreadsheets.get(id, { fields: 'properties.title,sheets.properties(sheetId,title)' });
  } catch (e) {
    if (/not found|permission|404|403/i.test(e.message)) return { error: 'missing', detail: e.message };
    throw e;
  }
  const tabs = m.sheets.map((s) => ({ id: s.properties.sheetId, title: s.properties.title }));
  const out = { id, name: m.properties.title, tabs, values: null };
  if (names.every((n) => tabs.some((t) => t.title === n))) {
    const v = Sheets.Spreadsheets.Values.batchGet(id, { ranges: names.map((n) => `'${n}'`) });
    out.values = v.valueRanges.map((r) => r.values || []);
  }
  return out;
}

// テンプレートを作る。中身（列名、入力例、入力規則）は画面側で組み立てる
function createFile(body, requests) {
  const f = Sheets.Spreadsheets.create(body);
  let warning = '';
  try {
    Sheets.Spreadsheets.batchUpdate({ requests }, f.spreadsheetId);
  } catch (e) {
    warning = e.message; // ファイルはできているので、書式の失敗では止めない
  }
  return { id: f.spreadsheetId, name: body.properties.title, warning };
}
