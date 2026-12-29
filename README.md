# 宛名印刷ツール

Googleスプレッドシートの住所録を読み込み、はがきの宛名面を印刷するWebアプリです。Google Apps Scriptで動きます。

**ツールを開く: https://script.google.com/macros/s/AKfycbx_t0ppK4mzgXjwc008hR16aSdvjTKNbNWTpZcjjmN9KvG2zIlH5q7thDuq7ju5Me0p/exec**

Googleアカウントでログインして使います。初めて開いたときは、アクセスの許可が必要です。

- 使う人それぞれの権限で動き、読めるのは、その人がこのツールで作ったスプレッドシートだけです。
- 覚えるのは、連携中のファイルのIDと名前、印刷の設定だけです。住所は保存しません。

## 構成

| ファイル | 内容 |
|---|---|
| `index.html` `app.css` `app.js` | 画面 |
| `gas/Code.js` `gas/appsscript.json` | Apps Scriptのサーバー側と設定 |
| `tools/build.py` | 画面を1つにまとめ、`gas/index.html` を作る |
| `zip.txt` | 郵便番号データ。画面がGitHubから直接読み込む |

`index.html` を手元のサーバー（`python3 -m http.server`）で開くと、見本データで動きます。

## 公開の手順

最初に1回だけ、[Apps Scriptの設定](https://script.google.com/home/usersettings)で「Google Apps Script API」をオンにし、公式ツールのclaspでログインします。

```sh
npx @google/clasp@3.4.1 login
npx @google/clasp@3.4.1 create-script --type standalone --title "宛名印刷ツール" --rootDir gas
git checkout gas/appsscript.json
```

画面やコードを直したら、次の手順で反映します。

```sh
python3 tools/build.py
npx @google/clasp@3.4.1 push --force
npx @google/clasp@3.4.1 update-deployment AKfycbx_t0ppK4mzgXjwc008hR16aSdvjTKNbNWTpZcjjmN9KvG2zIlH5q7thDuq7ju5Me0p
```

同じデプロイIDを更新するので、ツールのURLは変わりません。別のアカウントで新しく公開するときは、最後の行の代わりに `create-deployment` を使います。

## 郵便番号データの更新

`zip.txt` は、日本郵便の[郵便番号データ](https://www.post.japanpost.jp/service/search/zipcode/download/utf-zip.html)（住所の郵便番号、1レコード1行、UTF-8形式）を加工したものです。日本郵便のデータはほぼ毎月更新されます。年賀状の準備を始める前に、次の手順で更新してください。

1. 最新のデータをダウンロードして `zip.txt` を作り直します。Python 3だけで動き、追加のインストールは不要です。

   ```sh
   python3 tools/update-zip.py
   ```

   「2026年12月22日版、124,235件。zip.txt を更新しました」のように、データの日付と件数が表示されます。「変更なし」なら、ここで終わりです。

2. 変更をGitHubに送ると、数分でツールに反映されます。Apps Scriptへの公開は不要です。

   ```sh
   git add zip.txt
   git commit -m "郵便番号データを更新する"
   git push
   ```

「データの形式が変わった可能性があります」と出たときは、`zip.txt` は元のままです。日本郵便のページで形式の変更を確認し、`tools/update-zip.py` を直してください。ダウンロード先のURLが変わったときは、同じファイルの `URL` を書き換えます。

大口事業所の個別番号は、このデータに含まれません。

## 個人情報

住所録や印刷用PDFなどの個人情報は、このリポジトリに入れないでください。
