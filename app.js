{
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// 住所ファイルは2枚のシート。送り先の「差出人No」で、差出人の「No」を指す
const SHEETS = {
  '送り先': ['姓', '名', 'フリガナ', '敬称', '連名1', '連名2', '連名3', '連名4', '郵便番号', '住所1', '住所2', '会社名', '部署役職', '差出人No', '印刷', 'メモ'],
  '差出人': ['No', '姓', '名', 'フリガナ', '連名1', '連名2', '連名3', '連名4', '郵便番号', '住所1', '住所2', '会社名', '部署役職', 'メモ'],
};
const COLS = [...new Set(Object.values(SHEETS).flat())];

// 日本郵便の全国データ（zip.txt）。町域ごとに、郵便番号と住所の両方から引けるようにする
const Z = { by: new Map(), name: new Map(), list: [], ok: false };
// 表記の違いをそろえる（1文字ずつの置き換えなので、長さは変わらない）
const N = s => String(s).normalize('NFKC').replace(/[ヶケが]/g, 'ケ').replace(/[一二三四五六七八九]/g, c => '一二三四五六七八九'.indexOf(c) + 1);
const zipLoad = async () => {
  const res = await fetch(LIVE ? 'https://raw.githubusercontent.com/yuduy/hagaki-print/main/zip.txt' : 'zip.txt'); if (!res.ok) throw new Error();
  const add = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
  for (const l of (await res.text()).split('\n')) {
    const [pref, city, T] = l.split('\t');
    for (const n of [pref + city, city]) add(Z.name, N(n), { pref, city, town: '', area: true, full: pref + city, nf: N(pref + city) });
    for (const x of T.split(',')) {
      const d = { z: x.slice(0, 7), pref, city, town: x.slice(7) }; d.full = pref + city + d.town; d.nf = N(d.full);
      add(Z.by, d.z, d); Z.list.push(d);
      if (d.town) { add(Z.name, d.nf, d); add(Z.name, N(city + d.town), d); }
    }
  }
  Z.ok = true;
};

const table = o => Object.entries(o).flatMap(([s, L]) => L.map((l, i) => { const a = l.split(','), r = { _s: s, _n: i + 2, _k: s + (i + 2) }; for (const c of COLS) r[c] = a[SHEETS[s].indexOf(c)] ?? ''; return r; }));
const SAMPLE = {
  '送り先': [
    '山田,太郎,ヤマダ タロウ,様,花子,健,,,106-0032,東京都港区六本木1-1,サンプルマンション101,,,,○,大学の友人',
    '鈴木,健,スズキ ケン,様,,,,,,東京都港区赤坂1-1,,,,1,○,',
    '高橋,由美,タカハシ ユミ,様,,,,,150-0001,,,,,,○,住所を確認中',
    '田中,誠,タナカ マコト,様,恵子,,,,530-0001,大阪府大阪市北区梅田2-2,見本ハイツ203,,,1,○,いとこ',
    '伊藤,さくら,イトウ サクラ,先生,,,,,460-0008,愛知県名古屋市中区栄3-3,,,,,○,書道教室',
    '渡辺,大輔,ワタナベ ダイスケ,様,,,,,220-0012,神奈川県横浜市西区みなとみらい4-4,サンプルタワー1205号室,架空商事株式会社,営業部 部長,2,○,取引先',
    '中村,翔,ナカムラ ショウ,様,小林 葵,,,,810-0001,東京都新宿区新宿5-5,,,,,○,引っ越したかも',
    '小川,直樹,オガワ ナオキ,様,,,,,,東京都新宿区,,,,,○,番地が不明',
    '加藤,千尋,カトウ チヒロ,様,,,,,060-0001,北海道札幌市中央区北一条西6-6,,,,3,×,今年は出さない',
  ],
  '差出人': [
    '1,佐藤,一郎,サトウ イチロウ,美咲,陽菜・蓮・結衣,,,105-0011,東京都港区芝公園1-1,,,,家族',
    '2,佐藤,一郎,サトウ イチロウ,,,,,160-0023,東京都新宿区西新宿1-1,サンプルビル5階,見本デザイン株式会社,代表,仕事用',
  ],
};

let rows = [], fname = '', time = '', kind = '送り先', sort = '', cur = 0, dir = 'v', paper = 'normal', loads = 0, tt;
const MATES = COLS.filter(c => c.startsWith('連名'));
const away = new Set(); // 差出人のうち、今回は印刷しない人。シートには書かない
const picks = new Map(); // 画面で変えた「印刷する」の選択。シートには書かない

const dig = z => String(z ?? '').normalize('NFKC').replace(/\D/g, '');
const fmt = z => { const d = dig(z); return d.length === 7 ? d.slice(0, 3) + '-' + d.slice(3) : String(z ?? '').trim(); };
const toast = (s, stay) => { if (!s) return; $('toast').textContent = s; $('toast').hidden = false; clearTimeout(tt); if (!stay) tt = setTimeout(() => { $('toast').hidden = true; }, 3500); };
const name = r => `${r['姓']} ${r['名']}`.trim() || '（名前なし）';
const isSend = r => r._s === '差出人', on = r => !isSend(r) && r['印刷'] !== '×';
const key = r => [r._s, r['姓'], r['名'], r['フリガナ']].join('|');
const no = v => String(v ?? '').normalize('NFKC').trim();
const senders = () => rows.filter(isSend);
// 送り先が使う差出人。Noの指定がないか、合うNoがなければ最初の差出人
const from = r => { const n = no(r['差出人No']), S = senders(); return (n && S.find(s => no(s['No']) === n)) || S[0]; };
const noIssue = r => {
  const S = senders(), n = no(isSend(r) ? r['No'] : r['差出人No']);
  if (!isSend(r)) return n && !S.some(s => no(s['No']) === n) ? '差出人Noの誤り' : '';
  return S.length < 2 ? '' : !n ? 'Noなし' : S.filter(s => no(s['No']) === n).length > 1 ? 'Noの重複' : '';
};
const who = s => `${no(s['No']) ? `No.${no(s['No'])} ` : ''}${name(s)}${s['メモ'] ? `（${s['メモ']}）` : ''}`;
const pick = (r, v) => { r['印刷'] = v ? '○' : '×'; picks.set(key(r), r['印刷']); };

// 郵便番号と住所の照合
// 住所の先頭と最も長く一致する町域。町域がなければ市区町村（area）
const exact = a => { const n = N(a); for (let l = Math.min(n.length, 45); l > 1; l--) { const ds = Z.name.get(n.slice(0, l)); if (ds) return { ds, len: l, area: !!ds[0].area }; } return null; };
const byZip = z => Z.by.get(dig(z)) ?? [];
const guess = a => {
  const e = exact(a); if (e && !e.area) return e.ds;
  const n = N(a).trim(); return n.length < 3 ? [] : Z.list.filter(d => d.town && (d.nf.startsWith(n) || N(d.city + d.town).startsWith(n)));
};
const clash = (z, a) => {
  if (!Z.ok) return false;
  const e = exact(a), B = byZip(z);
  if (!B.length) return !!e && z[3] !== '8'; // 下4桁が8で始まる番号は、大口事業所の個別番号の可能性がある
  if (!e) return !B.some(b => N(a).includes(N(b.town || b.city)));
  return !e.ds.some(d => d.z === z || B.some(b => e.area ? b.pref === d.pref && b.city === d.city : b.nf.startsWith(d.nf)));
};
const addrIssue = r => {
  const z = dig(r['郵便番号']), a = r['住所1'];
  if (!r['姓'] && !r['会社名']) return '名前なし';
  if (!z) return a ? '郵便番号なし' : '住所なし';
  if (z.length !== 7) return '桁数の誤り';
  if (!a) return '住所なし';
  return clash(z, a) ? '食い違い' : '';
};

const issue = r => [addrIssue(r), noIssue(r)].filter(Boolean).join('・');

// 一覧（表示だけ）
const vis = () => {
  const q = $('q').value.normalize('NFKC').toLowerCase().trim(), p = $('pref').value, c = $('chk').value;
  const v = rows.filter(r => r._s === kind && (!p || r['住所1'].startsWith(p))
    && (!c || (c === 'bad' ? issue(r) : c === 'on' ? on(r) : !isSend(r) && !on(r)))
    && (!q || COLS.some(x => r[x].normalize('NFKC').toLowerCase().includes(q))));
  return sort ? [...v].sort((a, b) => a[sort].localeCompare(b[sort], 'ja')) : v;
};
const tr = r => {
  const j = MATES.map(c => r[c].trim()).filter(Boolean).join('・'), s = issue(r), co = [r['会社名'], r['部署役職']].filter(Boolean).join(' ');
  const f = isSend(r) ? null : from(r);
  return `<tr data-r="${r._k}"><td class="pr">${isSend(r) ? esc(r['No']) : `<input type="checkbox" data-pr aria-label="${esc(name(r))}を印刷する" ${on(r) ? 'checked' : ''}>`}</td>
<td><b>${esc(name(r))}</b>${isSend(r) ? '' : ' ' + esc(r['敬称'] || '様')}${j ? `<br><small>連名：${esc(j)}</small>` : ''}</td>
<td class="z">${esc(r['郵便番号']) || '<span class="bad">空欄</span>'}</td><td>${esc(r['住所1']) || '<span class="bad">空欄</span>'}${r['住所2'] ? '<br>' + esc(r['住所2']) : ''}${co ? `<br><small>${esc(co)}</small>` : ''}</td>
${isSend(r) ? '' : `<td>${f ? esc(who(f)) : ''}${f && !no(r['差出人No']) ? '<br><small>指定なし</small>' : ''}</td>`}<td><small>${esc(r['メモ'])}</small></td><td class="stt">${s ? `<button class="bad" data-fix>${s}</button>` : '<span class="ok">OK</span>'}</td><td class="goto"><button data-go aria-label="${esc(name(r))}の行をスプレッドシートで開く">${r._n}行目 ↗</button></td></tr>`;
};
const draw = () => {
  const P = [...new Set(rows.map(r => r['住所1'].match(/^(東京都|北海道|(?:京都|大阪)府|.{2,3}県)/)?.[0]).filter(Boolean))], pv = $('pref').value;
  $('pref').innerHTML = '<option value="">都道府県：すべて</option>' + P.map(p => `<option>${esc(p)}</option>`).join('');
  $('pref').value = P.includes(pv) ? pv : '';
  const send = kind === '差出人', all = rows.filter(r => r._s === kind);
  if (send && ['on', 'off'].includes($('chk').value)) $('chk').value = '';
  for (const o of $('chk').options) if (['on', 'off'].includes(o.value)) o.hidden = o.disabled = send;
  $('hp').hidden = $('hf').hidden = send; $('hn').hidden = !send;
  const v = vis(), n = all.filter(r => issue(r)).length;
  $('body').innerHTML = v.map(tr).join('') || `<tr><td colspan="8" class="none">${rows.length ? '条件に合う行がありません。' : 'まだ住所がありません。スプレッドシートに書いてから再読み込みしてください。'}</td></tr>`;
  $('kind').innerHTML = Object.keys(SHEETS).map(x => `<button data-k="${x}" aria-pressed="${x === kind}">${x}<small>(${rows.filter(r => r._s === x).length})</small></button>`).join('');
  const w = v.filter(r => !isSend(r)), c = w.filter(on).length;
  $('all').checked = w.length > 0 && c === w.length; $('all').indeterminate = c > 0 && c < w.length;
  $('count').textContent = `全体: ${all.length}件　${v.length < all.length ? `表示中: ${v.length}件　` : ''}${send ? '' : `印刷対象: ${rows.filter(on).length}件　`}要確認: ${n}件`;
  pdraw();
};
const row = e => rows.find(r => r._k === e.target.closest('[data-r]')?.dataset.r);

// 宛名の組版。1cqw = はがき上の1mm
// 縦書きの住所：数字は漢数字に、1文字だけの英字は全角にして縦に立てる
const KAN = s => s.normalize('NFKC').replace(/[A-Za-z]+/g, m => m.length > 1 ? m : String.fromCharCode(m.charCodeAt(0) + 0xFEE0)).replace(/(\d)[ー—―─](?=\d)/g, '$1−').replace(/\d/g, d => '〇一二三四五六七八九'.charAt(+d)).replace(/[-‐−–]/g, '−');
// 縦書きのハイフンは、フォントによって短く詰まるので、1文字分の幅に線を引いて描く
const escA = (v, s) => v ? esc(s).replace(/−/g, '<i class="hy">　</i>') : esc(s);
const at = (v, css, size, text) => `<div class="${v ? 'v' : ''}" style="${css};font-size:${size}">${text}</div>`;
// 氏名を設定に残さないため、設定では家族を照合用の符号で覚える
const code = s => { let a = 5381, b = 52711; for (const c of s) { const n = c.codePointAt(0); a = Math.imul(a, 33) ^ n; b = Math.imul(b, 31) + n; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
// 差出人の名前。1つのセルが宛名の1行になり、「・」でつないだ人は同じ行に並ぶ
const family = s => ['名', ...MATES].flatMap(c => s[c].split(/[・･]/).map(n => n.trim()).filter(Boolean).map((n, i) => ({ n, c, id: code(`${no(s['No'])}|${key(s)}|${c}${i ? '|' + i : ''}`) })));
// 宛名に印刷する行。セルの先頭の空白は字下げで、上の行の名前の頭に近ければそこにそろえる（at は文字数）
const lines = s => {
  const out = [], F = family(s); let up = null;
  for (const c of ['名', ...MATES]) {
    const M = F.filter(m => m.c === c); if (!M.length) continue;
    // 半角の空白は、スプレッドシートでの見た目に合わせて約0.28文字分とみなす
    const w = [...s[c].match(/^\s*/)[0]].reduce((t, x) => t + (x === '　' ? 1 : .28), 0);
    let k = -1; if (w && up) up.full.forEach((p, n) => { if (p && Math.abs(p - w) <= .75 && (k < 0 || Math.abs(p - w) < Math.abs(up.full[k] - w))) k = n; });
    // full は全員を印刷したときの位置、now は外した人を除いた位置
    let f = k < 0 ? w : up.full[k], n = k < 0 ? w : up.now[k];
    const at = n, full = [], now = [], names = []; let last = n;
    for (const m of M) { const l = [...m.n].length + 1; full.push(f); f += l; now.push(n); if (!away.has(m.id)) { last = n; names.push(m.n); n += l; } }
    up = { full, now: now.map(p => Math.min(p, last)) };
    if (names.length) out.push({ at, t: names.join('・') });
  }
  return out;
};
const sz = (m, l, x) => Math.min(m, x / Math.max(1, [...l].length)).toFixed(2) + 'cqw';
// 住所1と住所2は同じ大きさにする。長い方が収まる大きさにそろえる
const same = (...z) => Math.min(...z.map(parseFloat)) + 'cqw';
const names = r => [[r['姓'], r['名']], ...MATES.map(c => r[c].trim()).filter(Boolean).map(n => { const a = n.split(/[ 　]+/); return a.length > 1 ? [a[0], a.slice(1).join('')] : ['', n]; })];
// はがきに最初から印刷されているもの（mm）。日本郵便の公式画像を実測した値
// 差出人の郵便番号枠は、横の位置は共通で、縦の位置が年賀はがきと通常はがきで違う
// TZ は宛先の郵便番号枠の左端。3桁目と4桁目の間だけ広い
const TZ = [44.4, 51.5, 58.6, 66, 72.8, 79.6, 86.4];
const FZ = [5.8, 9.8, 13.8, 18.8, 22.8, 26.8, 30.8], FZY = { normal: 137.3, nenga: 122.5 };
const box = (c, x, y, w, h, t = '') => `<div class="${c}" style="left:${x}cqw;top:${y}cqw;width:${w}cqw;height:${h}cqw">${t}</div>`;
const marks = ny => (ny ? box('st', 7.3, 7.8, 22.7, 25.2, '切手') + box('st', 11.5, 34, 14.5, 22.5, '消印') + box('st', 35.8, 122.5, 58.7, 7, '案内文') + box('st', 5.5, 130, 89, 13, '抽選番号') : box('st', 7, 7, 18, 22, '切手'))
  + FZ.map(x => box('st', x, FZY[paper], 4, 7)).join('');
const card = (r, s, g) => {
  // 年賀はがきは、下の抽選番号の欄（上から122mm以降）と左上の切手・消印（左から30mmまで）を避ける。end は文字の下端
  const ny = paper === 'nenga', v = dir === 'v', end = ny ? 121 : v ? 135 : 134;
  const t = x => v ? KAN(x) : x, kei = r['敬称'] || '様', ns = names(r);
  const ms = Math.max(...ns.map(n => [...n[0]].length)), mg = Math.max(...ns.map(n => [...n[1]].length)), pad = (x, n) => x + '　'.repeat(n - [...x].length);
  // 宛名は全部の文字を同じ間隔で並べる。字数が少なければ gap の上限まで広げ、縦書きでは上下の中央（75mm）に置く
  const nc = ms + mg + [...kei].length, len = v ? 78 : 64, fz = Math.min(v ? 8.5 : 7, len / (nc + .12 * (nc - 1)), (v ? 28 : 32) / ns.length / 1.3), hh = ns.length * fz * 1.3;
  const gap = nc > 1 ? Math.min(fz * (v ? .9 : .4), (len - fz * nc) / (nc - 1)) : 0, fs = fz.toFixed(2) + 'cqw', ls = gap.toFixed(2) + 'cqw', nt = (75 - (fz * nc + gap * (nc - 1)) / 2).toFixed(2);
  const co = [r['会社名'], r['部署役職']].filter(Boolean).join('　'), a1 = t(r['住所1']), a2 = t(r['住所2']);
  // 縦書きの宛名の中心。住所が1列なら右寄り、増えるほど左へ。差出人とも住所とも重ならない範囲に収める
  const ac = 1 + !!a2 + !!co, half = ns.length * fz * 1.3 / 2, sw = s ? 8.8 + Math.min(6.5 * lines(s).length, 24) + 4.9 * [s['住所1'], s['住所2'], s['会社名']].filter(Boolean).length : 0;
  const cx = Math.min(Math.max([54, 50, 46][ac - 1], sw + 1.5 + half), [84, 77, 68][ac - 1] - 1.5 - half).toFixed(2);
  let o = `<div class="zip">${[...dig(r['郵便番号']).padEnd(7, ' ').slice(0, 7)].map((d, i) => `<i style="left:${TZ[i]}cqw">${d}</i>`).join('')}</div>${g ? marks(ny) : ''}`;
  // 横書きの住所の左端、幅、上端。年賀はがきでは切手の右下から書き、宛名は消印と会社名の下に置く
  const hx = ny ? 32 : 10, hw = ny ? 61 : 80, hy = ny ? 36 : 40, ht = ny ? Math.max(co ? 63 : 58, 74 - hh / 2) : 70;
  const az = v ? same(sz(5.2, a1, end - 31), sz(5.2, a2, end - 42)) : same(sz(5.2, a1, hw), sz(5.2, a2, hw));
  o += v ? at(v, 'right:8cqw;top:31cqw', az, escA(v, a1)) + at(v, 'right:16cqw;top:42cqw', az, escA(v, a2)) + at(v, `right:${a2 ? 24 : 16}cqw;top:38cqw`, sz(4.6, co, end - 38), esc(co))
    : at(v, `left:${hx}cqw;top:${hy}cqw`, az, esc(a1)) + at(v, `left:${hx}cqw;top:${hy + 8}cqw`, az, esc(a2)) + at(v, `left:${hx}cqw;top:${hy + 17}cqw`, sz(4.6, co, hw), esc(co));
  o += at(v, (v ? `left:${cx}cqw;top:${nt}cqw;transform:translateX(-50%)` : `left:${ls};right:0;top:${ht.toFixed(2)}cqw;display:grid;justify-content:center`) + `;letter-spacing:${ls};font-weight:500`, fs,
    ns.map(n => `<div style="line-height:1.3">${esc(pad(n[0], ms) + pad(n[1], mg) + kei)}</div>`).join(''));
  if (s) {
    const sn = lines(s), sl = [s['住所1'], s['住所2'], s['会社名']].filter(Boolean).length;
    // 差出人の名前に使える高さ。横書きは宛名の下に置くので、宛名と重ならない分までにする
    const nh = !v ? Math.min(24, end - ht - hh - 4 - 4.9 * Math.max(1, sl)) : 24;
    const fz = Math.min(v ? 5 : 4.3, nh / Math.max(1, sn.length) / 1.3, 56 / ([...s['姓']].length + .3 + Math.max(0, ...sn.map(n => n.at + [...n.t].length)))).toFixed(2);
    // 住所と名前の間は、縦書きも横書きも1.8mmあける
    const nm = `<div style="margin-block-start:1.8cqw;font-size:${fz}cqw;line-height:1.3;display:flex;gap:.3em"><span>${esc(s['姓'])}</span><span>${sn.map(n => `<div${n.at ? ` style="padding-inline-start:${n.at.toFixed(2)}em"` : ''}>${esc(n.t)}</div>`).join('')}</span></div>`, L = [t(s['住所1']), t(s['住所2']), s['会社名']].filter(Boolean), lz = same(...[...L, ''].map(x => sz(3.6, x, 56)));
    o += v ? at(v, `left:7cqw;bottom:${ny ? 27 : 17}cqw`, '3.6cqw', L.map(x => `<div style="font-size:${lz};line-height:1.25">${escA(v, x)}</div>`).join('') + nm) + [...dig(s['郵便番号']).slice(0, 7)].map((d, i) => box('fz', FZ[i], FZY[paper], 4, 7, d)).join('')
      // 横書きは、郵便番号と住所を同じ行に置き、郵便番号と名字の頭をそろえる
      : at(v, `right:8cqw;bottom:${148 - end}cqw`, '3.6cqw', `<div style="display:flex;gap:2cqw;align-items:first baseline"><div>${esc(s['郵便番号'])}</div><div>${L.map(x => `<div style="font-size:${lz}">${esc(x)}</div>`).join('')}</div></div>${nm}`);
  }
  const lim = i => Math.max(-10, Math.min(10, +$(i).value || 0));
  return `<div class="card ${g ? 'guide' : ''}"><div class="mv" style="transform:translate(${lim('ox')}cqw,${lim('oy')}cqw)">${o}</div></div>`;
};
const pdraw = () => {
  const S = senders(), T = rows.filter(r => !isSend(r)), A = T.filter(on), g = $('guide').checked, by = r => $('from').checked ? from(r) : undefined;
  // 家族の選択は差出人ごと。めくっても並びが変わらないよう、いつも全員分を出す
  const G = S.map(s => [s, family(s)]).filter(([, F]) => F.length > 1);
  for (const s of S) { const F = family(s); if (F.every(m => away.has(m.id))) for (const m of F) away.delete(m.id); } // 全員が外れたままにならないようにする
  $('mem').hidden = !G.length; $('mem').classList.toggle('off', !$('from').checked);
  $('memc').innerHTML = G.map(([s, F]) => { const left = F.filter(m => !away.has(m.id)).length; return `<small>${esc(who(s))}</small>` + F.map(m => { const x = !away.has(m.id); return `<label class="ck"><input type="checkbox" id="f-${esc(m.id)}" data-f="${esc(m.id)}" ${x ? 'checked' : ''} ${!$('from').checked || (x && left === 1) ? 'disabled' : ''}>${esc(m.n)}</label>`; }).join(''); }).join('');
  cur = Math.max(0, Math.min(cur, A.length - 1));
  const c = A.at(cur), w = c ? issue(c) : '', f = c && by(c);
  $('snd').textContent = $('snd').title = f ? 'この宛名：' + who(f) : c && !S.length ? '差出人シートが空です' : '\u00a0';
  $('prev').innerHTML = c ? card(c, by(c), g) : '<p class="none">印刷対象が選ばれていません。</p>';
  $('warn').className = w ? 'bad' : ''; $('warn').textContent = c ? `この宛名（${name(c)}）：${w || '問題なし'}` : '';
  const bad = A.filter(issue), mt = $('msgs').scrollTop; $('msgn').textContent = `${bad.length}件`;
  $('msgs').innerHTML = bad.map(r => `<div data-r="${r._k}" class="${r === c ? 'cur' : ''}"><button data-see title="この宛名を表示">${esc(name(r))}<small class="bad">${esc(issue(r))}</small></button><button data-fix>確認する</button><button data-go>${r._n}行目 ↗</button></div>`).join('') || '<p class="ok">印刷対象に、確認が必要な宛名はありません。</p>';
  $('msgs').scrollTop = mt; $('pos').textContent = c ? `${cur + 1} / ${A.length}` : '';
  $('pb').disabled = cur < 1; $('pn').disabled = cur >= A.length - 1;
  const top0 = $('people').scrollTop;
  $('people').innerHTML = T.map(r => `<div data-r="${r._k}" class="${r === c ? 'cur' : ''}"><input type="checkbox" data-pr aria-label="印刷する" ${on(r) ? 'checked' : ''}><button>${esc(name(r))}${issue(r) ? ' <span class="bad">要確認</span>' : ''}</button></div>`).join('');
  $('people').scrollTop = top0;
  $('whon').textContent = `${A.length} / ${T.length}件`; $('allp').checked = A.length > 0 && A.length === T.length; $('allp').indeterminate = A.length > 0 && A.length < T.length;
  for (const b of $('dir').children) b.setAttribute('aria-pressed', b.dataset.d === dir);
  for (const b of $('paper').children) b.setAttribute('aria-pressed', b.dataset.p === paper);
  $('doprint').textContent = A.length + '枚を印刷'; $('doprint').disabled = !A.length;
  $('sheets').innerHTML = A.map(r => card(r, by(r), g)).join('');
  ready();
};

// ダイアログ
const ask = (t, h, ok, lab) => {
  $('dt').textContent = t;
  $('db').innerHTML = h + `<div class="row end"><button id="no">${ok ? 'やめる' : '閉じる'}</button>${ok ? `<button class="go" id="ok">${lab}</button>` : ''}</div>`;
  $('no').onclick = () => $('dlg').close();
  if (ok) $('ok').onclick = () => { $('dlg').close(); ok(); };
  if (!$('dlg').open) $('dlg').showModal();
};
const jump = r => {
  if (LIVE) { window.open(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(file.id)}/edit#gid=${gid[r ? r._s : '送り先']}${r ? `&range=A${r._n}` : ''}`, '_blank', 'noopener'); return; }
  ask('スプレッドシートを開く（模擬）', `<p>本番では「${esc(fname)}」を新しいタブで開き、${r ? `「${r._s}」シートの${r._n}行目（${esc(name(r))}）を選んだ状態` : '「送り先」シート'}を表示します。</p><p>直したあとは、このページの再読み込みボタン（丸い矢印）を押します。</p>`);
};
const fix = r => {
  const s = issue(r), ad = addrIssue(r), nn = noIssue(r), S = senders(), e = exact(r['住所1']), B = byZip(r['郵便番号']), o = [], seenZ = new Set();
  let G = guess(r['住所1']).filter(d => d.z !== dig(r['郵便番号']) && !seenZ.has(d.z) && seenZ.add(d.z)), many = '';
  if (G.length > 10) { many = `候補が${G.length}件あります。住所を町名まで入れると絞り込めます。`; G = []; }
  for (const d of G) o.push(['郵便番号', fmt(d.z), d.full]);
  if (!r['住所1'] || (e && !e.area)) for (const b of B.slice(0, 5)) o.push(['住所1', b.full + (e ? r['住所1'].normalize('NFKC').slice(e.len) : ''), e ? '番地はそのまま' : '番地は書き足してください']);
  ask(`${s}：${name(r)}`, `<p>いまの内容：${esc(r['郵便番号'] || '郵便番号なし')}　${esc(r['住所1'] || '住所なし')}</p>
${nn ? `<p>${isSend(r) ? `「No」は、差出人ごとに違う番号にします。いまの番号：${esc(no(r['No']) || 'なし')}` : `差出人No「${esc(no(r['差出人No']))}」は「差出人」シートにありません。直すまでは最初の差出人（${S[0] ? esc(who(S[0])) : 'なし'}）で印刷します。<br>使える差出人：${S.map(x => esc(who(x))).join('、') || 'なし'}`}</p>` : ''}
${!ad ? '' : o.length ? `<h3>${o.length > 1 ? '候補' : '推定した内容'}</h3><div class="pv">${o.map(([c, v, n]) => `<div class="cand"><span>${c}：<b>${esc(v)}</b><br><small>${esc(n)}</small></span><button data-v="${esc(v)}">コピー</button></div>`).join('')}</div>` : `<p>${Z.ok ? many || '候補が見つかりませんでした。' : '郵便番号データを読み込めていません。ページを開き直してください。'}</p>`}`, () => jump(r), `${r._n}行目を開く ↗`);
  $('db').onclick = async ev => { const v = ev.target.dataset.v; if (!v) return; try { await navigator.clipboard.writeText(v); toast(`「${v}」をコピーしました。シートに貼り付けてください`); } catch { toast('コピーできませんでした。手で入力してください'); } };
};

// 住所ファイル。Apps Scriptの中では実際のスプレッドシートを使い、それ以外では見本データで動く（模擬）
const LIVE = !!window.google?.script?.run, MK = LIVE ? '' : '（模擬）';
const call = (fn, ...a) => new Promise((ok, ng) => google.script.run.withSuccessHandler(ok).withFailureHandler(ng)[fn](...a));
// 覚えるのは、ファイルのIDと名前、印刷の設定だけ。Apps Scriptでは利用者ごとの保存場所、模擬ではブラウザに置く
const STORE = 'atena-state';
let state = {}, stt;
try { state = JSON.parse((LIVE ? window.ATENA_BOOT?.state : localStorage.getItem(STORE)) || '{}') || {}; } catch { }
const store = (k, v) => {
  if (v) state[k] = v; else delete state[k];
  if (!LIVE) { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { } return; }
  clearTimeout(stt); stt = setTimeout(() => call('saveState', JSON.stringify(state)).catch(() => toast('設定を保存できませんでした')), 600);
};
let file = state.file ?? null, gid = {}, found = null, note = '', noteBad = false, resetting = false;
const keep = f => { file = f && { id: f.id, name: f.name }; store('file', file); };

const TABS = { list: 'tList', print: 'tPrint', set: 'tSet' };
const why = () => fname ? '' : file ? '住所ファイルを読み込むと使えます' : '住所ファイルを連携すると使えます';
const tab = t => {
  if (t !== 'set' && !fname) return toast(why());
  for (const k in TABS) { $(k).hidden = k !== t; $(TABS[k]).setAttribute('aria-selected', k === t); }
  $('relay').hidden = t !== 'print';
  if (t === 'set') sdraw(); else draw();
};
const say = (m, bad = false) => { note = m; noteBad = bad; tab('set'); };

const start = r => {
  rows = r;
  for (const x of rows) if (picks.has(key(x))) x['印刷'] = picks.get(key(x));
  const d = new Date(), p = n => String(n).padStart(2, '0');
  time = `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  $('reload').dataset.tip = `スプレッドシートの最新の内容を読み込みます\n最終連携: ${time}`;
  draw(); sdraw();
};
const enter = (f, r) => {
  keep(f); fname = f.name; found = null; note = '';
  picks.clear(); loads = 0; kind = '送り先'; sort = ''; cur = 0; $('q').value = ''; $('chk').value = '';
  start(r); tab('list');
};
const leave = m => {
  keep(null); fname = time = ''; rows = []; found = null; resetting = false; gid = {}; picks.clear(); $('sheets').innerHTML = '';
  say(m);
};

// 見本データ
const FILES = ['年賀状 住所録', '年賀状 住所録（控え）'];
const mock = (n, again) => {
  const r = table(FILES.includes(n) ? SAMPLE : TEMPLATE);
  if (again && FILES.includes(n)) r.find(x => x['姓'] === '鈴木')['郵便番号'] = '107-0052';
  return r;
};
// テンプレートの入力例。印刷列を「×」にして、消し忘れても印刷されないようにする
const TEMPLATE = {
  '送り先': ['見本,太郎,ミホン タロウ,様,,,,,530-0001,大阪府大阪市北区梅田1-1,見本ハイツ101,,,1,×,入力例。書き換えるか行を消す'],
  '差出人': ['1,見本,一郎,ミホン イチロウ,花子,,,,100-0001,東京都千代田区千代田1-1,,,,入力例。自分の住所に書き換える。連名は「陽菜・蓮」のように書くと同じ行に並ぶ'],
};

// シートの値を住所の行に直す
const parse = (s, v = []) => {
  const H = (v[0] ?? []).map(h => no(h).toLowerCase()), at = c => H.indexOf(c.toLowerCase());
  const miss = [...(s === '差出人' ? ['No'] : []), '姓', '郵便番号', '住所1'].filter(c => at(c) < 0);
  if (miss.length) throw new Error(`「${s}」シートの1行目に、次の列名がありません：${miss.join('、')}`);
  return v.slice(1).map((a, i) => {
    const r = { _s: s, _n: i + 2, _k: s + (i + 2) };
    for (const c of COLS) r[c] = SHEETS[s].includes(c) && at(c) >= 0 ? String(a[at(c)] ?? '')[MATES.includes(c) ? 'trimEnd' : 'trim']() : ''; // 連名の先頭の空白は字下げに使う
    if (/^\d{5,6}$/.test(r['郵便番号'])) r['郵便番号'] = r['郵便番号'].padStart(7, '0'); // 数値扱いで消えた先頭の0を補う
    r['印刷'] = /^[×xX✕✖☓]$/.test(r['印刷'].normalize('NFKC')) ? '×' : r['印刷'];
    return r;
  }).filter(r => ['姓', '名', '会社名', '郵便番号', '住所1', '住所2'].some(c => r[c]));
};
const load = async id => {
  const S = Object.keys(SHEETS), m = await call('loadFile', id, S);
  if (m.error) throw new Error('ファイルが見つからないか、このツールでは開けません。ごみ箱に入れていないか確認するか、別のファイルを選んでください。');
  if (!m.values) throw new Error(`「${m.name}」に${S.filter(s => !m.tabs.some(t => t.title === s)).map(s => `「${s}」`).join('と')}シートがありません（いまあるシート：${m.tabs.map(t => t.title).join('、')}）。シートの名前を直してください。`);
  const r = S.flatMap((s, i) => parse(s, m.values[i]));
  gid = Object.fromEntries(m.tabs.map(t => [t.title, t.id]));
  return { f: { id, name: m.name }, r };
};
// 処理中は二重に押せないようにし、失敗は「設定」に表示する
const run = async (m, fn) => {
  toast(m, true); document.body.inert = true;
  let e; try { await fn(); } catch (x) { e = x; }
  document.body.inert = false; if ($('toast').textContent === m) $('toast').hidden = true;
  if (e) say(/authoriz|permission|承認|権限/i.test(e.message) ? 'Googleのアクセス許可が必要です。ページを開き直して許可してください。' : String(e.message || e).replace(/^(\w*Error|Exception): /, ''), true);
};
const openFile = id => run('読み込んでいます…', async () => { const { f, r } = await load(id); enter(f, r); });
const create = title => run('作成しています…', async () => {
  const ids = { '送り先': 1, '差出人': 2 }, T = table(TEMPLATE), cell = (s, bold) => ({ userEnteredValue: { stringValue: s }, userEnteredFormat: { numberFormat: { type: 'TEXT' }, textFormat: { bold } } });
  const rng = (s, c) => { const i = SHEETS[s].indexOf(c); return { sheetId: ids[s], startRowIndex: 1, startColumnIndex: i, endColumnIndex: i + 1 }; };
  const list = (c, type, V) => ({ setDataValidation: { range: rng('送り先', c), rule: { condition: { type, values: V.map(userEnteredValue => ({ userEnteredValue })) }, showCustomUi: true, strict: false } } });
  const f = await call('createFile', {
    properties: { title, locale: 'ja_JP', timeZone: 'Asia/Tokyo' },
    sheets: Object.entries(SHEETS).map(([s, C]) => ({ properties: { sheetId: ids[s], title: s, gridProperties: { frozenRowCount: 1, rowCount: 500, columnCount: C.length } },
      data: [{ rowData: [{ values: C.map(c => cell(c, true)) }, ...T.filter(r => r._s === s).map(r => ({ values: C.map(c => cell(r[c], false)) }))] }] })),
  }, [
    ...Object.keys(SHEETS).map(s => ({ repeatCell: { range: { sheetId: ids[s], startRowIndex: 1 }, cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } }, fields: 'userEnteredFormat.numberFormat' } })),
    list('印刷', 'ONE_OF_LIST', ['○', '×']), list('差出人No', 'ONE_OF_RANGE', ["='差出人'!$A$2:$A$500"]),
  ]);
  keep(f); // ここから先で失敗しても、作ったファイルを見失わない
  const { f: g, r } = await load(f.id); enter(g, r);
  toast(f.warning ? 'テンプレートを作成しました（選択式などの書式は付けられませんでした）' : 'テンプレートを作成しました。「設定」からスプレッドシートを開いて住所を書き込みます');
});

// 設定タブ
const sdraw = () => {
  for (const i of ['tList', 'tPrint']) { const w = why(); $(i).setAttribute('aria-disabled', !!w); w ? ($(i).dataset.why = w, $(i).setAttribute('aria-description', w)) : (delete $(i).dataset.why, $(i).removeAttribute('aria-description')); }
  $('reload').hidden = !fname;
  const b = (a, t, go) => `<button data-a="${a}" ${go ? 'class="go"' : ''}>${t}</button>`;
  let h = note ? `<p class="note ${noteBad ? 'bad' : ''}">${esc(note)}</p>` : '';
  if (found) {
    h += `<h3>このツールで作ったファイル</h3>${found.map((f, i) => `<label class="ck"><input type="radio" name="df" value="${i}" ${(file && found.some(x => x.id === file.id) ? f.id === file.id : !i) ? 'checked' : ''}><span>${esc(f.name)}${f.modifiedTime ? ` <small>${new Date(f.modifiedTime).toLocaleDateString('ja-JP')} 更新</small>` : ''}</span></label>`).join('') || '<p>まだありません。テンプレートから作成してください。</p>'}<div class="row">${found.length ? b('use', 'このファイルを連携', 1) : ''}${b('cancel', 'やめる')}</div>`;
  } else if (file) {
    h += `<div class="now"><span><b>${esc(file.name)}</b><br><small>${fname ? '最終連携: ' + time : '連携中のファイル（まだ読み込めていません）'}</small></span></div>
<div class="row">${fname ? '' : b('retry', '読み込む', 1)}${b('open', 'スプレッドシートを開く ↗')}${b('change', '別のファイルを選ぶ')}${b('unlink', '連携を解除')}</div>
<p><small>連携を解除すると、覚えたファイルを忘れます。スプレッドシートは消えません。Googleのアクセス許可は、<a href="https://myaccount.google.com/connections" target="_blank" rel="noopener">Googleアカウントの設定</a>から取り消せます。</small></p>`;
  } else {
    h += `<p>列名と入力例が入ったスプレッドシートを、自分のGoogle Driveに作って連携します。すでに住所録がある場合は、作ったシートに中身を貼り付けてください。</p>
<label for="tn">ファイル名</label><div class="row"><input id="tn" value="住所宛名一覧" maxlength="80">${b('make', `テンプレートを作成${MK}`, 1)}</div>
<details><summary>テンプレートに入るもの</summary><div class="pv">${Object.entries(SHEETS).map(([s, c]) => `<div>「${s}」シート：${c.join('、')}</div>`).join('')}<div>入力例：各シートに1件ずつ</div><div>入力の補助：「差出人No」と「印刷」は選択式、郵便番号は先頭の0が消えない書式</div></div></details>
<div class="sub"><h3>前に作ったファイルがある場合</h3><p>このツールが読めるのは、このツールで作ったファイルだけです。</p><div class="row">${b('change', `作成済みのファイルから選ぶ${MK}`)}</div></div>`;
  }
  $('sbody').innerHTML = h;
  $('rbody').innerHTML = resetting ? `<p><b>連携と印刷の設定をすべて消しますか？</b></p><div class="row">${b('reset2', 'リセットする', 1)}${b('reset0', 'やめる')}</div>` : `<div class="row">${b('reset1', '設定をすべてリセット')}</div>`;
};
const ACT = {
  retry: () => LIVE ? openFile(file.id) : enter(file, mock(file.name)),
  change: () => { note = ''; if (LIVE) return run('ファイルを探しています…', async () => { found = await call('listFiles'); sdraw(); }); found = FILES.map(n => ({ id: n, name: n })); sdraw(); },
  use: () => { const f = found[+$('sbody').querySelector('[name=df]:checked').value]; LIVE ? openFile(f.id) : enter(f, mock(f.name)); },
  cancel: () => { found = null; sdraw(); },
  unlink: () => leave('連携を解除しました。'),
  open: () => jump(),
  make: () => {
    const n = $('tn').value.trim() || '住所宛名一覧';
    if (LIVE) return create(n);
    const m = FILES.includes(n) ? n + '（新規）' : n; enter({ id: m, name: m }, mock(m)); toast('テンプレートを作成しました（模擬）');
  },
  reset1: () => { resetting = true; sdraw(); $('rbody').querySelector('[data-a=reset0]').focus(); },
  reset0: () => { resetting = false; sdraw(); },
  reset2: () => { store('print', null); st = { ...DEF }; apply(); leave('設定をすべてリセットしました。'); },
};
$('set').onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) ACT[a](); };
$('reload').onclick = () => {
  if (LIVE) return run('読み込んでいます…', async () => { const { f, r } = await load(file.id); keep(f); fname = f.name; note = ''; start(r); toast('再読み込みしました'); });
  const f = !loads++ && FILES.includes(fname); start(mock(fname, true)); toast(f ? '再読み込みしました（見本では、鈴木さんの郵便番号がシートで直された想定です）' : '再読み込みしました（模擬）');
};

// 印刷の設定。変えるたびに保存する（印刷する人の選択は含まない）
const MIN = '"Shippori Mincho","Hiragino Mincho ProN","Yu Mincho",serif';
const FONTS = [['mincho', '明朝', '"Shippori Mincho"'], ['brush', '毛筆', '"Yuji Syuku"'], ['pen', '硬筆', '"Klee One"'], ['gothic', 'ゴシック', '"Zen Kaku Gothic New"'], ['maru', '丸ゴシック', '"Zen Maru Gothic"'], ['own', 'パソコンのフォント名を入力', '']];
const DEF = { paper: 'normal', dir: 'v', font: 'mincho', fontn: '', from: true, away: [], ox: '0', oy: '0', guide: true, lay: null };
let st = { ...DEF };
const save = () => { Object.assign(st, { paper, dir, away: [...away], font: $('font').value, fontn: $('fontn').value, ox: $('ox').value, oy: $('oy').value, guide: $('guide').checked, from: $('from').checked }); store('print', st); };
const own = () => $('fontn').value.replace(/["\\]/g, '').trim();
const face = () => $('font').value === 'own' ? (own() ? `"${own()}"` : '"Shippori Mincho"') : FONTS.find(f => f[0] === $('font').value)[2];
// 代わりの書体と文字幅が変わらなければ、そのフォントは入っていないとみなす
const has = f => { const c = document.createElement('canvas').getContext('2d'), w = x => { c.font = '40px ' + x; return c.measureText('Wil10mあ、永').width; }; return ['serif', 'monospace'].some(g => w(`"${f}",${g}`) !== w(g)); };
const setFace = () => {
  document.documentElement.style.setProperty('--face', `${face()},${MIN}`);
  const mine = $('font').value === 'own', bad = mine && own() && !has(own()); $('fontn').hidden = !mine; $('fontw').className = bad ? 'bad' : '';
  $('fontw').textContent = !mine ? '' : !own() ? '入力するまでは明朝で表示します。' : bad ? '見つかりません。明朝で表示します。' : 'このフォントを使います。';
};
// 隠れている宛名の文字も、印刷する前にフォントを読み込んでおく
const ready = () => Promise.all([400, 500].map(w => document.fonts.load(`${w} 16px ${face()}`, [...new Set($('sheets').textContent)].join('') || '永'))).catch(() => { });
// パネルの大きさ。l: プレビューの幅、r: 印刷対象の幅、t: 設定の高さ（px）。ないものは自動
const lay = () => { const L = st.lay ?? {}, s = $('print').style; for (const k of ['l', 'r', 't']) L[k] > 0 ? s.setProperty('--' + k, L[k] + 'px') : s.removeProperty('--' + k); L.t > 0 ? s.setProperty('--m', '90px') : s.removeProperty('--m'); };
const layNow = k => ({ l: $('view').offsetWidth, r: $('who').offsetWidth, t: document.querySelector('.ctl').offsetHeight })[k];
const laySet = (k, v) => {
  const w = $('print').clientWidth, h = $('mid').clientHeight, other = k === 'l' ? layNow('r') : layNow('l');
  const [lo, hi] = k === 't' ? [80, h - 91] : k === 'l' ? [200, Math.min(w * .55, w - other - 242)] : [150, Math.min(w * .35, w - other - 242)];
  st.lay = { ...st.lay, [k]: Math.round(Math.max(lo, Math.min(hi, v))) }; lay();
};
const apply = () => {
  paper = st.paper === 'nenga' ? 'nenga' : 'normal'; dir = st.dir === 'h' ? 'h' : 'v'; away.clear(); for (const i of Array.isArray(st.away) ? st.away : []) away.add(i);
  $('font').value = FONTS.some(f => f[0] === st.font) ? st.font : DEF.font;
  for (const i of ['fontn', 'ox', 'oy']) $(i).value = st[i]; $('guide').checked = st.guide !== false; $('from').checked = st.from !== false; setFace(); lay();
};
$('font').innerHTML = FONTS.map(f => `<option value="${f[0]}">${f[1]}</option>`).join('');
for (const k in DEF) if (k in (state.print ?? {})) st[k] = state.print[k];
apply();
// ページの更新日。Apps Scriptではビルドした日時、それ以外ではファイルの更新日時を使う
{ const d = new Date(document.lastModified), z = n => String(n).padStart(2, '0');
  $('ver').textContent = `バージョン: ${window.ATENA_BUILD ?? `${d.getFullYear()}/${z(d.getMonth() + 1)}/${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`} 更新`; }

// 操作
for (const t in TABS) $(TABS[t]).onclick = () => { note = ''; tab(t); };
$('kind').onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.k; $('pref').value = ''; draw(); } };
for (const i of ['q', 'pref', 'chk']) $(i).oninput = draw;
$('all').onchange = e => { const v = e.target.checked; for (const r of vis()) if (!isSend(r)) pick(r, v); draw(); };
document.querySelector('#grid thead').onclick = e => { const s = e.target.dataset.s; if (s) { sort = sort === s ? '' : s; draw(); toast(sort ? `${s}の順に並べました` : 'シートの順に戻しました'); } };
$('body').onchange = e => { const r = row(e); pick(r, e.target.checked); draw(); };
$('body').onclick = e => { const r = row(e); if (!r) return; if (e.target.closest('[data-fix]')) fix(r); else if (e.target.closest('[data-go]')) jump(r); };
$('paper').onclick = e => { if (e.target.dataset.p) { paper = e.target.dataset.p; save(); pdraw(); } };
$('dir').onclick = e => { if (e.target.dataset.d) { dir = e.target.dataset.d; save(); pdraw(); } };
for (const i of ['ox', 'oy', 'guide', 'from']) $(i).oninput = () => { save(); pdraw(); };
for (const i of ['font', 'fontn']) $(i).oninput = () => { save(); setFace(); pdraw(); };

$('memc').onchange = e => { const i = e.target.dataset.f; e.target.checked ? away.delete(i) : away.add(i); save(); pdraw(); document.getElementById('f-' + i)?.focus(); };
$('pb').onclick = () => { cur--; pdraw(); seen(); };
$('pn').onclick = () => { cur++; pdraw(); seen(); };
// パネルの境目のドラッグ。矢印キーでも動かせ、ダブルクリックでその境目だけ自動に戻る
for (const el of document.querySelectorAll('.sp')) {
  const k = el.dataset.sp, dir1 = k === 'r' ? -1 : 1;
  el.onpointerdown = e => {
    if (e.button) return; e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); document.body.classList.add('drag');
    const from0 = k === 't' ? e.clientY : e.clientX, v0 = layNow(k); let moved = false;
    el.onpointermove = m => { const d = (k === 't' ? m.clientY : m.clientX) - from0; if (d || moved) { moved = true; laySet(k, v0 + d * dir1); } };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; el.classList.remove('on'); document.body.classList.remove('drag'); if (moved) save(); };
  };
  el.ondblclick = () => { if (!st.lay) return; delete st.lay[k]; lay(); save(); };
  el.onkeydown = e => { const d = k === 't' ? { ArrowUp: -16, ArrowDown: 16 }[e.key] : { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (!d) return; e.preventDefault(); laySet(k, layNow(k) + d * dir1); save(); };
}
$('relay').onclick = () => { st.lay = null; lay(); save(); toast('レイアウトを初期化しました'); };
// 印刷画面では ← → キーでも前後に移る。入力欄や選択欄の中では、本来のキー操作を優先する
document.addEventListener('keydown', e => {
  const b = { ArrowLeft: 'pb', ArrowRight: 'pn' }[e.key];
  if (!b || $('print').hidden || $('dlg').open || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.closest('select, input:not([type=checkbox]), [role=separator]')) return;
  e.preventDefault(); $(b).click();
});
const seen = () => { for (const i of ['people', 'msgs']) $(i).querySelector('.cur')?.scrollIntoView({ block: 'nearest' }); };
const show = r => { const i = rows.filter(on).indexOf(r); if (i < 0) return toast('チェックを入れるとプレビューできます'); cur = i; pdraw(); seen(); };
$('msgs').onclick = e => { const r = row(e), b = e.target.closest('button'); if (!r || !b) return; 'fix' in b.dataset ? fix(r) : 'go' in b.dataset ? jump(r) : show(r); };
$('allp').onchange = e => { for (const r of rows) if (!isSend(r)) pick(r, e.target.checked); draw(); };
$('people').onchange = e => { pick(row(e), e.target.checked); draw(); };
$('people').onclick = e => { const r = row(e); if (!r || !e.target.closest('button')) return; show(r); };
const doPrint = async () => { await Promise.race([ready(), new Promise(f => setTimeout(f, 5000))]); print(); };
$('doprint').onclick = () => {
  if (!$('guide').checked) return doPrint();
  const n = rows.filter(on).length;
  ask('試し刷りの目安を付けたまま印刷しますか？', `<p>${paper === 'nenga' ? '郵便番号枠、切手、消印、抽選番号の目安' : '郵便番号枠と切手の目安'}が、<b>${n}枚すべて</b>に赤い線で印刷されます。本番のはがきに印刷するときは、目安を外してください。</p><p><button id="noguide">目安を外して印刷</button></p>`, doPrint, '目安を付けて試し刷り');
  $('noguide').onclick = () => { $('dlg').close(); $('guide').checked = false; save(); pdraw(); doPrint(); };
  $('no').focus();
};

// 連携済みなら住所ファイルを読み込み、まだなら「設定」を開く
tab('set');
if (file) ACT.retry();
zipLoad().catch(() => toast('郵便番号データを読み込めませんでした。食い違いの確認はできません')).then(() => { if (fname) draw(); });
}
