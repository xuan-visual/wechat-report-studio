"""Assemble the static page with Python 3.9+."""
from pathlib import Path
import base64
import json
import re

root = Path(__file__).resolve().parent
src = root / 'src'

def read(name):
    return (src / name).read_text(encoding='utf-8')

def embed(match):
    name = match[1]
    if name in ('leaf.webp'):
        return base64.b64encode((src / name).read_bytes()).decode()
    data = read(name)
    if name.endswith('.json'):
        data = json.dumps(json.loads(data), ensure_ascii=False)
    elif name == 'prompt.txt':
        keys = re.findall(r'^(我的昵称|年份|本人在聊天 CSV 中的发送者名|屏蔽人物|屏蔽事件或话题|好友改名|隐私偏好)：', data.split('—— 从这里复制 ——')[-1], re.M)
        if keys != ['我的昵称','年份','本人在聊天 CSV 中的发送者名','屏蔽人物','屏蔽事件或话题','好友改名','隐私偏好']:
            raise ValueError('请检查提示词开头的七个表单字段及其顺序')
        data = json.dumps(data, ensure_ascii=False)
    else:
        return expand(data)
    return data.replace('<', r'\u003c')

def expand(text):
    return re.sub(r'\{\{([\w.]+)\}\}', embed, text)

page = expand(read('page.html'))
(root / 'index.html').write_text(page, encoding='utf-8')
print('已生成 index.html')
