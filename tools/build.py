#!/usr/bin/env python3
"""index.html、app.css、app.js を1つにまとめ、Apps Script用の gas/index.html を作る。

使い方: python3 tools/build.py
"""
import base64
import datetime
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent


def read(name):
    return (ROOT / name).read_text(encoding='utf-8')


def swap(text, old, new):
    if text.count(old) != 1:
        raise SystemExit(f'index.html に {old} が1つだけある必要があります')
    return text.replace(old, new)


def main():
    now = datetime.datetime.now().strftime('%Y/%m/%d %H:%M')
    # HtmlServiceはスクリプト内の「//」をコメントとみなして消すことがあるため、Base64にして渡す
    code = base64.b64encode(read('app.js').encode()).decode()
    script = (
        f'<script>window.ATENA_BUILD="{now}";window.ATENA_BOOT="%BOOT%";'
        '(function(){var s=document.createElement("script");'
        f's.textContent=new TextDecoder().decode(Uint8Array.from(atob("{code}"),function(c){{return c.charCodeAt(0)}}));'
        'document.body.appendChild(s)})()</script>'
    )
    html = read('index.html')
    html = swap(html, '<link rel="stylesheet" href="app.css">', f"<style>{read('app.css')}</style>")
    html = swap(html, '<script src="app.js"></script>', script)
    (ROOT / 'gas' / 'index.html').write_text(html, encoding='utf-8')
    print(f'gas/index.html を作りました（{now}、{len(html.encode()) // 1024}KB）')


if __name__ == '__main__':
    main()
