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

  let baseline
  function preview() {
    const number = (name, fallback, min, max) => Math.max(min, Math.min(max, Number(val('verify.' + name).value) || fallback))
    const symbols = { lower: 'abcdefghijkm', upper: 'ABCDEFGHJKLM', digit: '1234567890', cn: '天地玄黄宇宙洪荒日月盈昃' }
    const sets = fields.filter(el => el.dataset.f === 'verify.choiceSets' && el.checked).map(el => symbols[el.dataset.list])
    const choices = Array.from({ length: number('choiceCount', 9, 4, 12) }, (_, i) => {
      const pool = sets[i % sets.length] || symbols.lower
      return pool[Math.floor(i / (sets.length || 1)) % pool.length]
    })
    const values = { user: '新成员', group: '示例群', time: number('timeout', 300, 30, 3600), answer: choices.slice(0, number('choiceTargets', 2, 1, 3)).join('、'), title: '入群验证' }
    $('#sample p').textContent = (val('verify.choicePrompt').value || '请在 {time} 秒内依次选择 {answer}').replace(/[{](user|group|time|answer|title)[}]/g, (_, key) => values[key])
    $('#sample div').replaceChildren(...choices.map(text => {
      const item = document.createElement('span')
      item.textContent = text
      return item
    }))
  }

  function fill(config) {
    baseline = config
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
    preview()
    $('#discard').disabled = true
  }

  $('#panel').addEventListener('input', () => {
    if (!baseline) return
    $('#discard').disabled = false
    setMsg(true, '有未保存的修改')
    preview()
  })
  $('#discard').addEventListener('click', () => {
    fill(baseline)
    setMsg(true, '已恢复上次保存的配置')
  })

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
    if (cfg.code === 200) {
      fill(cfg.data.config)
      $('#save').disabled = false
    }
    else setMsg(false, `配置读取失败：${cfg.message}`)
  }

  $('#save').addEventListener('click', async (event) => {
    const btn = event.target
    const invalid = fields.find(el => !el.checkValidity())
    if (invalid) return invalid.reportValidity()
    btn.disabled = true
    const disabled = fields.map(el => el.disabled)
    fields.forEach(el => { el.disabled = true })
    $('#discard').disabled = true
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
      fields.forEach((el, index) => { el.disabled = disabled[index] })
      btn.disabled = false
      $('#discard').disabled = $('#msg').className !== 'err'
    }
  })

  $('#save').disabled = true
  boot().catch(err => setMsg(false, '配置读取失败，请刷新重试：' + err.message))

{
  const links = Array.from(document.querySelectorAll('.desk-nav a'))
  const sections = links.map(link => document.getElementById(link.hash.slice(1)))
  function syncNavigation() {
    const top = window.innerWidth <= 800 ? 70 : 36
    let index = 0
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= top) index = i
    })
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      const selected = links.findIndex(link => link.hash === location.hash)
      index = selected >= 0 && sections[selected].getBoundingClientRect().top >= 0 ? selected : links.length - 1
    }
    links.forEach((link, i) => {
      if (i !== index) link.removeAttribute('aria-current')
      else if (!link.hasAttribute('aria-current')) {
        link.setAttribute('aria-current', 'location')
        const nav = link.parentElement
        if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = link.offsetLeft - 12
      }
    })
  }
  window.addEventListener('scroll', syncNavigation, { passive: true })
  window.addEventListener('hashchange', syncNavigation)
  window.addEventListener('resize', syncNavigation)
  window.addEventListener('load', syncNavigation)
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(syncNavigation).observe(document.body)
}
