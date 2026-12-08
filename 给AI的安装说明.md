# 给 AI 的安装说明

你收到的压缩包是一个 **DSH NEXT Cordis 插件**（`dsh-osr6ai2`）。
请按下面的步骤装到用户的 DSH 里，不需要用户懂技术。

---

## 0. 先确认环境

- 宿主必须是 **DSH NEXT**（有 `plugin_manager` 工具、`~/.dsh` 或自定义 data 目录、Cordis 插件体系）
- 系统是 **Windows**（插件用 PowerShell 转发串口）
- 没有 Node 依赖需要 `npm install`，不要执行安装依赖的命令

如果用户用的不是 DSH NEXT（例如别的 AI 客户端），直接告诉用户这个插件装不了，不要尝试硬塞。

---

## 1. 解压到固定目录

建议路径（任选，**不要放 Program Files**，插件要往自己目录写配置文件）：

```
C:\DSH-plugins\dsh-osr6ai2\
```

解压后目录里应该有这些文件：

```
package.json
index.js
client.js
helper.ps1
cordis.patch.yml
README.md
给AI的安装说明.md
```

**核对完整性**：`package.json` 的 `name` 必须是 `dsh-osr6ai2`，`version` 是 `3.1.0`。

---

## 2. 用 plugin_manager 安装

调用插件管理工具，参数：

```
action = install_bundle
target = link:C:/DSH-plugins/dsh-osr6ai2
```

注意：

- 路径用**正斜杠** `/`，不要用 `\`
- `link:` 前缀不能省
- 安装成功后返回结果里 `"application"` 应为 `"applied"`，`"version"` 为 `3.1.0`

---

## 3. 验证

调用：

```
action = list_plugins
```

在返回的 entries 里找：

```json
{
  "entryId": "include:osr6ai2",
  "moduleName": "dsh-osr6ai2",
  "enabled": true,
  "fiberPhase": "active"
}
```

- `enabled: true` = 已启用
- `fiberPhase: active` = **已加载运行**（这一步才算真的装好）

如果 `fiberPhase` 是 `null` 或插件名不在列表里，说明没装载成功，看第 5 节。

---

## 4. 配置串口

默认 `COM4`。如果用户的设备不在 COM4：

编辑插件目录下的 `cordis.patch.yml`：

```yaml
- insert:
    - id: osr6ai2
      name: 'dsh-osr6ai2'
      config:
        port: COM5
```

改完重新挂载插件（或让用户重启 DSH）。

---

## 5. 装不上的排查

| 现象 | 处理 |
|---|---|
| `install_bundle` 报找不到包 | 确认 `target` 是 `link:` + 绝对路径 + 正斜杠 |
| 装完 `fiberPhase` 为空 | 让用户重启 DSH 再看一次 `list_plugins` |
| 报 DSH 版本不满足 | 插件没有声明 engines，通常不会出现；若出现，告诉用户插件需要较新的 DSH NEXT |
| 手动安装（没有 plugin_manager） | 见下 |

**手动安装（兜底）**

1. 把包放到 DSH 的 profile `node_modules` 可见的位置，或直接把整个目录复制进 `<profile>/node_modules/dsh-osr6ai2`
2. 在该 profile 的 `package.json` 里加两条：

```json
"dependencies": { "dsh-osr6ai2": "link:C:/DSH-plugins/dsh-osr6ai2" },
"dsh": { "profile": { "bundles": [ "...", "dsh-osr6ai2" ] } }
```

3. 把 `cordis.patch.yml` 的内容追加到该 profile 的 `cordis.patch.yml`

---

## 6. 装好之后告诉用户什么

- 右栏会出现「外接躯体 2.0」面板（串口 / 动作 / 角色扮演预设 / 关键词设置四张卡，后三张默认折叠）
- 插设备、选对 COM 口、点「连接」
- 之后在对话里说关键词就能控制设备（关键词可在面板里改）
- 动作卡下半部分是六轴手动控轴，拖动滑块直接控制；说「停」或点「退出手动」回到关键词模式
- 「角色扮演预设」卡里写人格提示词，点「保存并启用」会注册一个 AI 预设，新建会话时可选

---

## 7. 重要限制

- **同一个 COM 口同一时间只能被一个程序占用**。如果用户还开着别的控制软件（比如独立版 exe），插件会连不上，要先关掉那个。
- 串口断了插件会短暂自动重连（指数退避，最长 30 秒），之后需要手动点「连接」。
- 设备协议是 TCode v0.3，指令形如 `L05000I600`，20 Hz 推送。

---

制作：**B站UP红眼果蝇ProMax**（B站）
