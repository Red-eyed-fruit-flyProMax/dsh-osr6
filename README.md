# dsh-osr6ai2 — 关键词驱动的六轴设备控制插件

给 **DSH NEXT** 用的 Cordis 插件。你在对话里说话，插件从消息里认出关键词，直接通过串口驱动 TCode 协议六轴设备。

- 运动跑在 **Host 侧**，关掉面板也能动
- 不需要截屏、不需要模型配合
- 七组关键词可自定义，改完即时生效
- 六轴手动控轴：滑块直接拖，微调按钮点一点
- 角色扮演预设：面板里写提示词，一键注册成 AI 预设
- 面板可折叠，状态自动记住

---

## 安装（一条命令）

打开 PowerShell，粘贴这一行：

```powershell
irm https://raw.githubusercontent.com/Red-eyed-fruit-flyProMax/dsh-osr6/main/install.ps1 | iex
```

装好之后**完全退出 DSH 再打开**，侧边栏会出现「外接躯体」面板。

脚本做四件事：下载仓库 → 解压到 `%LOCALAPPDATA%\DSH-plugins\dsh-osr6ai2` → 写进 DSH 配置的 `package.json`（依赖 + bundles）→ 建依赖链接。改配置前会留一份 `package.json.bak-osr6-时间戳`。

打不开的话（`raw.githubusercontent.com` 在国内多数网络被阻断，DNS 会返回 127.0.0.1），用下面任意一条。

代理镜像（国内实测可用）：

```powershell
irm https://ghproxy.net/https://raw.githubusercontent.com/Red-eyed-fruit-flyProMax/dsh-osr6/main/install.ps1 | iex
```

jsDelivr 镜像（海外网络可用）：

```powershell
irm https://cdn.jsdelivr.net/gh/Red-eyed-fruit-flyProMax/dsh-osr6@main/install.ps1 | iex
```

兜底（完全不依赖 raw 域，直接下 zip 再跑，国内实测可用）：

```powershell
$z="$env:TEMP\osr6.zip";$d="$env:TEMP\osr6-src";iwr https://codeload.github.com/Red-eyed-fruit-flyProMax/dsh-osr6/zip/refs/heads/main -OutFile $z;Expand-Archive $z $d -Force;& "$d\dsh-osr6-main\install.ps1"
```

### 手动安装（不想跑脚本）

1. 下载仓库 zip，解压到 `%LOCALAPPDATA%\DSH-plugins\dsh-osr6ai2`
2. 在 DSH 里让 AI 执行：`install_bundle  target = link:<上面那个目录，斜杠用 />`
3. 重启 DSH

### 参数

| 参数 | 作用 |
|---|---|
| `-Profile <目录>` | 自动找不到 DSH 配置目录时手动指定，例如 `D:\你的\profiles\desktop` |
| `-Dest <目录>` | 插件落地目录，默认 `%LOCALAPPDATA%\DSH-plugins\dsh-osr6ai2` |
| `-NoPnpm` | 不跑 `pnpm install`，直接建目录链接 |

### 卸载

从 DSH 配置目录的 `package.json` 里删掉 `dependencies` 的 `dsh-osr6ai2`、`dsh.profile.bundles` 里的 `dsh-osr6ai2`，再删掉插件目录。

---

## 环境要求

| 项 | 要求 |
|---|---|
| 宿主 | DSH NEXT（Cordis 插件体系） |
| 系统 | Windows 10 / 11 |
| 串口 | CH340 驱动（设备显示为 `USB-SERIAL CH340 (COM4)`） |
| 设备 | TCode v0.3 协议，六轴 `L0 L1 L2 R0 R1 R2`，量程 0–9999，中位 5000 |
| 依赖 | 无。只用 Node 内置模块 + 系统 PowerShell |

---


## 串口配置

默认 `COM4`，在 `cordis.patch.yml` 里改：

```yaml
- insert:
    - id: osr6ai2
      name: 'dsh-osr6ai2'
      config:
        port: COM4
```

改完重启 DSH，或者重新挂载插件。

---

## 关键词

七组，全部可改。面板里改，或直接编辑插件目录下的 `body2-keywords.json`。

| 组 | 作用 |
|---|---|
| `start` | 开始运动（随机组合两种轨迹） |
| `stop` | 停止并六轴回中 |
| `faster` | 升一档（仅运行中生效） |
| `slower` | 降一档（仅运行中生效） |
| `max` | 直接跳到最高档 |
| `status` | 播报当前状态 |
| `switch` | 换一组随机轨迹 |

内置默认只有 `开始` 和 `停` 两个词，其余四组留空，装好能跑通即可。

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

速度档位：`1×  1.6×  2.5×  4×`

> 6× 和 8× 硬件跟不上，3.0 去掉了，与独立程序保持一致。

---

## 两种模式

面板上「模式」一行可以切：

| 模式 | 行为 |
|---|---|
| **全随机** | 从全部轨迹里随机两个；池子非空时只在池子里抽 |
| **固定＋随机** | 固定项（单选）配一条从候选池里随机挑的 |

「固定＋随机」模式下面板分两块选：

```
固定   点一条设为固定项，再点一次取消
候选   选进来当候选池，运行时从这里随机挑一条
```

然后两个入口：

```
▶ 固定＋随机    固定项 + 候选里随机一条
▶ 只跑固定      只跑固定项那一条
```

举个小例：固定选「上下扫」，候选选「扭转 / 画圆 / 侧倾」，每按一次就是「上下扫 + 三者之一」。候选里如果混进了固定项本身不会重复加；固定项没选就只跑随机那一条。

