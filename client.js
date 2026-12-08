/**
 * Client half: 外接躯体 2.0 — status + manual axes + role-play preset + keywords.
 *
 * @author B站UP红眼果蝇ProMax
 */
window.__ModuleLoader__.load({
  id: 'dsh-osr6ai2',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback } = React

    /** One-shot small status line at the end of a completed Turn. */
    function StatusNote() {
      const [note, setNote] = useState(null)
      const asked = React.useRef(false)
      const [, setTick] = useState(0)

      useEffect(() => {
        if (asked.current) return
        asked.current = true
        let live = true
        fetch('/body2/api/status-note', { cache: 'no-store' })
          .then((response) => response.json())
          .then((data) => {
            if (!live || !data || !data.note) return
            setNote(String(data.note.text ?? ''))
            setTick((value) => value + 1)
            fetch('/body2/api/status-note', { method: 'POST' }).catch(() => {})
          })
          .catch(() => {})
        return () => { live = false }
      }, [])

      if (note === null || note === '') return null
      return h('div', {
        style: {
          fontSize: '11.5px',
          lineHeight: 1.55,
          color: '#a06b81',
          opacity: 0.9,
          padding: '2px 0 6px',
          whiteSpace: 'pre-wrap',
        },
      }, note)
    }

    function PanelIcon({ size = 20, active = false }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': true,
        style: { display: 'block', opacity: active ? 1 : 0.85 },
      },
        h('path', { d: 'M12 3v18', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('path', { d: 'M7 8l5-5 5 5', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('path', { d: 'M7 16l5 5 5-5', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      )
    }

    const styles = {
      page: {
        padding: '18px 22px', height: '100%', overflowY: 'auto',
        color: '#241c22',
        background: '#fff2f7',
        font: '13px/1.55 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif',
      },
      title: { fontSize: 16, fontWeight: 600, margin: '0 0 3px' },
      sub: { color: '#a06b81', fontSize: 12, marginBottom: 14 },
      card: {
        background: '#ffffff',
        border: '1px solid #f4dbe7',
        borderRadius: 10, padding: '12px 14px', marginBottom: 10,
      },
      label: { color: '#a06b81', fontSize: 12 },
      hint: { color: '#ad8296', fontSize: 11.5, marginTop: 8, lineHeight: 1.7 },
      btn: (variant) => ({
        background: variant === 'pri' ? '#ff6fa5' : variant === 'danger' ? '#ffe2ea' : '#fdeef4',
        color: variant === 'pri' ? '#ffffff' : variant === 'danger' ? '#c2185b' : '#b0406c',
        border: '1px solid ' + (variant === 'pri' ? '#ff6fa5' : variant === 'danger' ? '#f8b4c9' : '#f7d3e1'),
        borderRadius: 7, padding: '6px 12px', fontSize: 12.5, cursor: 'pointer',
      }),
      tag: {
        display: 'inline-block', padding: '2px 7px', margin: '0 4px 4px 0',
        background: '#fdeef4', border: '1px solid #f7d3e1',
        borderRadius: 5, fontSize: 11.5,
      },
      area: {
        width: '100%', minHeight: 56, background: '#fffbfd', color: 'inherit',
        border: '1px solid #f4dbe7', borderRadius: 6,
        padding: '6px 8px', fontSize: 12, fontFamily: 'inherit', resize: 'vertical',
      },
      input: {
        flex: 1, background: '#fffbfd', color: 'inherit',
        border: '1px solid #f4dbe7', borderRadius: 6,
        padding: '5px 8px', fontSize: 12,
      },
    }

    const MANUAL_CENTER = { L0: 5000, L1: 5000, L2: 5000, R0: 5000, R1: 5000, R2: 5000 }
    const AXIS_INFO = [
      { id: 'L0', name: '上下' },
      { id: 'L1', name: '前后' },
      { id: 'L2', name: '左右' },
      { id: 'R0', name: '扭转' },
      { id: 'R1', name: '侧倾' },
      { id: 'R2', name: '俯仰' },
    ]

    const RANGE_CSS = [
      '.b2-range{ -webkit-appearance:none; appearance:none; width:100%; height:5px; border-radius:3px; outline:none; }',
      '.b2-range::-webkit-slider-thumb{ -webkit-appearance:none; width:15px; height:15px; border-radius:50%;',
      '  background:#ff6fa5; border:2px solid #fff; box-shadow:0 0 0 1.5px #ff6fa5; cursor:grab; }',
      '.b2-range::-moz-range-thumb{ width:13px; height:13px; border-radius:50%; background:#ff6fa5;',
      '  border:2px solid #fff; box-shadow:0 0 0 1.5px #ff6fa5; cursor:grab; }',
      '.b2-range:disabled::-webkit-slider-thumb{ background:#e8cbd9; box-shadow:0 0 0 1.5px #e8cbd9; }',
    ].join('\n')

    function Panel() {
      const [status, setStatus] = useState(null)
      const [busy, setBusy] = useState(false)
      const [picked, setPicked] = useState([])
      const [fixedSel, setFixedSel] = useState(null)
      const editGuard = React.useRef(0)
      const [kwStart, setKwStart] = useState('')
      const [kwStop, setKwStop] = useState('')
      const [kwFaster, setKwFaster] = useState('')
      const [kwSlower, setKwSlower] = useState('')
      const [kwSwitch, setKwSwitch] = useState('')
      const [kwMax, setKwMax] = useState('')
      const [kwStatus, setKwStatus] = useState('')
      const [kwLoaded, setKwLoaded] = useState(false)
      const [kwSaved, setKwSaved] = useState('')
      const [man, setMan] = useState(MANUAL_CENTER)
      const [manActive, setManActive] = useState(false)
      const [folded, setFolded] = useState(() => {
        const base = { action: true, roleplay: true, keywords: true }
        try {
          const raw = window.localStorage.getItem('body2.folded')
          return raw ? { ...base, ...JSON.parse(raw) } : base
        } catch {
          return base
        }
      })
      const foldBtn = (key) => h('button', {
        style: { ...styles.btn(), padding: '2px 10px', fontSize: 11.5 },
        onClick: () => setFolded((prev) => {
          const next = { ...prev, [key]: !prev[key] }
          try { window.localStorage.setItem('body2.folded', JSON.stringify(next)) } catch { /* ignore */ }
          return next
        }),
      }, folded[key] ? '展开' : '收起')
      const foldBody = (key, children) => h('div', {
        style: folded[key] ? { display: 'none' } : { marginTop: 0 },
      }, children)
      const [, setManTick] = useState(0)
      const [rpName, setRpName] = useState('角色扮演')
      const [rpPrompt, setRpPrompt] = useState('')
      const [rpEnabled, setRpEnabled] = useState(false)
      const [rpMsg, setRpMsg] = useState('')
      const [rpLoaded, setRpLoaded] = useState(false)

      const saveRoleplay = async (enabled) => {
        setBusy(true)
        try {
          const response = await fetch('/body2/api/roleplay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: rpName, prompt: rpPrompt, enabled }),
          })
          const data = await response.json()
          setRpEnabled(enabled)
          if (data && data.ok) {
            setRpMsg(enabled
              ? '已启用：新建会话时可在预设列表里选「' + (data.name || rpName) + '」'
              : '已停用，预设已从列表移除')
          } else {
            setRpMsg('失败：' + ((data && data.error) || '未知错误'))
          }
        } catch {
          setRpMsg('保存失败，宿主没有响应')
        }
        setBusy(false)
      }

      useEffect(() => {
        if (rpLoaded) return
        const load = async () => {
          try {
            const response = await fetch('/body2/api/roleplay', { cache: 'no-store' })
            const data = await response.json()
            if (!data || !data.ok) return
            setRpName(data.name ?? '角色扮演')
            setRpPrompt(data.prompt ?? '')
            setRpEnabled(data.enabled === true)
            if (data.enabled) {
              setRpMsg(data.registered ? '已启用' : '启用失败：' + (data.error || '未知原因'))
            }
            setRpLoaded(true)
          } catch { /* ignore */ }
        }
        load()
      }, [rpLoaded])
      const dragRef = React.useRef({ at: 0, axis: null, value: null })

      const refresh = useCallback(async () => {
        try {
          const response = await fetch('/body2/api/status', { cache: 'no-store' })
          setStatus(await response.json())
        } catch {
          setStatus(null)
        }
      }, [])

      useEffect(() => {
        refresh()
        const timer = setInterval(refresh, 1500)
        return () => clearInterval(timer)
      }, [refresh])

      // 手动值以服务端为准；拖动中的 1.2 秒内不覆盖，避免滑块回弹。
      useEffect(() => {
        const values = status?.manual?.values
        if (!values) return
        if (Date.now() < dragRef.current.at) return
        setMan((prev) => {
          const next = {
            L0: values.L0 ?? 5000,
            L1: values.L1 ?? 5000,
            L2: values.L2 ?? 5000,
            R0: values.R0 ?? 5000,
            R1: values.R1 ?? 5000,
            R2: values.R2 ?? 5000,
          }
          const same = ['L0', 'L1', 'L2', 'R0', 'R1', 'R2'].every((k) => prev[k] === next[k])
          return same ? prev : next
        })
        setManActive(status?.manual?.active === true)
      }, [status])

      // 固定模式：固定项与候选池跟着服务端走；随机模式：跟随当前运行的组合。
      // 刚点过的 2.5 秒内不回写本地，否则 1.5 秒一次的 status 轮询会把刚选的清掉。
      useEffect(() => {
        if (status?.mode === 'fixed') {
          if (Date.now() - editGuard.current < 2500) return
          const fixed = Array.isArray(status?.fixed) ? status.fixed : []
          setFixedSel((prev) => (prev === (fixed[0] ?? null) ? prev : (fixed[0] ?? null)))
          const pool = Array.isArray(status?.pool) ? status.pool : []
          setPicked((prev) => (prev.join('+') === pool.join('+') ? prev : pool.slice(0, 3)))
          return
        }
        const combo = status?.combo
        if (status?.running !== true || status?.motion !== 'combo') return
        if (!Array.isArray(combo) || combo.length === 0) return
        setPicked((prev) => (prev.join('+') === combo.join('+') ? prev : combo.slice(0, 3)))
      }, [status])

      const mode = status?.mode === 'fixed' ? 'fixed' : 'random'
      const setMode = (next) => {
        editGuard.current = Date.now()
        act('mode', {
          mode: next,
          fixed: fixedSel === null ? [] : [fixedSel],
          pool: picked,
        })
      }

      const togglePick = (id) => {
        setPicked((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : prev.concat([id]).slice(0, 3)))
      }

      // 固定项：单选，点一下选中、再点取消；改动立刻写回服务端。
      const chooseFixed = (id) => {
        const next = fixedSel === id ? null : id
        editGuard.current = Date.now()
        setFixedSel(next)
        act('mode', { mode: 'fixed', fixed: next === null ? [] : [next], pool: picked })
      }

      // 候选池：多选，同样立刻写回，避免轮询把选择清掉。
      const togglePool = (id) => {
        const next = picked.includes(id)
          ? picked.filter((item) => item !== id)
          : picked.concat([id]).slice(0, 3)
        editGuard.current = Date.now()
        setPicked(next)
        act('mode', { mode: 'fixed', fixed: fixedSel === null ? [] : [fixedSel], pool: next })
      }

      useEffect(() => {
        if (kwLoaded) return
        const load = async () => {
          try {
            const response = await fetch('/body2/api/keywords', { cache: 'no-store' })
            const data = await response.json()
            if (data && data.ok) {
              const kw = data.keywords ?? {}
              setKwStart((kw.start ?? []).join(' / '))
              setKwStop((kw.stop ?? []).join(' / '))
              setKwFaster((kw.faster ?? []).join(' / '))
              setKwSlower((kw.slower ?? []).join(' / '))
              setKwSwitch((kw.switch ?? []).join(' / '))
              setKwMax((kw.max ?? []).join(' / '))
              setKwStatus((kw.status ?? []).join(' / '))
              setKwLoaded(true)
            }
          } catch { /* retry on next render */ }
        }
        load()
      })

      const splitWords = (text) => String(text ?? '')
        .split(/[/／\n]+/)
        .map((item) => item.trim())
        .filter((item) => item !== '')

      const saveKeywords = async () => {
        const payload = {
          start: splitWords(kwStart),
          stop: splitWords(kwStop),
          faster: splitWords(kwFaster),
          slower: splitWords(kwSlower),
          max: splitWords(kwMax),
          status: splitWords(kwStatus),
          switch: splitWords(kwSwitch),
        }
        setBusy(true)
        try {
          const response = await fetch('/body2/api/keywords', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          const data = await response.json()
          if (data && data.ok) {
            const dropped = Array.isArray(data.dropped) ? data.dropped : []
            const kw = data.keywords ?? {}
            setKwStart((kw.start ?? []).join(' / '))
            setKwStop((kw.stop ?? []).join(' / '))
            setKwFaster((kw.faster ?? []).join(' / '))
            setKwSlower((kw.slower ?? []).join(' / '))
            setKwSwitch((kw.switch ?? []).join(' / '))
            setKwMax((kw.max ?? []).join(' / '))
            setKwStatus((kw.status ?? []).join(' / '))
            setKwSaved(dropped.length > 0
              ? '已保存，作废 ' + dropped.length + ' 条：' + dropped.slice(0, 3).join('、')
              : '已保存 ' + new Date().toLocaleTimeString())
          } else {
            setKwSaved('保存失败')
          }
        } catch {
          setKwSaved('保存失败')
        }
        setBusy(false)
        refresh()
      }

      const act = async (path, body) => {
        setBusy(true)
        try {
          await fetch('/body2/api/' + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body ?? {}),
          })
        } catch { /* ignore */ }
        setBusy(false)
        refresh()
      }

      // ---- 手动控轴 ----
      const sendManual = (axis, value) => {
        dragRef.current = { at: Date.now() + 1200, axis, value }
        setMan((prev) => (prev[axis] === value ? prev : { ...prev, [axis]: value }))
        setManTick((n) => n + 1)
        fetch('/body2/api/manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ axis, value }),
        }).catch(() => {})
      }

      const nudge = (axis, delta) => {
        const next = Math.max(0, Math.min(9999, (man[axis] ?? 5000) + delta))
        sendManual(axis, next)
      }

      const centerAll = () => {
        dragRef.current = { at: 0, axis: null, value: null }
        setMan(MANUAL_CENTER)
        fetch('/body2/api/manual/center', { method: 'POST' }).then(() => refresh()).catch(() => {})
      }

      const exitManual = () => {
        act('manual', { exit: true })
      }
      const running = status?.running === true
      const connected = status?.connected === true
      const auto = status?.auto ?? { state: 'idle', remainingMs: 0 }
      const autoText = connected
        ? '已连接'
        : auto.state === 'searching'
          ? '自动连接中… 剩 ' + Math.ceil((auto.remainingMs ?? 0) / 1000) + 's'
          : auto.state === 'timeout'
            ? '自动连接超时，可手动连接'
            : '未连接'
      const motions = status?.motions ?? []
      const keywords = status?.keywords ?? { start: [], stop: [], motions: [] }

      return h('div', { style: styles.page },
        h('style', null, RANGE_CSS),
        h('div', { style: styles.title }, '外接躯体 2.0'),
        h('div', { style: styles.sub }, '关键词驱动 · 聊天里说到就动 · 宿主直接控制串口'),

        h('div', { style: { ...styles.card, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          h('span', {
            style: {
              width: 9, height: 9, borderRadius: '50%',
              background: running ? '#28a745' : '#e0b7c8',
              boxShadow: running ? '0 0 8px #3ddc84' : 'none',
            },
          }),
          h('b', null, running ? '运行中' : '待机'),
          status?.comboLabel ? h('span', { style: styles.label }, '（' + status.comboLabel + '）') : null,
          h('span', {
            style: {
              ...styles.label,
              padding: '1px 7px', borderRadius: 5,
              background: '#fdeef4', border: '1px solid #f7d3e1',
            },
          }, '速度 ' + (status?.gearRate ?? 1) + '× · 第' + ((status?.gear ?? 0) + 1) + '档'),
          h('span', { style: styles.label },
            (status?.connected ? '串口已开 ' : '串口未开 ') + (status?.message ?? '')),
        ),

        h('div', { style: { ...styles.card, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          h('b', null, '串口'),
          h('span', { style: { ...styles.label, color: connected ? '#28a745' : undefined } }, autoText + (status?.port ? ' · ' + status.port : '')),
          h('span', { style: { flex: 1 } }),
          h('button', {
            style: styles.btn('pri'), disabled: busy || connected,
            onClick: () => act('connect', {}),
          }, '手动连接'),
          h('button', {
            style: styles.btn(), disabled: busy || !connected,
            onClick: () => act('disconnect', {}),
          }, '断开'),
        ),

        h('div', { style: styles.card },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
            h('b', null, '动作'),
            manActive
              ? h('span', {
                style: {
                  ...styles.label, color: '#c2185b', border: '1px solid #f8b4c9',
                  background: '#fff0f6', padding: '1px 7px', borderRadius: 5,
                },
              }, '手动模式')
              : null,
            h('span', { style: { flex: 1 } }),
            h('button', { style: styles.btn(), disabled: busy || !connected, onClick: centerAll }, '全部回中'),
            manActive
              ? h('button', { style: styles.btn(), disabled: busy, onClick: exitManual }, '退出手动')
              : null,
            foldBtn('action'),
          ),

          foldBody('action', h('div', null,
          h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 } },
            h('span', { style: styles.label }, '模式'),
            h('button', {
              style: styles.btn(mode === 'random' ? 'pri' : undefined),
              disabled: busy,
              onClick: () => setMode('random'),
            }, '全随机'),
            h('button', {
              style: styles.btn(mode === 'fixed' ? 'pri' : undefined),
              disabled: busy,
              onClick: () => setMode('fixed'),
            }, '固定＋随机'),
            h('span', { style: styles.label },
              mode === 'fixed'
                ? '选一条固定项，再选几条候选，运行时从候选里随机配一条'
                : '随机两个（池子非空时只在池里抽）'),
          ),

          mode === 'fixed'
            ? h('div', null,
              h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 } },
                h('span', { style: styles.label }, '固定'),
                motions.map((motion) => h('button', {
                  key: 'f-' + motion.id,
                  style: styles.btn(fixedSel === motion.id ? 'pri' : undefined),
                  disabled: busy,
                  title: '单击设为固定项，再点一次取消',
                  onClick: () => chooseFixed(motion.id),
                }, motion.label)),
                h('span', { style: styles.label }, fixedSel === null ? '未选' : '一条'),
              ),
              h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 } },
                h('span', { style: styles.label }, '候选'),
                motions.map((motion) => h('button', {
                  key: 'p-' + motion.id,
                  style: styles.btn(picked.includes(motion.id) ? 'pri' : undefined),
                  disabled: busy,
                  title: '选进候选池，运行时从这里随机挑一条',
                  onClick: () => togglePool(motion.id),
                  onDoubleClick: () => act('start', { combo: [motion.id] }),
                }, motion.label)),
                h('span', { style: styles.label }, '已选 ' + picked.length + ' 条'),
              ),
            )
            : h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 } },
              motions.map((motion) => h('button', {
                key: motion.id,
                style: styles.btn(picked.includes(motion.id) ? 'pri' : undefined),
                disabled: busy,
                title: '单击选中，双击直接运行这一条',
                onClick: () => togglePick(motion.id),
                onDoubleClick: () => act('start', { combo: [motion.id] }),
              }, motion.label)),
            ),

          h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 } },
            mode === 'fixed'
              ? h('button', {
                style: styles.btn('pri'),
                disabled: busy || (fixedSel === null && picked.length === 0),
                onClick: () => act('start', {
                  fixedPlusRandom: true,
                  fixed: fixedSel === null ? [] : [fixedSel],
                  pool: picked,
                }),
              }, '▶ 固定＋随机')
              : h('button', {
                style: styles.btn('pri'),
                disabled: busy,
                onClick: () => act('start', { random: true }),
              }, '🎲 随机两个'),
            mode === 'fixed'
              ? h('button', {
                style: styles.btn(),
                disabled: busy || fixedSel === null,
                onClick: () => act('start', { fixedOnly: true, fixed: [fixedSel], pool: picked }),
              }, '▶ 只跑固定')
              : h('button', {
                style: styles.btn(),
                disabled: busy || picked.length === 0,
                onClick: () => act('start', { combo: picked }),
              }, '▶ 只跑所选'),
            h('button', {
              style: styles.btn(),
              disabled: busy || picked.length === 0,
              onClick: () => act('favorites', { combo: picked }),
            }, '＋ 放进池子'),
            h('span', { style: styles.label }, mode === 'fixed' ? '最多选 3 条' : '可选 1–3 条'),
          ),

          (status?.favorites?.length ?? 0) > 0
            ? h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 } },
              h('span', { style: styles.label }, '偏好池'),
              status.favorites.map((fav) => h('div', { key: fav.id, style: { display: 'flex', alignItems: 'center', gap: 2 } },
                h('button', {
                  style: styles.btn(status?.favoriteId === fav.id ? 'pri' : undefined),
                  disabled: busy,
                  onClick: () => act('favorites', { use: fav.id }),
                }, fav.name),
                h('button', {
                  style: { ...styles.btn(), padding: '3px 6px', fontSize: 11 },
                  disabled: busy,
                  title: '从池子移除',
                  onClick: () => act('favorites', { delete: fav.id }),
                }, '×'),
              )),
              h('span', { style: { flex: 1 } }),
              h('button', {
                style: { ...styles.btn(), padding: '3px 9px', fontSize: 11.5 },
                disabled: busy,
                onClick: () => act('favorites', { clear: true }),
              }, '清空'),
            )
            : h('div', { style: { ...styles.label, marginTop: 8 } },
              '偏好池空着：选几条轨迹后点「放进池子」，之后「随机两个」只会在池子里抽。'),

          h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 } },
            h('span', { style: styles.label }, '速度'),
            h('button', {
              style: { ...styles.btn(), padding: '3px 10px' },
              disabled: busy || (status?.gear ?? 0) <= 0,
              onClick: () => act('gear', { delta: -1 }),
            }, '−'),
            h('b', { style: { minWidth: 54, textAlign: 'center' } }, (status?.gearRate ?? 1) + '×'),
            h('button', {
              style: { ...styles.btn(), padding: '3px 10px' },
              disabled: busy || (status?.gear ?? 0) >= ((status?.gears?.length ?? 4) - 1),
              onClick: () => act('gear', { delta: 1 }),
            }, '+'),
            h('span', { style: { ...styles.label, marginLeft: 4 } }, '第' + ((status?.gear ?? 0) + 1) + ' / ' + (status?.gears?.length ?? 4) + ' 档'),
            h('button', {
              style: { ...styles.btn(), marginLeft: 8 },
              disabled: busy,
              onClick: () => act('gear', { gear: (status?.gears?.length ?? 4) - 1 }),
            }, '临界加速'),
          ),

          h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 } },
            (status?.gears ?? [1, 1.6, 2.5, 4]).map((rate, index) => h('button', {
              key: String(index),
              style: { ...styles.btn((status?.gear ?? 0) === index ? 'pri' : undefined), padding: '3px 9px' },
              disabled: busy,
              onClick: () => act('gear', { gear: index }),
            }, rate + '×')),
          ),

          h('div', {
            style: {
              display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
              marginTop: 16, paddingTop: 12, borderTop: '1px solid #f4dbe7',
            },
          },
          h('span', { style: { ...styles.label, fontSize: 12.5, fontWeight: 600 } }, '手动控轴'),
          h('span', { style: styles.label }, '拖动即接管，关键词运动暂停'),
          ),

          h('div', { style: { marginTop: 10, display: 'grid', gap: 8 } },
            AXIS_INFO.map((info) => h('div', {
              key: info.id,
              style: { display: 'grid', gridTemplateColumns: '74px 1fr 62px 58px', gap: 8, alignItems: 'center' },
            },
            h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 5 } },
              h('span', { style: { fontSize: 12.5 } }, info.name),
              h('span', { style: { ...styles.label, fontSize: 10.5, opacity: 0.75 } }, info.id),
            ),
            h('input', {
              type: 'range',
              className: 'b2-range',
              min: 0,
              max: 9999,
              step: 50,
              value: man[info.id] ?? 5000,
              disabled: !connected,
              onChange: (event) => sendManual(info.id, Number(event.target.value)),
              style: {
                width: '100%',
                cursor: connected ? 'pointer' : 'not-allowed',
                background: (() => {
                  const pct = Math.max(0, Math.min(100, ((man[info.id] ?? 5000) / 9999) * 100))
                  const fill = connected ? '#ff6fa5' : '#e8cbd9'
                  return 'linear-gradient(to right,' + fill + ' 0%,' + fill + ' ' + pct + '%,#f9dfeb ' + pct + '%,#f9dfeb 100%)'
                })(),
              },
            }),
            h('div', {
              style: {
                fontSize: 11.5, textAlign: 'right', fontVariantNumeric: 'tabular-nums',
                color: (man[info.id] ?? 5000) === 5000 ? '#a06b81' : '#c2185b',
              },
            }, String(man[info.id] ?? 5000)),
            h('div', { style: { display: 'flex', gap: 4 } },
              h('button', {
                style: { ...styles.btn(), padding: '2px 7px', fontSize: 11.5 },
                disabled: !connected || (man[info.id] ?? 5000) <= 0,
                onClick: () => nudge(info.id, -100),
              }, '−'),
              h('button', {
                style: { ...styles.btn(), padding: '2px 7px', fontSize: 11.5 },
                disabled: !connected || (man[info.id] ?? 5000) >= 9999,
                onClick: () => nudge(info.id, 100),
              }, '+'),
            ))),
          ),

          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 } },
            h('button', { style: styles.btn('pri'), disabled: busy, onClick: () => act('start', { random: true }) }, '🎲 随机两个'),
            h('button', { style: styles.btn(), disabled: busy, onClick: () => act('start', {}) }, '▶ 运行'),
            h('button', { style: styles.btn('danger'), disabled: busy, onClick: () => act('stop', {}) }, '■ 停 + 回中'),
          ),

          h('div', { style: styles.hint },
            '0–9999，中位 5000。拖动滑块会暂停关键词运动并接管六轴；说"停"或点上面的按钮可回到关键词模式。',
          ),
          )),
        ),

        h('div', { style: styles.card },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
            h('b', null, '角色扮演预设'),
            rpEnabled
              ? h('span', {
                style: {
                  ...styles.label, color: '#c2185b', border: '1px solid #f8b4c9',
                  background: '#fff0f6', padding: '1px 7px', borderRadius: 5,
                },
              }, '已启用')
              : null,
            h('span', { style: { flex: 1 } }),
            h('button', {
              style: styles.btn('pri'), disabled: busy,
              onClick: () => saveRoleplay(true),
            }, '保存并启用'),
            rpEnabled
              ? h('button', { style: styles.btn(), disabled: busy, onClick: () => saveRoleplay(false) }, '停用')
              : null,
            foldBtn('roleplay'),
          ),

          foldBody('roleplay', h('div', null,
          h('div', { style: { ...styles.label, marginTop: 10 } }, '预设名称'),
          h('input', {
            value: rpName,
            onChange: (event) => setRpName(event.target.value),
            placeholder: '角色扮演',
            style: { ...styles.input, width: '100%', marginTop: 5, flex: 'none' },
          }),
          h('div', { style: { ...styles.label, marginTop: 10 } }, '角色提示词'),
          h('textarea', {
            value: rpPrompt,
            onChange: (event) => setRpPrompt(event.target.value),
            placeholder: '例如：你是一位住在森林里的精灵向导，说话温柔，喜欢用比喻……',
            style: { ...styles.area, minHeight: 150, marginTop: 5 },
          }),
          h('div', { style: styles.hint },
            rpMsg !== '' ? rpMsg : '',
            rpMsg !== '' ? h('br') : null,
            '保存后会注册成一个 AI 预设。新建会话时选它，AI 开场就带着这段提示词；改完提示词再点一次「保存并启用」立刻覆盖。',
          ),
          )),
        ),

        h('div', { style: styles.card },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
            h('b', null, '关键词设置'),
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
              kwSaved !== '' ? h('span', { style: styles.label }, kwSaved) : null,
              h('button', { style: styles.btn('pri'), onClick: saveKeywords, disabled: busy }, '保存'),
              foldBtn('keywords'),
            ),
          ),
          foldBody('keywords', h('div', null,
          h('div', { style: { marginTop: 10 } },
            h('div', { style: styles.label }, '开始（命中后随机抽两个动作）'),
            h('textarea', {
              value: kwStart,
              onChange: (event) => setKwStart(event.target.value),
              style: styles.area,
              placeholder: '多个词用 / 分隔',
            }),
          ),
          h('div', { style: { marginTop: 10 } },
            h('div', { style: styles.label }, '停（急停 + 回中）'),
            h('textarea', {
              value: kwStop,
              onChange: (event) => setKwStop(event.target.value),
              style: styles.area,
              placeholder: '多个词用 / 分隔',
            }),
          ),
          h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 } },
            h('div', null,
              h('div', { style: styles.label }, '加速（升一档）'),
              h('textarea', {
                value: kwFaster,
                onChange: (event) => setKwFaster(event.target.value),
                style: styles.area,
                placeholder: '多个词用 / 分隔',
              }),
            ),
            h('div', null,
              h('div', { style: styles.label }, '减速（降一档）'),
              h('textarea', {
                value: kwSlower,
                onChange: (event) => setKwSlower(event.target.value),
                style: styles.area,
                placeholder: '多个词用 / 分隔',
              }),
            ),
          ),
          h('div', { style: { marginTop: 10 } },
            h('div', { style: styles.label }, '临界加速（无视当前档位，直接拉满到 ' + ((status?.gears ?? [1, 1.6, 2.5, 4]).slice(-1)[0]) + '×）'),
            h('textarea', {
              value: kwMax,
              onChange: (event) => setKwMax(event.target.value),
              style: styles.area,
              placeholder: '留空则不响应',
            }),
          ),
          h('div', { style: { marginTop: 10 } },
            h('div', { style: styles.label }, '查状态（说一次，回复末尾弹一次状态小字）'),
            h('textarea', {
              value: kwStatus,
              onChange: (event) => setKwStatus(event.target.value),
              style: styles.area,
              placeholder: '留空则不响应',
            }),
          ),
          h('div', { style: { marginTop: 10 } },
            h('div', { style: styles.label }, '换模式（随机换成另外两个动作）'),
            h('textarea', {
              value: kwSwitch,
              onChange: (event) => setKwSwitch(event.target.value),
              style: styles.area,
              placeholder: '多个词用 / 分隔',
            }),
          ),
          h('div', { style: styles.hint },
            '只用 / 分隔（换行也可以）；逗号和空格都算词里的内容。保存后立刻生效。',
          ),
          )),
        ),

        h('div', { style: styles.hint },
          '① 插件会一直占着 COM4；这时 OSR6 轨迹面板里的"连接"会失败，属于正常。',
          h('br'),
          '② 说"停"是急停 + 各轴回 5000 中位，但保持连接，所以随时能再说关键词启动。',
          h('br'),
          '③ 未连接（没开机 / 点了断开 / 拔线）时，所有关键词一律忽略；待机时只认"开始"和"停"。',
        ),

        h('div', {
          style: {
            marginTop: 16, paddingTop: 10, borderTop: '1px solid #f4dbe7',
            textAlign: 'center', color: '#c99ab0', fontSize: 11.5, letterSpacing: 0.4,
          },
        }, 'B站UP红眼果蝇ProMax制作'),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'body2-panel',
          order: 47,
          label: '外接躯体 2.0',
        }, PanelIcon))
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'body2-panel' }, Panel))
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail',
          id: 'body2-status-note',
          order: 30,
        }, StatusNote))
      },
    }
  },
})
