// shared by community and admin: requests, toast, dialog, slider captcha, helpers
(function (W) {
  'use strict';
  const D = document;

  function h(tag, attrs, ...kids) {
    const el = D.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of kids.flat(3)) {
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(typeof c === 'object' ? c : D.createTextNode(String(c)));
    }
    return el;
  }

  // append children, skipping null/undefined/false; native append writes null as the text "null"
  function put(el, ...kids) {
    for (const c of kids.flat(3)) {
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(typeof c === 'object' ? c : D.createTextNode(String(c)));
    }
    return el;
  }

  // clear then fill, same null skipping
  function fill(el, ...kids) {
    while (el.firstChild) el.removeChild(el.firstChild);
    return put(el, ...kids);
  }

  const ICONS = {
    heart: 'M12 20.5s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z',
    comment: 'M20 12.5a7.5 7.5 0 0 1-11 6.6L4.5 20l1-4A7.5 7.5 0 1 1 20 12.5z',
    star: 'M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z',
    translate: 'M4 5.5h9M8.5 4v1.5M6 5.5c.6 3 2.6 5.6 5.5 7M11 5.5c-.7 3.3-3.2 6.2-6.5 7.8M13 20l3.5-8.5L20 20M14.2 17.2h4.6',
    image: 'M4.5 5.5h15v13h-15zM4.5 15.5l4-4 3.5 3.5 2.5-2.5 5 5M15.5 9.5h.01',
    close: 'M6 6l12 12M18 6L6 18',
    back: 'M14.5 5.5L8 12l6.5 6.5',
    bell: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5zM10 20.5a2 2 0 0 0 4 0',
    mail: 'M4 6.5h16v11H4zM4.5 7l7.5 6 7.5-6',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0',
    home: 'M4.5 10.5L12 4.5l7.5 6V19.5h-5v-5h-5v5h-5z',
    more: 'M6 12h.01M12 12h.01M18 12h.01',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7',
    send: 'M4.5 12L20 4.5 16 20l-4-6.5zM12 13.5L20 4.5',
    plus: 'M12 5v14M5 12h14',
    reply: 'M10 7L5 12l5 5M5.5 12H14a5 5 0 0 1 5 5v1',
    refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    edit: 'M4.5 19.5l1-4L15.5 5.5l3 3-10 10zM13.5 7.5l3 3',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
    phone: 'M8 3.5h8v17H8zM11 17.5h2',
    logout: 'M14 4.5h5v15h-5M10 8l-4 4 4 4M6 12h9',
    users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 19.5a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 13.5a6.5 6.5 0 0 1 3.5 6',
    doc: 'M6.5 3.5h7l4 4v13h-11zM13.5 3.5v4h4M9 12h6M9 15.5h6',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2.1-1.2L14 3.5h-4l-.5 2.1a7 7 0 0 0-2.1 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2.1 1.2l.5 2.1h4l.5-2.1a7 7 0 0 0 2.1-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z',
    menu: 'M4 7h16M4 12h16M4 17h16',
    pad: 'M7.5 7.5h9a4.5 4.5 0 0 1 4.4 5.4l-.9 4.3a2.3 2.3 0 0 1-3.9 1.1L14 16h-4l-2.1 2.3a2.3 2.3 0 0 1-3.9-1.1l-.9-4.3a4.5 4.5 0 0 1 4.4-5.4zM8 10.5v3M6.5 12h3M15.5 11h.01M17.5 13h.01',
    grid: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z',
    slide: 'M8 7l5 5-5 5M13 7l5 5-5 5',
    flag: 'M6 20.5v-16M6 5h11.5L15 8.5l2.5 3.5H6',
    block: 'M12 19.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM6.7 6.7l10.6 10.6',
    gun: 'M4.5 8h13v3.5h-13zM17.5 9.5h4M4.5 8.5L2 9v5l2.5-2.5M7.5 11.5L6.5 17H9l1-5.5M12 11.5l1 5h2.5l-1-5M8.5 8V6h5v2',
    sliders: 'M5 7h14M5 12h14M5 17h14M9 8.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM15 13.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM8 18.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
    next: 'M9.5 5.5L16 12l-6.5 6.5',
    eye: 'M2.8 12c2.2-4.2 5.4-6.2 9.2-6.2s7 2 9.2 6.2c-2.2 4.2-5.4 6.2-9.2 6.2S5 16.2 2.8 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z',
    bili: 'M5 8h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 8zM8 4.5L10.5 8M16 4.5L13.5 8M8.5 12.5v1.5M15.5 12.5v1.5',
    smile: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM8.5 14a4.2 4.2 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
    coin: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 7.5v9M14.8 9.4c-.5-.8-1.5-1.2-2.8-1.2-1.6 0-2.7.8-2.7 1.9 0 2.6 5.6 1.3 5.6 4 0 1.1-1.2 1.9-2.9 1.9-1.4 0-2.4-.5-2.9-1.3',
    calendar: 'M5 6.5h14v13H5zM5 10.5h14M9 4.5v3M15 4.5v3M9.5 14.5l1.8 1.8 3.4-3.4',
    bag: 'M5.5 8.5h13l-1 11h-11zM9 8.5V7a3 3 0 0 1 6 0v1.5',
    info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5.5M12 7.8h.01',
    clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
    bolt: 'M13 3.5L5.5 13.5h6l-1 7 7.5-10h-6z',
    copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    bug: 'M8.5 8.5a3.5 3.5 0 0 1 7 0M7 10h10v4.5a5 5 0 0 1-10 0zM12 10v9.5M4 12.5h3M17 12.5h3M4.5 18l3-1.5M19.5 18l-3-1.5M5 7l2.5 2M19 7l-2.5 2'
  };
  function icon(name, cls) {
    const svg = D.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    const p = D.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ICONS[name] || '');
    svg.appendChild(p);
    return svg;
  }

  // ---------- Toast ----------
  let toastHost = null, toastEl = null, toastTimer = 0;
  function toast(msg, kind) {
    if (!toastHost) { toastHost = h('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' }); D.body.appendChild(toastHost); }
    clearTimeout(toastTimer);
    if (toastEl) toastEl.remove();
    const el = h('div', { class: 'toast' + (kind ? ' ' + kind : '') }, h('i'), h('span', { text: msg }));
    toastHost.appendChild(el);
    toastEl = el;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    toastTimer = setTimeout(() => {
      el.classList.add('hide');
      setTimeout(() => { if (toastEl === el) { el.remove(); toastEl = null; } }, 170);
    }, Math.min(4200, 1800 + String(msg).length * 45));
  }

  // ---------- dialog ----------
  function modal(build, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const scrim = h('div', { class: 'scrim' });
      const box = h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true' });
      const wrap = h('div', { class: 'dialog-wrap' }, box);
      let done = false;
      const close = (v) => {
        if (done) return;
        done = true;
        box.classList.add('leave');
        scrim.classList.remove('show');
        D.removeEventListener('keydown', onKey);
        setTimeout(() => { scrim.remove(); wrap.remove(); }, 160);
        resolve(v);
      };
      const onKey = (e) => { if (e.key === 'Escape' && opts.dismiss !== false) close(null); };
      build(box, close);
      if (opts.dismiss !== false) { scrim.addEventListener('click', () => close(null)); wrap.addEventListener('click', (e) => { if (e.target === wrap) close(null); }); }
      D.addEventListener('keydown', onKey);
      put(D.body, scrim, wrap);
      requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add('show'); box.classList.add('show'); }));
    });
  }

  function confirmBox(title, text, okText, danger) {
    return modal((box, close) => {
      put(box, 
        h('h3', { text: title }),
        text ? h('p', { text: text }) : null,
        h('div', { class: 'actions' },
          h('button', { class: 'btn ghost', text: T('取消'), onclick: () => close(false) }),
          h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), text: okText || T('确定'), onclick: () => close(true) }))
      );
    }, { dismiss: !danger }).then((v) => !!v);
  }

  // ---------- slider captcha ----------
  function captcha(api) {
    return modal((box, close) => {
      const stage = h('div', { class: 'cap-stage' });
      const bar = h('div', { class: 'cap-fill' });
      const thumb = h('div', { class: 'cap-thumb' }, icon('slide'));
      const label = h('span', { text: T('拖动滑块完成拼图') });
      const track = h('div', { class: 'cap-track' }, bar, label, thumb);
      const wrap = h('div', { class: 'cap' }, stage, track,
        h('div', { class: 'cap-tools' }, h('span', { text: T('安全验证') }),
          h('button', { class: 'iconbtn', 'aria-label': T('换一张'), onclick: () => load() }, icon('refresh'))));
      put(box, h('h3', { text: T('请完成验证') }), wrap);
      let data = null, piece = null, startX = 0, x = 0, dragging = false, t0 = 0, trackPts = [], busy = false;
      const maxX = 300 - 44;
      const set = (v) => {
        x = Math.max(0, Math.min(maxX, v));
        thumb.style.transform = 'translateX(' + x + 'px)';
        bar.style.width = (x + 44) + 'px';
        if (piece) piece.style.transform = 'translateX(' + (x * (300 - 48) / maxX) + 'px)';
      };
      async function load() {
        if (busy) return;
        wrap.classList.remove('fail', 'done');
        set(0);
        fill(stage, h('div', { class: 'skeleton', style: { width: '300px', height: '160px' } }));
        try {
          data = await api('POST', '/captcha');
          piece = h('img', { class: 'cap-piece', src: data.piece, alt: '', draggable: 'false', style: { top: data.y + 'px' } });
          fill(stage, h('img', { class: 'cap-bg', src: data.bg, alt: '', draggable: 'false' }), piece);
        } catch (e) { toast(e.message, 'err'); close(null); }
      }
      const down = (e) => {
        if (busy || !data) return;
        dragging = true; startX = e.clientX - x; t0 = performance.now(); trackPts = [[0, 0]];
        thumb.setPointerCapture(e.pointerId);
        label.style.opacity = '0';
      };
      const move = (e) => {
        if (!dragging) return;
        set(e.clientX - startX);
        trackPts.push([Math.round(performance.now() - t0), Math.round(x)]);
      };
      const up = async () => {
        if (!dragging) return;
        dragging = false;
        busy = true;
        const px = x * (300 - 48) / maxX;
        try {
          const r = await api('POST', '/captcha/verify', { id: data.id, x: px.toFixed(1), track: trackPts.slice(-200) });
          wrap.classList.add('done');
          setTimeout(() => close(r.ticket), 260);
        } catch (e) {
          wrap.classList.add('fail');
          toast(e.message, 'err');
          busy = false;
          setTimeout(load, 600);
        }
      };
      thumb.addEventListener('pointerdown', down);
      thumb.addEventListener('pointermove', move);
      thumb.addEventListener('pointerup', up);
      thumb.addEventListener('pointercancel', up);
      load();
    });
  }

  // ---------- strings ----------
  // language lives only in localStorage. ?lang= in the URL is just the first-visit default and is stripped after reading,
  // otherwise a refresh would override the language picked in settings
  const LANG = (function () {
    try {
      const u = new URL(location.href);
      const q = u.searchParams.get('lang');
      if (q === 'en' || q === 'zh') {
        if (!localStorage.getItem('wzm_lang')) localStorage.setItem('wzm_lang', q);
        u.searchParams.delete('lang');
        history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash);
      }
      const s = localStorage.getItem('wzm_lang');
      if (s === 'en' || s === 'zh') return s;
    } catch (_) {}
    return /^zh/i.test(navigator.language || 'zh') ? 'zh' : 'en';
  })();
  const DICT = {};
  function T(s, ...args) {
    let out = LANG === 'en' && DICT[s] ? DICT[s] : s;
    args.forEach((a, i) => { out = out.replace('{' + (i + 1) + '}', a); });
    return out;
  }

  function ago(ts) {
    const d = Math.floor(Date.now() / 1000) - ts;
    if (d < 60) return T('刚刚');
    if (d < 3600) return T('{1} 分钟前', Math.floor(d / 60));
    if (d < 86400) return T('{1} 小时前', Math.floor(d / 3600));
    if (d < 86400 * 7) return T('{1} 天前', Math.floor(d / 86400));
    return fullTime(ts, true);
  }
  function fullTime(ts, dateOnly) {
    const t = new Date(ts * 1000), p = (n) => String(n).padStart(2, '0');
    const date = (t.getFullYear() === new Date().getFullYear() ? '' : t.getFullYear() + '-') + p(t.getMonth() + 1) + '-' + p(t.getDate());
    return dateOnly ? date : date + ' ' + p(t.getHours()) + ':' + p(t.getMinutes());
  }
  function num(n) {
    if (n < 1000) return String(n);
    if (n < 10000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return (n / 10000).toFixed(1).replace(/\.0$/, '') + (LANG === 'en' ? '0k' : '万');
  }
  function bytes(n) {
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }

  function avatar(user, size) {
    const s = size || 40;
    const el = h('span', { class: 'avatar', style: { width: s + 'px', height: s + 'px', fontSize: Math.round(s * 0.38) + 'px' } });
    if (user && user.avatar) el.appendChild(h('img', { src: user.avatar, alt: '', loading: 'lazy', decoding: 'async', width: s, height: s }));
    else el.textContent = user && user.nickname ? Array.from(user.nickname)[0].toUpperCase() : '?';
    return el;
  }

  function client(base, tokenKey) {
    return async function api(method, path, body, opts) {
      opts = opts || {};
      const headers = { Accept: 'application/json' };
      const tok = localStorage.getItem(tokenKey);
      if (tok) headers.Authorization = 'Bearer ' + tok;
      let payload;
      if (body instanceof FormData) payload = body;
      else if (body !== undefined && method !== 'GET') { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
      let url = base + path;
      if (method === 'GET' && body) {
        const qs = new URLSearchParams();
        for (const k in body) if (body[k] !== undefined && body[k] !== null && body[k] !== '') qs.set(k, body[k]);
        const s = qs.toString();
        if (s) url += (url.includes('?') ? '&' : '?') + s;
      }
      let res, data;
      try {
        res = await fetch(url, { method, headers, body: payload, credentials: 'omit', signal: opts.signal });
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        throw Object.assign(new Error(T('网络不太好，检查一下再试')), { code: 'network' });
      }
      try { data = await res.json(); } catch (_) { data = null; }
      if (!data || !data.ok) {
        const err = new Error(data && data.msg ? T(data.msg) : res.status === 413 ? T('文件太大，服务器没有收下') : res.status === 444 || res.status === 403 ? T('请求被防火墙拦截了') : T('服务器开小差了，稍后再试'));
        err.code = data && data.code || 'http_' + res.status;
        err.status = res.status;
        if (res.status === 401 && tok) localStorage.removeItem(tokenKey);
        throw err;
      }
      return data.data;
    };
  }

  // double-tap guard: a button can't fire again until its request returns
  async function busy(btn, fn) {
    if (btn.classList.contains('busy')) return;
    btn.classList.add('busy');
    try { return await fn(); } finally { btn.classList.remove('busy'); }
  }

  W.WZM = { h, put, fill, icon, toast, modal, confirmBox, captcha, T, DICT, LANG, ago, fullTime, num, bytes, avatar, client, busy };
})(window);
