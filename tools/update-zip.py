#!/usr/bin/env python3
"""日本郵便の最新の郵便番号データをダウンロードし、zip.txt を作り直す。

使い方: python3 tools/update-zip.py
zip.txt の形式: 都道府県<TAB>市区町村<TAB>郵便番号+町域,郵便番号+町域,...
"""
import csv
import io
import pathlib
import re
import subprocess
import sys
import zipfile

URL = 'https://www.post.japanpost.jp/service/search/zipcode/download/utf/zip/utf_ken_all.zip'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'zip.txt'


def town(t):
    """住所の照合に使えるように、町域名から説明書きを取り除く。"""
    if t == '以下に掲載がない場合' or t.endswith('の次に番地がくる場合') or (t.endswith('一円') and len(t) > 2):
        return ''
    t = re.split('[、〜～]', t.split('（')[0])[0]
    return re.sub('第?[０-９]+地割$', '', t)


def main():
    # Pythonの環境によっては証明書がなくHTTPS接続に失敗するため、OS標準のcurlで取得する
    res = subprocess.run(['curl', '-fsSL', '--max-time', '60', URL], capture_output=True)
    if res.returncode:
        sys.exit('ダウンロードできませんでした。zip.txt は更新していません。\n' + res.stderr.decode(errors='replace'))
    archive = zipfile.ZipFile(io.BytesIO(res.stdout))
    info = archive.infolist()[0]
    cities = {}
    for r in csv.reader(io.StringIO(archive.read(info).decode('utf-8-sig'))):
        cities.setdefault((r[6], r[7]), {})[r[2] + town(r[8])] = True

    count = sum(map(len, cities.values()))
    text = '\n'.join(f"{p}\t{c}\t{','.join(k)}" for (p, c), k in cities.items())
    # 形式が変わったときに、壊れたデータで上書きしない
    if len({p for p, _ in cities}) != 47 or count < 100000 or re.search('[（）]', text):
        sys.exit('データの形式が変わった可能性があります。zip.txt は更新していません。')

    old = OUT.read_text(encoding='utf-8') if OUT.exists() else ''
    OUT.write_text(text, encoding='utf-8')
    y, m, d = info.date_time[:3]
    print(f"{y}年{m}月{d}日版、{count:,}件。{'変更なし' if text == old else 'zip.txt を更新しました'}")


if __name__ == '__main__':
    main()
