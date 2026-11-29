#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""门禁前补齐数据快照的 §4.1 unmodeled / §2.1 crossCheck 字段。

生成器重写快照时容易丢这两个「契约字段」（它们不参与数值），
丢一条就会让 U1 / U2 硬断言红灯、整批行情提交被跳过。
本脚本只补缺键、保留已有真值；crossCheck 一律不伪造 matched。
"""
import json, os

UNMODELED = '数据契约落地台账.md §5 未建模项清单（集中维护，本快照只做指向）'
DATA_FILES = [
    'cb-daily.json', 'index-daily.json', 'industry-daily.json', 'gold-daily.json',
    'market-amount.json', 'us-etf-daily.json', 'index-gz2000.json', 'index-csi-patch.json',
]

def main():
    n = 0
    for name in DATA_FILES:
        if not os.path.isfile(name):
            print('  跳过 %s（不存在）' % name)
            continue
        try:
            with open(name, encoding='utf-8') as f:
                d = json.load(f)
        except Exception as e:
            print('  跳过 %s（无法解析：%s）' % (name, str(e)[:80]))
            continue
        if not isinstance(d, dict):
            continue
        changed = False
        if 'unmodeled' not in d:
            d['unmodeled'] = UNMODELED
            changed = True
        if 'crossCheck' not in d:
            # 单源显式标注：本次没有第二源可核验，绝不写 matched
            d['crossCheck'] = None
            changed = True
        cc = d.get('crossCheck')
        if isinstance(cc, dict) and cc.get('status') == 'matched' and cc.get('priceDiffPct') is None:
            # 防伪造 matched（U2 第二条）
            d['crossCheck'] = None
            changed = True
        if changed:
            with open(name, 'w', encoding='utf-8') as f:
                json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
            n += 1
            print('  补齐 %s' % name)
    print('快照契约字段补齐完成：%d/%d 份有改动' % (n, len(DATA_FILES)))

if __name__ == '__main__':
    main()
