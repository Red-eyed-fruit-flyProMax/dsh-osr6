# -*- coding: utf-8 -*-
"""开源前把默认词表精简成最小集，完整词表挪到示例文件。"""
import io
import json
import os

REPO = r'D:\DSHAI\osr6AI2'

FULL = {
    'stop': ['停下', '停一下', '停下来', '停', '结束', '别动了', '不要动', '暂停'],
    'start': ['动起来', '动一下', '动一动', '开始', '干活', '摇起来', '继续', '来吧', '运行'],
    'faster': ['快一点', '快点', '快些', '加速', '再快', '快一档', '猛一点', '用力'],
    'slower': ['慢一点', '慢点', '慢些', '减速', '再慢', '慢一档', '轻一点', '温柔点'],
    'max': ['临界加速'],
    'status': ['查状态'],
    'switch': ['换个模式', '换个动作', '换个姿势', '换一个', '换两个', '换一批', '换一组', '再来两个', '换种玩法'],
}

# ---- 1. index.js ----
path = os.path.join(REPO, 'index.js')
s = io.open(path, encoding='utf-8').read()

old = """const DEFAULT_KEYWORDS = {
  stop: ['停下', '停一下', '停下来', '停', '结束', '别动了', '不要动', '暂停'],
  start: ['动起来', '动一下', '动一动', '开始', '干活', '摇起来', '继续', '来吧', '运行'],
  faster: ['快一点', '快点', '快些', '加速', '再快', '快一档', '猛一点', '用力'],
  slower: ['慢一点', '慢点', '慢些', '减速', '再慢', '慢一档', '轻一点', '温柔点'],
  max: ['临界加速'],
  status: ['查状态'],
  switch: ['换个模式', '换个动作', '换个姿势', '换一个', '换两个', '换一批', '换一组', '再来两个', '换种玩法'],
}"""

new = """// 内置默认只保留最少的两个词，保证装好就能跑通。
// 完整词表只是写法示例，见 body2-keywords.example.json，复制成 body2-keywords.json 后自行修改。
const DEFAULT_KEYWORDS = {
  start: ['开始'],
  stop: ['停'],
  faster: [],
  slower: [],
  max: [],
  status: [],
  switch: [],
}"""

assert s.count(old) == 1, 'index.js 默认词表定位失败'
s = s.replace(old, new)
io.open(path, 'w', encoding='utf-8', newline='\n').write(s)
print('index.js 已精简')

# ---- 2. client.js placeholders ----
path = os.path.join(REPO, 'client.js')
s = io.open(path, encoding='utf-8').read()

swaps = [
    ("placeholder: '动起来 / 开始 / 干活',", "placeholder: '多个词用 / 分隔',"),
    ("placeholder: '停 / 结束 / 别动了',", "placeholder: '多个词用 / 分隔',"),
    ("placeholder: '快一点 / 加速',", "placeholder: '多个词用 / 分隔',"),
    ("placeholder: '慢一点 / 减速',", "placeholder: '多个词用 / 分隔',"),
    ("placeholder: '临界加速',", "placeholder: '留空则不响应',"),
    ("placeholder: '查状态',", "placeholder: '留空则不响应',"),
    ("placeholder: '换个模式 / 换两个 / 换一批',", "placeholder: '多个词用 / 分隔',"),
]
for old_line, new_line in swaps:
    assert s.count(old_line) == 1, '定位失败: %s' % old_line
    s = s.replace(old_line, new_line)
io.open(path, 'w', encoding='utf-8', newline='\n').write(s)
print('client.js 提示文字已替换 %d 处' % len(swaps))

# ---- 3. 示例文件 ----
example = os.path.join(REPO, 'body2-keywords.example.json')
io.open(example, 'w', encoding='utf-8', newline='\n').write(
    json.dumps(FULL, ensure_ascii=False, indent=2) + '\n'
)
print('示例文件已写:', example)
