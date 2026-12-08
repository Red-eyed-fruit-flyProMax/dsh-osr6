# -*- coding: utf-8 -*-
"""README 补示例文件说明，.gitignore 排除真实词表。"""
import io
import os

REPO = r'D:\DSHAI\osr6AI2'

# ---- README ----
path = os.path.join(REPO, 'README.md')
s = io.open(path, encoding='utf-8').read()

old = """规则：

- 组内是字符串数组
- 带空格、逗号、分号的词会在保存时被丢弃并提示
- 某一组留空 = 这组不响应
- 每次启动读 `body2-keywords.json`，没有就用内置默认值
"""

new = """内置默认只有 `开始` 和 `停` 两个词，其余四组留空，装好能跑通即可。

想要一份完整的写法示例：

```bash
cp body2-keywords.example.json body2-keywords.json
```

`body2-keywords.json` 放你自己的词，已经在 `.gitignore` 里排除，不会被提交。

规则：

- 组内是字符串数组
- 带空格、逗号、分号的词会在保存时被丢弃并提示
- 某一组留空 = 这组不响应
- 每次启动读 `body2-keywords.json`，没有就用内置默认值
"""

assert s.count(old) == 1, 'README 关键词段落定位失败'
s = s.replace(old, new)
io.open(path, 'w', encoding='utf-8', newline='\n').write(s)
print('README 已更新')

# ---- .gitignore ----
path = os.path.join(REPO, '.gitignore')
s = io.open(path, encoding='utf-8').read()
if 'body2-keywords.json' not in s:
    s = s.replace('body2-roleplay.json', 'body2-roleplay.json\nbody2-keywords.json')
    io.open(path, 'w', encoding='utf-8', newline='\n').write(s)
    print('.gitignore 已加 body2-keywords.json')
else:
    print('.gitignore 已有')