关键词里的「换模式」跟着当前模式走：全随机换另一对，固定＋随机只重抽候选那一条、固定项不动。

---

## 偏好池

7 条轨迹随机抽 2 条一共 21 种组合，靠「换模式」碰运气平均要按二十来下才遇到想要的。偏好池就是解决这个的：

1. 点轨迹按钮多选（1–3 条），点「▶ 运行所选」直接跑这个组合
2. 点「＋ 放进池子」把它收藏起来，起名会自动生成（也可以改 `body2-favorites.json`）
3. 池子里的条目点一下就切过去，点 `×` 删除

**池子非空时，「换模式」和「随机两个」只在池子里抽**，不会再抽到不想要的组合。池子空了就退回全量随机。

数据存在插件目录下的 `body2-favorites.json`，这个文件不进仓库，属于个人偏好。

### 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/body2/api/favorites` | 读取池子 |
| POST | `/body2/api/favorites` | `{combo:["sweep","twist"]}` 新增；`{use:"sweep+twist"}` 切换；`{delete:"sweep+twist"}` 删除；`{clear:true}` 清空 |
| POST | `/body2/api/start` | `{combo:["sweep","sway"]}` 直接运行指定组合；`{fixedPlusRandom:true, fixed:["sweep"], pool:["twist","circle"]}` 固定＋随机；`{fixedOnly:true, fixed:["sweep"]}` 只跑固定 |
| GET/POST | `/body2/api/mode` | `{mode:"fixed", fixed:["sweep"], pool:["twist","roll"]}` 设置模式与选择；不传则读取 |

组合与顺序无关，`sweep+twist` 和 `twist+sweep` 是同一条。

---

## 面板

右栏侧边栏，四张卡：**串口 / 动作 / 角色扮演预设 / 关键词设置**。

### 串口

连接状态、手动连接、断开。

### 动作（可折叠）

上半部分是轨迹和速度：

- 七种轨迹一键启动：上下扫、左右摆、前后推、扭转、侧倾、俯仰、画圆
- 速度 `−` / `+` 逐档调整，或直接点档位按钮
- 「临界加速」无视当前档位直接拉满到 4×
- 右上角「全部回中」六轴归位

下半部分是手动控轴：

- 六根滑块对应六轴，0–9999，中位 5000，步进 50
- 每轴右侧有 `−` / `+` 微调 100
- 拖动即进入手动模式：暂停关键词运动，写串口由面板接管
- 标题旁出现「手动模式」标记，右上角多出「退出手动」
- 说「停」或点「退出手动」回到关键词驱动

### 角色扮演预设（可折叠）

在面板里维护一个角色扮演用的 AI 预设：

- **预设名称**：显示在预设列表里的名字
- **角色提示词**：AI 开场就带着的人格设定，随便写
- 「保存并启用」→ 立刻注册到 Host 的预设列表；「停用」→ 从列表移除

配置存在插件目录的 `body2-roleplay.json`，重启 DSH 后自动重新注册。

新建会话时在预设选择里挑它，AI 就会按这段提示词开口。改完提示词再点一次「保存并启用」即覆盖。

> 预设用的是 `@deepseek-ai/dsh-persona`，只在 Host 提供 `agentPresets` 服务时生效。

### 关键词设置（可折叠）

七组关键词的编辑框，保存后立刻生效。

### 折叠

「动作」「关键词设置」表头右侧有「收起 / 展开」，状态存在浏览器 `localStorage`，下次打开保持。默认收起。

想恢复默认，在控制台执行 `localStorage.removeItem('body2.folded')`。

---

## 接口

面板走的是插件自带的 HTTP 路由，同源相对路径：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/body2/api/status` | 连接状态、档位、当前轴值、手动模式 |
| POST | `/body2/api/connect` | 连接串口 |
| POST | `/body2/api/disconnect` | 断开串口 |
| POST | `/body2/api/start` | `{motion}` 指定轨迹 / `{random:true}` 随机两个 |
| POST | `/body2/api/gear` | `{gear}` 指定档 / `{delta}` 升降一档 |
| POST | `/body2/api/stop` | 急停并回中 |
| POST | `/body2/api/manual` | `{axis,value}` 单轴 / `{values}` 多轴 / `{exit:true}` 退出手动 |
| POST | `/body2/api/manual/center` | 六轴回中 |
| GET/POST | `/body2/api/keywords` | 读取 / 保存关键词 |

---

## 常见问题

**串口打开失败 / 拒绝访问**
别的程序占着这个 COM 口。关掉其它串口工具，或改成别的口号。同一时间只能有一个程序持有串口。

**设备连接瞬间动了一下**
`helper.ps1` 里显式设置 `DtrEnable = $false` / `RtsEnable = $false`，不会拉电平。如果还动，检查是否有别的软件在同时连。

**发消息设备没反应**
确认插件状态是「已连接」。看 DSH 日志里有没有识别记录。

**改了关键词不生效**
保存后是即时生效的；如果没动，看面板里关键词是否真的更新了。

**拖动滑块设备不动**
先看面板是不是「已连接」。手动模式只写当前六轴值，未连接时不发数据。

**插件目录只读**
插件会往自己目录写 `body2-keywords.json`。如果装在 `C:\Program Files` 下面会写不进去，放到用户目录下。

---

## 许可

MIT

---

制作：**B站UP红眼果蝇ProMax**（B站）
