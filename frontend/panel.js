  const TOKEN_KEY = 'qq-group-admin.panel-token'
  let token = ''
  const params = new URLSearchParams(location.search)
  if (params.get('token')) {
    token = params.get('token')
    localStorage.setItem(TOKEN_KEY, token)
    location.replace(location.pathname)
  } else {
    token = localStorage.getItem(TOKEN_KEY) || ''
  }

  const $ = (sel) => document.querySelector(sel)
  const fields = [...document.querySelectorAll('[data-f]')]
  const val = (f) => fields.find((el) => el.dataset.f === f)

  function headers() {
    const h = { 'Content-Type': 'application/json' }
    if (token) h['x-panel-token'] = token
    return h
  }
  async function api(path, options) {
    const res = await fetch(path, { headers: headers(), ...options })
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
        $('#tokenBox').style.display = 'block'
        $('#tokenInput').focus()
        return
      }
      if (res.code !== 200) {
        $('#tokenBox').style.display = 'block'
        $('#tokenInput').parentElement.querySelector('label').textContent = `加载失败：${res.message}`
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

  $('#tokenBtn').addEventListener('click', () => {
    token = $('#tokenInput').value.trim()
    localStorage.setItem(TOKEN_KEY, token)
    boot()
  })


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
        setMsg(false, '口令不对，请刷新页面重新输入')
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
