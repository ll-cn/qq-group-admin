  const $ = (sel) => document.querySelector(sel)
  const fields = [...document.querySelectorAll('[data-f]')]
  const val = (f) => fields.find((el) => el.dataset.f === f)

  function headers() {
    return { 'Content-Type': 'application/json' }
  }
  async function api(path, options) {
    const res = await fetch(path, { headers: headers(), ...options })
    if (res.status === 401) return { code: 401, message: '请返回框架控制台重新登录' }
    if (res.status === 403) return { code: 403, message: '当前账号无权执行此操作' }
    const json = await res.json().catch(() => ({ code: res.status, message: '响应解析失败' }))
    return { status: res.status, ...json }
  }

  function fill(config) {
    for (const el of fields) {
      const keys = el.dataset.f.split('.')
      let v = config
      for (const k of keys) v = v?.[k]
      if (el.dataset.list) {
        el.checked = Array.isArray(v) && v.includes(el.dataset.list)
      } else if (el.type === 'checkbox') {
        el.checked = v !== false
      } else {
        el.value = v === undefined || v === null ? '' : Array.isArray(v) ? v.join('\n') : String(v)
      }
    }
  }

  function collect() {
    const body = {}
    const lists = {}
    for (const el of fields) {
      const keys = el.dataset.f.split('.')
      if (el.dataset.list) {
        lists[el.dataset.f] = lists[el.dataset.f] || []
        if (el.checked) lists[el.dataset.f].push(el.dataset.list)
        continue
      }
      let cur = body
      for (let i = 0; i < keys.length - 1; i += 1) cur = cur[keys[i]] ??= {}
      cur[keys[keys.length - 1]] = el.type === 'checkbox' ? el.checked : el.value
    }
    for (const [path, list] of Object.entries(lists)) {
      const keys = path.split('.')
      let cur = body
      for (let i = 0; i < keys.length - 1; i += 1) cur = cur[keys[i]] ??= {}
      cur[keys[keys.length - 1]] = list
    }
    return body
  }

  function setMsg(ok, text) {
    const el = $('#msg')
    el.textContent = text
    el.className = ok ? 'ok' : 'err'
  }

  async function boot() {
    let data = null
    try {
      const res = await api('./api/status')
      if (res.status === 401 || res.code === 401) {
        $('#stat').textContent = '请返回框架控制台重新登录'
        return
      }
      if (res.code !== 200) {
        $('#stat').textContent = `加载失败：${res.message}`
        return
      }
      data = res.data
    } catch (err) {
      $('#panel').style.display = 'block'
      setMsg(false, `接口连不上（${err.message}）。确认机器人正在运行、端口是 serverPort（默认 18110）`)
      return
    }
    $('#panel').style.display = 'block'
    $('#ver').textContent = `v${data.version} · ${data.plugin}`
    $('#stat').innerHTML = `已配置群 <b>${data.groups}</b> 个 · 已记昵称 <b>${data.nicknames}</b> 条 · 验证中 <b>${data.verifying ?? 0}</b> 人`
    const cfg = await api('./api/config')
    if (cfg.code === 200) fill(cfg.data.config)
    else setMsg(false, `配置读取失败：${cfg.message}`)
    loadDenied()
  }

  $('#save').addEventListener('click', async (event) => {
    const btn = event.target
    btn.disabled = true
    setMsg(true, '保存中…')
    try {
      const res = await api('./api/config', { method: 'POST', body: JSON.stringify(collect()) })
      if (res.code === 200) {
        fill(res.data.config)
        setMsg(true, res.message)
      } else if (res.status === 401 || res.code === 401) {
        setMsg(false, '请返回框架控制台重新登录')
      } else {
        setMsg(false, `保存失败：${res.message}`)
      }
    } catch (err) {
      setMsg(false, `保存失败：${err.message}`)
    } finally {
      btn.disabled = false
    }
  })

  boot()
