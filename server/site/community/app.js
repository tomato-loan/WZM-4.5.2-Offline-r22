(function () {
  'use strict';
  const { h, put, fill, icon, toast, modal, confirmBox, captcha, T, ago, fullTime, num, avatar, client, busy } = WZM;
  const api = client('/api/v1', 'wzm_token');
  const stage = document.getElementById('stage');
  const rail = document.getElementById('rail');

  // inside the game the panel injects WzmBridge: device credentials, close community
  const bridge = window.WzmBridge || null;
  let device = null;
  try { device = bridge ? JSON.parse(bridge.device()) : null; } catch (_) { device = null; }
  const inGame = !!bridge;

  const S = { me: null, unread: 0, cache: {} };

  // ---------- common ----------
  function nameLine(u, extra) {
    return h('div', { class: 'name' }, h('b', { text: u.nickname }), u.id && u.lv ? lvBadge(u.lv) : null, u.dev ? h('span', { class: 'badge-dev', text: T('开发者') }) : null, extra || null);
  }
  function lvBadge(lv) {
    lv = Math.max(1, Math.min(10, lv | 0));
    return h('span', { class: 'lv lv' + lv, text: 'Lv' + lv, title: T('等级 {1}', lv) });
  }

  // ---------- stickers ----------
  // draw [s:id] in text as images; stickers alone are enlarged
  const STK_RE = /\[s:(\d{1,9})\]/g;
  const stkUrl = (id, thumb) => '/uploads/sticker/' + id + (thumb ? '_s' : '') + '.webp';
  function stickerImg(id, big) {
    const img = h('img', { class: 'stk' + (big ? ' big' : ''), src: stkUrl(id, !big), alt: T('[贴纸]'), loading: 'lazy', decoding: 'async', draggable: 'false' });
    img.addEventListener('error', () => img.replaceWith(h('span', { class: 'stk-gone', text: T('[贴纸已下架]') })), { once: true });
    return img;
  }
  function richText(el, text) {
    fill(el);
    text = text || '';
    STK_RE.lastIndex = 0;
    const has = STK_RE.test(text);
    const only = has && !text.replace(STK_RE, '').trim() && (text.match(STK_RE) || []).length <= 4;
    el.classList.toggle('stk-only', only);
    if (!has) { el.textContent = text; return el; }
    let last = 0;
    text.replace(STK_RE, (m, id, at) => {
      if (at > last && !only) el.appendChild(document.createTextNode(text.slice(last, at)));
      el.appendChild(stickerImg(+id, only));
      last = at + m.length;
      return m;
    });
    if (last < text.length && !only) el.appendChild(document.createTextNode(text.slice(last)));
    return el;
  }
  const plainText = (s) => (s || '').replace(STK_RE, T('[贴纸]'));
  function userLink(u, child) {
    return h('a', { href: u.id ? '#/user/' + u.id : '#/', onclick: (e) => e.stopPropagation() }, child);
  }
  function needLogin() {
    if (S.me) return true;
    toast(T('登录后才能操作'));
    go('#/login');
    return false;
  }
  function go(hash) {
    if (location.hash === hash) render(); else location.hash = hash;
  }
  function back() {
    if (history.length > 1 && S.navCount > 0) history.back(); else go('#/');
  }
  function topbar(title, opts) {
    opts = opts || {};
    return h('header', { class: 'topbar' },
      opts.back ? h('button', { class: 'iconbtn', 'aria-label': T('返回'), onclick: back }, icon('back')) : null,
      typeof title === 'string' ? h('h1', { text: title }) : title,
      opts.right || null,
      opts.back ? null : h('a', { class: 'iconbtn', href: '#/search', 'aria-label': T('搜索') }, icon('search')));
  }
  function closeCommunity() {
    try { bridge && bridge.close(); } catch (_) {}
  }
  function view(cls) {
    const v = h('section', { class: 'view' + (cls ? ' ' + cls : '') });
    let lifted = false;
    v.addEventListener('scroll', () => { if ((v.scrollTop > 4) !== lifted) v.classList.toggle('scrolled', lifted = !lifted); }, { passive: true });
    return v;
  }
  function mount(v) {
    for (const old of Array.from(stage.children)) {
      if (old === v) continue;
      if (old.dataset.keep) { old.hidden = true; continue; }
      old.remove();
    }
    if (v.parentNode !== stage) stage.appendChild(v);
    v.hidden = false;
  }
  function pager(list, load) {
    let next = null, loading = false, ended = false;
    const foot = h('div', { class: 'loadmore' });
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) more(); }, { rootMargin: '600px 0px' });
    async function more() {
      if (loading || ended) return;
      loading = true;
      fill(foot, h('div', { class: 'spinner' }));
      try {
        const r = await load(next);
        r.items.forEach((it) => list.appendChild(it.el));
        next = r.next;
        if (!r.next) { ended = true; io.disconnect(); foot.textContent = list.children.length ? T('没有更多了') : ''; }
        else foot.textContent = '';
        if (!list.children.length) fill(foot, h('div', { class: 'empty', text: r.empty || T('这里还空着') }));
      } catch (e) {
        fill(foot, h('button', { class: 'btn sm', text: T('加载失败，点我重试'), onclick: () => { loading = false; more(); } }));
        loading = false;
        return;
      }
      loading = false;
    }
    io.observe(foot);
    return { foot, more, reset() { next = null; ended = false; loading = false; fill(list); io.observe(foot); more(); } };
  }

  // ---------- images ----------
  function pics(images) {
    if (!images || !images.length) return null;
    const n = images.length;
    const cls = n === 1 ? 'n1' : n === 2 ? 'n2' : n === 4 ? 'n4' : n === 3 ? 'n3' : 'nm';
    return h('div', { class: 'pics ' + cls }, images.map((im, i) => {
      const img = h('img', { src: im.thumb, alt: '', loading: 'lazy', decoding: 'async', width: im.w, height: im.h, onload: (e) => e.target.classList.add('ok') });
      const style = n === 1 ? { aspectRatio: Math.max(0.6, Math.min(1.8, im.w / im.h)).toFixed(3) } : null;
      return h('div', { class: 'pic', style, onclick: (e) => { e.stopPropagation(); viewer(images, i); } }, img);
    }));
  }

  function viewer(images, start) {
    let i = start;
    const img = h('img', { alt: '' });
    const idx = h('div', { class: 'vidx' });
    const box = h('div', { class: 'viewer', role: 'dialog' }, img,
      h('button', { class: 'vbtn vclose', 'aria-label': T('关闭'), onclick: close }, icon('close')),
      images.length > 1 ? h('button', { class: 'vbtn vprev', onclick: (e) => { e.stopPropagation(); show(i - 1); } }, icon('back')) : null,
      images.length > 1 ? h('button', { class: 'vbtn vnext', onclick: (e) => { e.stopPropagation(); show(i + 1); } }, icon('back')) : null,
      idx);
    function show(n) {
      i = (n + images.length) % images.length;
      img.src = images[i].thumb;
      const full = new Image();
      full.onload = () => { if (img.dataset.i === String(i)) img.src = full.src; };
      img.dataset.i = String(i);
      full.src = images[i].url;
      idx.textContent = images.length > 1 ? (i + 1) + ' / ' + images.length : '';
    }
    function close() {
      box.classList.remove('show');
      document.removeEventListener('keydown', key);
      setTimeout(() => box.remove(), 200);
    }
    const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') show(i - 1); else if (e.key === 'ArrowRight') show(i + 1); };
    let sx = 0;
    box.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50 && images.length > 1) show(i + (dx < 0 ? 1 : -1)); }, { passive: true });
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    document.addEventListener('keydown', key);
    document.body.appendChild(box);
    show(start);
    requestAnimationFrame(() => box.classList.add('show'));
  }

  // shrink to 2048 on device before upload to save data; the server re-encodes to WebP anyway
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 600 * 1024) return file;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const s = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
      if (s === 1 && file.size < 2.5 * 1024 * 1024) return file;
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
      return blob && blob.size < file.size ? new File([blob], 'image.jpg', { type: 'image/jpeg' }) : file;
    } catch (_) { return file; }
  }
  function pickFiles(multiple) {
    return new Promise((resolve) => {
      const inp = h('input', { type: 'file', accept: 'image/*', multiple: multiple ? true : null, style: { display: 'none' } });
      inp.addEventListener('change', () => { resolve(Array.from(inp.files || [])); inp.remove(); });
      document.body.appendChild(inp);
      inp.click();
    });
  }
  async function upload(path, file) {
    const fd = new FormData();
    fd.append('file', await shrink(file));
    return api('POST', path, fd);
  }

  // ---------- post card ----------
  function postCard(p, opts) {
    opts = opts || {};
    const detail = !!opts.detail;
    const el = h('article', { class: 'post', 'data-id': p.id });
    const text = p.content ? richText(h('div', { class: 'text' + (detail ? '' : ' clamp') }), p.content) : null;
    const body = h('div', { class: 'post-body' }, text);
    let moreLink = null;
    if (text && !detail) {
      moreLink = h('a', { class: 'more-link', href: '#/post/' + p.id, text: T('全文'), hidden: true });
      body.appendChild(moreLink);
      requestAnimationFrame(() => { if (text.scrollHeight > text.clientHeight + 2) moreLink.hidden = false; });
    }
    const tg = trGroup();
    if (text) tg.add(text, p.content);
    if (p.kind === 'config' && p.meta && p.meta.cfg) {
      const names = Object.values(p.meta.names || {}).filter((n) => n && !/^设置 [0-9a-f]{3,}\b/i.test(n)).slice(0, detail ? 99 : 6).join('\n');
      const title = h('b', { text: p.meta.title || T('面板配置') });
      const list = names ? h('div', { class: 'cfg-names', text: names }) : null;
      if (p.meta.title) tg.add(title, p.meta.title);
      if (list) tg.add(list, names);
      body.appendChild(h('div', { class: 'cfg-card' },
        h('div', { class: 'cfg-top' }, title, h('span', { class: 'cfg-side' }, p.meta.ver ? h('i', { class: 'cfg-ver', text: p.meta.ver }) : null, T('{1} 项设置', Object.keys(p.meta.cfg).length), p.applies ? h('span', { class: 'cfg-used', text: T('{1} 人已套用', num(p.applies)) }) : null)),
        list));
    }
    if (p.kind === 'keymap' && p.meta) {
      const title = h('b', { text: p.meta.title || T('自定义键位') });
      if (p.meta.title) tg.add(title, p.meta.title);
      const scr = p.meta.screen && p.meta.screen.w ? p.meta.screen.w + '×' + p.meta.screen.h : '';
      body.appendChild(h('div', { class: 'cfg-card' },
        h('div', { class: 'cfg-top' }, title, h('span', { class: 'cfg-side' }, p.meta.ver ? h('i', { class: 'cfg-ver', text: p.meta.ver }) : null,
          p.meta.count ? T('{1} 个按键', p.meta.count) : null, scr ? h('span', { text: scr }) : null,
          p.applies ? h('span', { class: 'cfg-used', text: T('{1} 人已套用', num(p.applies)) }) : null))));
    }
    if (p.kind === 'gun' && p.meta && p.meta.g) body.appendChild(gunCard(p, detail, tg));
    const pp = pics(p.images);
    if (pp) body.appendChild(pp);

    const like = h('button', { class: 'act' + (p.liked ? ' liked' : ''), 'aria-label': T('点赞') }, icon('heart'), h('span', { class: p.likes ? '' : 'lbl', text: p.likes ? num(p.likes) : T('赞') }));
    const cm = h('a', { class: 'act', href: '#/post/' + p.id + (detail ? '' : '/c'), 'aria-label': T('评论') }, icon('comment'), h('span', { class: p.comments ? '' : 'lbl', text: p.comments ? num(p.comments) : T('评论') }));
    const fav = h('button', { class: 'act' + (p.faved ? ' faved' : ''), 'aria-label': T('收藏') }, icon('star'), h('span', { class: p.favs ? '' : 'lbl', text: p.favs ? num(p.favs) : T('收藏') }));
    const tr = tg.worth() ? tg.button() : null;
    const views = p.status === 'ok' ? h('span', { class: 'act views', title: T('浏览') }, icon('eye'), h('span', { text: num(p.views || 0) })) : null;
    like.addEventListener('click', (e) => { e.stopPropagation(); toggle(like, p, 'like'); });
    fav.addEventListener('click', (e) => { e.stopPropagation(); toggle(fav, p, 'fav'); });
    cm.addEventListener('click', (e) => e.stopPropagation());

    const menu = h('button', { class: 'iconbtn', 'aria-label': T('更多'), onclick: (e) => { e.stopPropagation(); postMenu(p, el); } }, icon('more'));
    put(el, 
      h('div', { class: 'post-head' },
        userLink(p.user, avatar(p.user, 40)),
        h('div', { class: 'who' }, userLink(p.user, nameLine(p.user, postTag(p))),
          h('div', { class: 'meta' }, h('span', { text: detail ? fullTime(p.time) : ago(p.time), title: fullTime(p.time) }),
            devTag(p.device))),
        menu),
      body,
      h('div', { class: 'actions-row' }, like, cm, fav, tr, views));
    if (!detail) el.addEventListener('click', (e) => { if (!e.target.closest('a,button,.pic')) go('#/post/' + p.id); });
    return el;
  }

  // guns: one line per attachment, cosmetics on one line; unnamed ids show as numbers
  function gunCard(p, detail, tg) {
    const m = p.meta, g = m.g, nm = m.names || {};
    const att = [];
    for (let i = 0; i <= 16; i++) {
      const k = 'attachmentSetup.' + i + '.attachmentLootID';
      if (g[k] > 0) att.push(nm[k] || '#' + g[k]);
    }
    const looks = [['camoLootID', '迷彩'], ['cosmeticAttachmentLootID', '挂饰'], ['reticleLootID', '准星']]
      .filter(([k]) => g[k] > 0).map(([k, l]) => T(l) + ' ' + (nm[k] || '#' + g[k]));
    const st = [0, 1, 2, 3, 4].filter((i) => g['stickerLootIDs.' + i] > 0).length;
    if (st) looks.push(T('{1} 张贴纸', st));
    const gunName = nm.weaponLootID || '';
    const title = h('b', { text: m.title || gunName || T('枪械') });
    if (m.title) tg.add(title, m.title);
    const list = att.length ? h('div', { class: 'cfg-names', text: att.slice(0, detail ? 16 : 5).join('\n') + (!detail && att.length > 5 ? '\n…' : '') }) : null;
    return h('div', { class: 'cfg-card' },
      h('div', { class: 'cfg-top' }, title, h('span', { class: 'cfg-side' },
        m.title && gunName ? h('span', { text: gunName }) : null,
        m.bp ? h('span', { text: m.bp }) : null,
        h('span', { text: T('{1} 个配件', att.length) }),
        p.applies ? h('span', { class: 'cfg-used', text: T('{1} 人已套用', num(p.applies)) }) : null)),
      list,
      looks.length ? h('div', { class: 'gun-looks', text: looks.join('　') }) : null);
  }

  const KIND = { bug: '反馈', config: '配置', keymap: '键位', gun: '枪械' };
  function postTag(p) {
    const tags = [];
    if (p.pinned) tags.push(h('span', { class: 'tag-s gold', text: T('置顶') }));
    if (KIND[p.kind]) tags.push(h('span', { class: 'tag-s', text: T(KIND[p.kind]) }));
    if (p.status === 'pending') tags.push(h('span', { class: 'tag-s wait', text: T('审核中') }));
    if (p.status === 'rejected') tags.push(h('span', { class: 'tag-s red', text: T('未通过') + (p.reason ? '：' + p.reason : '') }));
    if (p.kind === 'bug' && p.bugState) tags.push(h('span', { class: 'tag-s ' + (p.bugState === 2 ? 'ok' : 'gold'), text: p.bugState === 2 ? T('已修复') : T('处理中') }));
    return tags.length ? tags : null;
  }

  // text when there's no number, icon only on narrow screens
  function actLabel(span, n, word) {
    span.textContent = n ? num(n) : word;
    span.classList.toggle('lbl', !n);
  }
  async function toggle(btn, p, kind) {
    if (!needLogin() || btn.dataset.busy) return;
    btn.dataset.busy = '1';
    const on = kind === 'like' ? !p.liked : !p.faved;
    const cls = kind === 'like' ? 'liked' : 'faved';
    const label = btn.querySelector('span');
    const before = kind === 'like' ? p.likes : p.favs;
    const optimistic = Math.max(0, before + (on ? 1 : -1));
    btn.classList.toggle(cls, on);
    btn.classList.remove('pop');
    if (on) { void btn.offsetWidth; btn.classList.add('pop'); }
    actLabel(label, optimistic, kind === 'like' ? T('赞') : T('收藏'));
    try {
      const r = await api('POST', '/posts/' + p.id + '/' + kind, { on: on ? 1 : 0 });
      if (kind === 'like') { p.liked = r.liked; p.likes = r.likes; } else { p.faved = r.faved; p.favs = r.favs; }
      const n = kind === 'like' ? p.likes : p.favs;
      actLabel(label, n, kind === 'like' ? T('赞') : T('收藏'));
      if (kind === 'fav') toast(on ? T('已收藏') : T('已取消收藏'));
    } catch (e) {
      btn.classList.toggle(cls, !on);
      actLabel(label, before, kind === 'like' ? T('赞') : T('收藏'));
      toast(e.message, 'err');
    } finally { delete btn.dataset.busy; }
  }

  // translate: same rules as the panel, button only when content and UI language differ; split by line, batched, replaced in place
  const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/;
  const trCache = new Map();
  function foreign(s) {
    if (!s || !s.trim()) return false;
    const han = CJK.test(s);
    return WZM.LANG === 'en' ? han : !han && /\p{L}{2}/u.test(s);
  }
  function trGroup() {
    const parts = [];
    const to = WZM.LANG === 'en' ? 'en' : 'zh-CN';
    let shown = false;
    const g = {
      add(el, text) { if (el && text) parts.push({ el, lines: text.split('\n') }); },
      worth() { return parts.some((p) => p.lines.some((l) => foreign(l.replace(STK_RE, '')))); },
      button() {
        const label = h('span', { text: T('翻译') });
        const btn = h('button', { class: 'act tr', 'aria-label': T('翻译') }, icon('translate'), label);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (shown) { paint(false); label.textContent = T('翻译'); btn.classList.remove('on'); return; }
          busy(btn, async () => {
            const need = [...new Set(parts.flatMap((p) => p.lines).filter((l) => foreign(l) && !trCache.has(to + l)))];
            try {
              if (need.length) {
                const r = await api('POST', '/translate', { to, texts: need });
                need.forEach((l, i) => trCache.set(to + l, r.out[i] || l));
              }
              paint(true);
              label.textContent = T('原文');
              btn.classList.add('on');
            } catch (err) { toast(err.message, 'err'); }
          });
        });
        return btn;
      }
    };
    function paint(on) {
      shown = on;
      for (const p of parts) {
        richText(p.el, p.lines.map((l) => on && foreign(l) ? trCache.get(to + l) || l : l).join('\n'));
        p.el.classList.remove('clamp');
        p.el.animate && p.el.animate([{ opacity: .4 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(.2,0,0,1)' });
      }
    }
    return g;
  }

  function devTag(d) {
    return d ? h('span', { class: 'dev', title: d }, icon('phone'), h('span', { text: d })) : null;
  }

  // bottom action menu: slides up on phones, centered on wide screens
  function actionMenu(items) {
    return modal((box, close) => {
      box.classList.add('menu-box');
      put(box, items.filter(Boolean).map((it) => h('button', { class: 'list-row' + (it.danger ? ' danger' : ''), onclick: () => { close(null); it.run(); } }, icon(it.icon), h('span', { class: 'grow', text: it.label }))));
    });
  }

  function postMenu(p, el) {
    if (p.mine) return actionMenu([{ icon: 'trash', label: T('删除帖子'), danger: true, run: () => delPost(p, el) }]);
    actionMenu([
      { icon: 'flag', label: T('举报'), run: () => report('post', p.id) },
      p.user && !p.user.dev ? { icon: 'block', label: T('屏蔽这个人'), danger: true, run: () => blockUser(p.user, true) } : null
    ]);
  }

  const REASONS = [['spam', '广告或刷屏'], ['abuse', '辱骂或人身攻击'], ['porn', '色情低俗'], ['cheat', '外挂或违规内容'], ['other', '其他']];
  function report(type, id) {
    if (!needLogin()) return;
    modal((box, close) => {
      put(box, h('h3', { text: T('举报原因') }),
        REASONS.map(([k, label]) => h('button', { class: 'list-row', onclick: () => busy(box, async () => {
          try { await api('POST', '/reports', { type, id, reason: k }); close(true); toast(T('举报已提交'), 'ok'); } catch (e) { toast(e.message, 'err'); }
        }) }, h('span', { class: 'grow', text: T(label) }))),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', text: T('取消'), onclick: () => close(null) })));
    });
  }

  async function blockUser(u, on) {
    if (!needLogin()) return false;
    if (on && !await confirmBox(T('屏蔽 {1}？', u.nickname), T('屏蔽后不再看到对方的帖子和评论，并取消关注。可在设置里解除。'), T('屏蔽'), true)) return false;
    try {
      await api('POST', '/users/' + u.id + '/block', { on: on ? 1 : 0 });
      toast(on ? T('已屏蔽') : T('已解除屏蔽'), 'ok');
      dropCache();
      return true;
    } catch (e) { toast(e.message, 'err'); return false; }
  }

  async function delPost(p, el) {
    if (!await confirmBox(T('删除这条帖子？'), T('删除后评论也会一起消失，没法恢复。'), T('删除'), true)) return;
    try {
      await api('DELETE', '/posts/' + p.id);
      toast(T('已删除'), 'ok');
      el.style.transition = 'opacity .18s var(--exit)';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 180);
      for (const k in S.cache) S.cache[k].querySelector('.post[data-id="' + p.id + '"]')?.remove();
      if (location.hash.startsWith('#/post/')) back();
    } catch (e) { toast(e.message, 'err'); }
  }

  // ---------- square ----------
  // square / following / feedback / configs: one list, data by mode
  const MODES = {
    feed: { title: '广场', sorts: true, fab: '发帖', kind: 'post', empty: '还没有帖子' },
    follow: { title: '关注', empty: '关注的人还没发帖' },
    bug: { title: '反馈', fab: '提反馈', kind: 'bug', empty: '还没有反馈' },
    config: { title: '配置', sorts: true, empty: '还没有人分享配置' },
    keymap: { title: '键位', sorts: true, empty: '还没有人分享键位' },
    gun: { title: '枪械', sorts: true, empty: '还没有人分享枪械' }
  };
  function feedView(mode) {
    const key = 'feed:' + mode;
    if (S.cache[key]) { mount(S.cache[key]); return; }
    const M = MODES[mode];
    const v = view();
    v.dataset.keep = '1';
    if (mode === 'follow' && !S.me) {
      put(v, topbar(T(M.title)), h('div', { class: 'content' }, h('div', { class: 'empty' }, h('p', { text: T('登录后，这里只显示你关注的人发的帖子。') }), h('a', { class: 'btn primary', href: '#/login', text: T('去登录') }))));
      mount(v);
      return;
    }
    let sort = 'new';
    const list = h('div');
    const chips = M.sorts ? ['new', 'hot'].map((k) => h('button', { class: 'chip' + (sort === k ? ' on' : ''), text: k === 'new' ? T('最新') : T('热门'), onclick: () => {
      if (sort === k) { v.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      sort = k;
      chips.forEach((c, i) => c.classList.toggle('on', ['new', 'hot'][i] === k));
      pg.reset();
    } })) : null;
    const fab = M.fab ? h('button', { class: 'fab', onclick: () => { if (needLogin()) composer(M.kind); } }, icon('plus'), h('span', { text: T(M.fab) })) : null;
    const pg = pager(list, async (next) => {
      const q = sort === 'hot' ? { sort: 'hot', page: next || 0 } : { before: next || 0 };
      if (mode === 'follow') q.feed = 'follow';
      else if (mode !== 'feed') q.kind = mode;
      const r = await api('GET', '/posts', q);
      const top = !next && r.pinned ? r.pinned : [];
      return { items: top.concat(r.items).map((p) => ({ el: postCard(p) })), next: r.next, empty: T(M.empty) };
    });
    if (fab) {
      let lastY = 0;
      v.addEventListener('scroll', () => { const y = v.scrollTop, end = y + v.clientHeight >= v.scrollHeight - 24;
        if (y > lastY + 4 && y > 200 && !end) fab.classList.add('away'); else if (y < lastY - 4 || end) fab.classList.remove('away');
        lastY = y; }, { passive: true });
    }
    const title = h('div', { class: 'title-row' }, h('h1', { text: T(M.title) }), chips ? h('div', { class: 'tabs' }, chips) : null);
    put(v, topbar(title, { right: h('button', { class: 'iconbtn', 'aria-label': T('刷新'), onclick: () => { v.scrollTo({ top: 0 }); pg.reset(); } }, icon('refresh')) }),
      h('div', { class: 'content' }, M.tip ? h('div', { class: 'notice-bar', text: T(M.tip) }) : null, list, pg.foot), fab);
    S.cache[key] = v;
    mount(v);
    pg.more();
  }

  // ---------- post detail ----------
  async function postView(id, focus) {
    const v = view('detail');
    const box = h('div', { class: 'content' }, h('div', { class: 'spinner' }));
    put(v, topbar(T('帖子'), { back: true }), box);
    mount(v);
    let p;
    try { p = await api('GET', '/posts/' + id); } catch (e) { fill(box, h('div', { class: 'empty', text: e.message })); return; }
    const card = postCard(p, { detail: true });
    const count = h('span', { text: String(p.comments) });
    const list = h('div');
    const pg = pager(list, async (next) => {
      const r = await api('GET', '/posts/' + id + '/comments', { after: next || 0 });
      return { items: r.items.map((c) => ({ el: commentEl(c, p, list) })), next: r.next, empty: T('还没有评论') };
    });
    const entry = p.status === 'ok'
      ? h('button', { class: 'cmt-entry', onclick: () => { if (needLogin()) commentSheet(p, null, list, count); } }, S.me ? avatar(S.me, 30) : icon('comment'), h('span', { text: T('说点什么…') }))
      : h('div', { class: 'cmt-entry off', text: p.status === 'pending' ? T('帖子审核通过后才能评论') : T('帖子没有通过审核') });
    fill(box, card, h('div', { class: 'section-title' }, T('评论'), count), entry, list, pg.foot);
    p._count = count;
    pg.more();
    if (focus) setTimeout(() => v.querySelector('.section-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  }

  function commentEl(c, p, list, isReply) {
    const el = h('div', { class: 'cmt', 'data-id': c.id });
    const text = h('div', { class: 'text' });
    if (c.replyTo) put(text, h('span', { class: 'to', text: T('回复') + ' ' }), h('a', { href: '#/user/' + c.replyTo.id, class: 'to', text: '@' + c.replyTo.nickname }), h('span', { class: 'to', text: '：' }));
    const body = richText(h('span'), c.content || '');
    put(text, body);
    const tg = trGroup();
    tg.add(body, c.content);
    const main = h('div', { class: 'cmt-main' },
      userLink(c.user, nameLine(c.user)),
      h('div', { class: 'who' }, h('div', { class: 'meta' }, h('span', { text: ago(c.time), title: fullTime(c.time) }),
        devTag(c.device),
        c.pending ? h('span', { class: 'tag-s wait', text: T('审核中') }) : null)),
      c.content || c.replyTo ? text : null,
      pics(c.images && c.images.length ? c.images : c.image ? [c.image] : null));
    const like = h('button', { class: 'act' + (c.liked ? ' liked' : '') }, icon('heart'), h('span', { text: c.likes ? num(c.likes) : '' }));
    like.addEventListener('click', async () => {
      if (!needLogin() || like.dataset.busy) return;
      like.dataset.busy = '1';
      const on = !c.liked;
      like.classList.toggle('liked', on);
      if (on) { like.classList.remove('pop'); void like.offsetWidth; like.classList.add('pop'); }
      try {
        const r = await api('POST', '/comments/' + c.id + '/like', { on: on ? 1 : 0 });
        c.liked = r.liked; c.likes = r.likes;
        like.querySelector('span').textContent = c.likes ? num(c.likes) : '';
      } catch (e) { like.classList.toggle('liked', !on); toast(e.message, 'err'); } finally { delete like.dataset.busy; }
    });
    const reply = h('button', { class: 'act', onclick: () => { if (needLogin()) commentSheet(p, c, list, p._count, el); } }, icon('reply'), h('span', { text: T('回复') }));
    const tr = tg.worth() ? tg.button() : null;
    const removeIt = async () => {
      if (!await confirmBox(T('删除这条评论？'), isReply ? '' : T('它下面的回复也会一起删除。'), T('删除'), true)) return;
      try {
        const r = await api('DELETE', '/comments/' + c.id);
        p.comments = Math.max(0, p.comments - r.removed);
        if (p._count) p._count.textContent = String(p.comments);
        el.remove();
        toast(T('已删除'), 'ok');
      } catch (e) { toast(e.message, 'err'); }
    };
    const more = h('button', { class: 'act', 'aria-label': T('更多'), onclick: () => actionMenu(c.mine
      ? [{ icon: 'trash', label: T('删除评论'), danger: true, run: removeIt }]
      : [{ icon: 'flag', label: T('举报'), run: () => report('comment', c.id) }]) }, icon('more'));
    put(main, h('div', { class: 'cmt-foot' }, like, reply, tr, h('span', { class: 'grow' }), more));
    if (!isReply) {
      const rep = h('div', { class: 'replies', hidden: !(c.preview && c.preview.length) });
      (c.preview || []).forEach((r) => rep.appendChild(commentEl(r, p, list, true)));
      if (c.replies > (c.preview || []).length) rep.appendChild(moreReplies(c, p, list, rep));
      put(main, rep);
      el._replies = rep;
    }
    put(el, userLink(c.user, avatar(c.user, isReply ? 26 : 34)), main);
    return el;
  }

  function moreReplies(c, p, list, rep) {
    const btn = h('button', { class: 'more', text: T('展开 {1} 条回复', c.replies - (c.preview || []).length) });
    btn.addEventListener('click', async () => {
      btn.textContent = T('加载中…');
      try {
        let after = 0, all = [];
        do {
          const r = await api('GET', '/comments/' + c.id + '/replies', { after });
          all = all.concat(r.items); after = r.next;
        } while (after && all.length < 300);
        fill(rep, ...all.map((r) => commentEl(r, p, list, true)));
      } catch (e) { btn.textContent = T('加载失败，点我重试'); toast(e.message, 'err'); }
    });
    return btn;
  }

  // ---------- compose / comment sheet ----------
  function sheet(title, build) {
    const el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' });
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      el.classList.remove('show');
      el.classList.add('leave');
      setTimeout(() => el.remove(), 170);
    };
    const right = h('div');
    put(el, h('header', { class: 'topbar' }, h('button', { class: 'iconbtn', 'aria-label': T('关闭'), onclick: () => el._tryClose ? el._tryClose() : close() }, icon('close')), h('h1', { text: title }), right),
      h('div', { class: 'sheet-body' }, h('div', { class: 'inner' })));
    build(el.querySelector('.inner'), right, close, el);
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    return close;
  }

  function imagePicker(max, onChange) {
    const items = [];
    const grid = h('div', { class: 'thumbs' });
    const add = h('button', { class: 'add-pic', 'aria-label': T('添加图片') }, icon('image'));
    add.addEventListener('click', async () => {
      const files = (await pickFiles(max > 1)).slice(0, max - items.length);
      for (const f of files) {
        const it = { id: 0, el: null, busy: true };
        const url = URL.createObjectURL(f);
        it.el = h('div', { class: 'thumb loading' }, h('img', { src: url, alt: '' }),
          h('button', { class: 'x', 'aria-label': T('移除'), onclick: () => { items.splice(items.indexOf(it), 1); it.el.remove(); URL.revokeObjectURL(url); paint(); } }, icon('close')));
        items.push(it);
        grid.insertBefore(it.el, add);
        paint();
        upload('/uploads', f).then((r) => { it.id = r.id; it.busy = false; it.el.classList.remove('loading'); paint(); })
          .catch((e) => { toast(e.message, 'err'); items.splice(items.indexOf(it), 1); it.el.remove(); paint(); });
      }
    });
    function paint() { add.hidden = items.length >= max; onChange && onChange(); }
    grid.appendChild(add);
    return { el: grid, ids: () => items.filter((x) => x.id).map((x) => x.id), pending: () => items.some((x) => x.busy), count: () => items.length };
  }

  function composer(kind) {
    kind = kind || 'post';
    sheet(kind === 'bug' ? T('提反馈') : T('发帖'), (inner, right, close, el) => {
      const ta = richInput('compose-text', kind === 'bug' ? T('遇到了什么问题？在哪一步、什么机型，越具体越好') : T('分享点什么，配置、截图、问题都行'), 2000);
      const counter = h('span', { text: '0 / 2000' });
      const pk = imagePicker(9, update);
      const send = h('button', { class: 'btn primary sm', text: T('发布') });
      put(right, send);
      const sp = stickerPanel(ta, update);
      put(inner, ta, h('div', { class: 'compose-meta' }, sp.button, h('span', { class: 'grow', text: device && device.model ? device.model : '' }), counter), sp.el, pk.el);
      function update() {
        const n = Array.from(ta.value).length;
        counter.textContent = n + ' / 2000';
        counter.classList.toggle('over', n > 2000);
        send.disabled = (!ta.value.trim() && !pk.count()) || n > 2000;
      }
      ta.addEventListener('input', update);
      update();
      el._tryClose = async () => { if ((ta.value.trim() || pk.count()) && !await confirmBox(T('放弃这次编辑？'), '', T('放弃'), true)) return; close(); };
      send.addEventListener('click', () => busy(send, async () => {
        if (pk.pending()) { toast(T('图片还在上传')); return; }
        try {
          const p = await api('POST', '/posts', { kind, content: ta.value, images: pk.ids(), device: device ? device.model : '' });
          close();
          toast(p.status === 'pending' ? T('已提交，审核通过后公开') : T('发布成功'), 'ok');
          const v = S.cache[kind === 'bug' ? 'feed:bug' : 'feed:feed'];
          const list = v && v.querySelector('.content > div:not(.notice-bar)');
          if (list) { v.querySelector('.loadmore .empty')?.remove(); list.prepend(postCard(p)); v.scrollTo({ top: 0 }); }
        } catch (e) { toast(e.message, 'err'); }
      }));
      setTimeout(() => ta.focus(), 260);
    });
  }

  function commentSheet(p, to, list, count, anchor) {
    sheet(to ? T('回复') : T('评论'), (inner, right, close, el) => {
      const ta = richInput('compose-text short', to ? T('回复 @{1}', to.user.nickname) : T('友善发言，理性讨论'), 500);
      const pk = imagePicker(6, update);
      const send = h('button', { class: 'btn primary sm', text: T('发送') });
      put(right, send);
      if (to && to.content) put(inner, h('div', { class: 'quote', text: to.user.nickname + '：' + plainText(to.content) }));
      const sp = stickerPanel(ta, update);
      put(inner, ta, h('div', { class: 'compose-meta' }, sp.button, h('span', { class: 'grow' })), sp.el, pk.el);
      function update() { send.disabled = !ta.value.trim() && !pk.count(); }
      ta.addEventListener('input', update);
      update();
      el._tryClose = async () => { if ((ta.value.trim() || pk.count()) && !await confirmBox(T('放弃这条回复？'), '', T('放弃'), true)) return; close(); };
      send.addEventListener('click', () => busy(send, async () => {
        if (pk.pending()) { toast(T('图片还在上传')); return; }
        try {
          const c = await api('POST', '/posts/' + p.id + '/comments', { content: ta.value, images: pk.ids(), reply_to: to ? to.id : 0, device: device ? device.model : '' });
          close();
          p.comments += 1;
          if (count) count.textContent = String(p.comments);
          list.parentNode.querySelector('.loadmore .empty')?.remove();
          let node;
          if (c.root) {
            const rootEl = list.querySelector('.cmt[data-id="' + c.root + '"]');
            if (rootEl && rootEl._replies) { rootEl._replies.hidden = false; node = commentEl(c, p, list, true); rootEl._replies.appendChild(node); }
          } else { node = commentEl(c, p, list); list.appendChild(node); }
          if (node) { node.classList.add('flash'); node.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
          toast(T('已发送'), 'ok');
        } catch (e) { toast(e.message, 'err'); }
      }));
      setTimeout(() => ta.focus(), 260);
    });
  }

  // ---------- profile / me ----------
  async function userView(id) {
    if (S.me && S.me.id === id) { go('#/me'); return; }
    const v = view();
    const box = h('div', { class: 'content' }, h('div', { class: 'spinner' }));
    put(v, topbar(T('主页'), { back: true }), box);
    mount(v);
    let u;
    try { u = await api('GET', '/users/' + id); } catch (e) { fill(box, h('div', { class: 'empty', text: e.message })); return; }
    const list = h('div');
    const pg = pager(list, async (next) => {
      const r = await api('GET', '/users/' + id + '/posts', { before: next || 0 });
      return { items: r.items.map((p) => ({ el: postCard(p) })), next: r.next, empty: T('还没有发过帖子') };
    });
    const head = profileHead(u);
    const tools = h('div', { class: 'me-tools' });
    function paintTools() {
      if (u.isBlocked) {
        fill(tools, h('button', { class: 'btn sm', text: T('解除屏蔽'), onclick: async () => { if (await blockUser(u, false)) { u.isBlocked = false; paintTools(); } } }));
        return;
      }
      const fb = h('button', { class: 'btn sm' + (u.isFollowing ? '' : ' primary'), text: u.isFollowing ? T('已关注') : WZM.LANG === 'en' ? 'Follow' : '关注' });
      fb.addEventListener('click', () => { if (needLogin()) busy(fb, async () => {
        const on = !u.isFollowing;
        try {
          const r = await api('POST', '/users/' + u.id + '/follow', { on: on ? 1 : 0 });
          u.isFollowing = r.following; u.followers = r.followers;
          head.querySelector('[data-k="followers"]').textContent = num(u.followers);
          toast(on ? T('已关注') : T('已取消关注'), 'ok');
          delete S.cache['feed:follow'];
          paintTools();
        } catch (e) { toast(e.message, 'err'); }
      }); });
      fill(tools, fb, u.dev ? null : h('button', { class: 'btn sm more', 'aria-label': T('更多'), onclick: () => actionMenu([{ icon: 'block', label: T('屏蔽这个人'), danger: true, run: async () => { if (await blockUser(u, true)) { u.isBlocked = true; u.isFollowing = false; paintTools(); } } }]) }, icon('more')));
    }
    paintTools();
    fill(box, head, tools, h('div', { class: 'seg' }, h('span', { class: 'chip on', text: T('帖子') })), list, pg.foot);
    pg.more();
  }

  function stat(n, label, key, onclick) {
    const en = { posts: 'posts', followers: 'followers', following: 'following' };
    return h(onclick ? 'button' : 'span', { class: 'stat', onclick }, h('b', { text: num(n || 0), 'data-k': key }), WZM.LANG === 'en' ? en[key] : label);
  }
  function profileHead(u, mine) {
    return h('div', { class: 'profile' }, avatar(u, 64),
      h('div', { class: 'who' }, nameLine(u),
        h('div', { class: 'bio', text: u.banned ? T('该账号已被封禁') : (u.bio || T('还没写简介')) }),
        h('div', { class: 'stats' },
          stat(u.posts, '帖子', 'posts'),
          stat(u.followers, '粉丝', 'followers'),
          stat(u.following, '关注', 'following', mine ? () => followingSheet() : null),
          h('span', { class: 'joined', text: T('{1} 加入', fullTime(u.joined, true)) }))));
  }

  function userRow(u, tail) {
    return h('div', { class: 'user-row' }, h('a', { class: 'grow', href: '#/user/' + u.id }, avatar(u, 36), nameLine(u)), tail || null);
  }
  function followingSheet() {
    sheet(T('我关注的人'), async (inner) => {
      put(inner, h('div', { class: 'spinner' }));
      try {
        const rows = await api('GET', '/me/following');
        fill(inner, rows.length ? rows.map((u) => userRow(u)) : h('div', { class: 'empty', text: T('还没有关注任何人') }));
        inner.addEventListener('click', (e) => { if (e.target.closest('a')) inner.closest('.sheet').querySelector('.topbar .iconbtn').click(); });
      } catch (e) { fill(inner, h('div', { class: 'empty', text: e.message })); }
    });
  }

  async function meView() {
    if (!S.me) { go('#/login'); return; }
    const v = view();
    const box = h('div', { class: 'content' });
    put(v, topbar(T('我的')), box);
    mount(v);
    try { S.me = await api('GET', '/me'); setUnread(S.me.unread); } catch (e) { if (e.status === 401) { S.me = null; go('#/login'); return; } }
    const u = S.me;
    const list = h('div');
    let tab = 'posts';
    const segs = [['posts', T('我的帖子')], ['favs', T('我的收藏')]].map(([k, label]) => h('button', { class: 'chip' + (k === tab ? ' on' : ''), text: label, onclick: () => {
      if (tab === k) return;
      tab = k;
      segs.forEach((s, i) => s.classList.toggle('on', ['posts', 'favs'][i] === k));
      pg.reset();
    } }));
    const pg = pager(list, async (next) => {
      const r = tab === 'posts' ? await api('GET', '/users/' + u.id + '/posts', { before: next || 0 }) : await api('GET', '/me/favorites', { before: next || 0 });
      return { items: r.items.map((p) => ({ el: postCard(p) })), next: r.next, empty: tab === 'posts' ? T('还没有发过帖子') : T('还没有收藏') };
    });
    const tools = h('div', { class: 'me-tools' },
      h('button', { class: 'btn sm', onclick: profileSheet }, icon('edit'), T('编辑资料')),
      h('button', { class: 'btn sm', onclick: settingsSheet }, icon('gear'), T('设置')));
    put(box, profileHead(u, true), growCard(u), tools, h('div', { class: 'seg' }, segs), list, pg.foot);
    pg.more();
  }

  function profileSheet() {
    const u = S.me;
    sheet(T('编辑资料'), (inner, right, close) => {
      const av = h('button', { class: 'avatar-edit', style: { display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '18px' } }, avatar(u, 64), h('span', { class: 'btn sm', text: T('更换头像') }));
      const nick = h('input', { class: 'input', maxlength: 16, value: u.nickname });
      const bio = h('textarea', { class: 'textarea', maxlength: 80, rows: 3, placeholder: T('一句话介绍自己') });
      bio.value = u.bio || '';
      const save = h('button', { class: 'btn primary sm', text: T('保存') });
      put(right, save);
      av.addEventListener('click', async () => {
        const [f] = await pickFiles(false);
        if (!f) return;
        const tag = av.querySelector('.btn');
        await busy(tag, async () => {
          try {
            const r = await upload('/me/avatar', f);
            u.avatar = r.avatar;
            av.firstChild.replaceWith(avatar(u, 64));
            toast(T('头像已更新'), 'ok');
          } catch (e) { toast(e.message, 'err'); }
        });
      });
      put(inner, av, h('label', { class: 'field' }, h('span', { text: T('昵称') }), nick), h('label', { class: 'field' }, h('span', { text: T('简介') }), bio));
      save.addEventListener('click', () => busy(save, async () => {
        try {
          S.me = await api('POST', '/me/profile', { nickname: nick.value, bio: bio.value });
          close();
          toast(T('已保存'), 'ok');
          render();
        } catch (e) { toast(e.message, 'err'); }
      }));
    });
  }

  function settingsSheet() {
    sheet(T('设置'), (inner, right, close) => {
      const lang = WZM.LANG;
      put(inner, 
        h('div', { class: 'list-row' }, icon('user'), h('span', { class: 'grow', text: T('账号') }), h('span', { class: 'tail', text: S.me.account })),
        h('div', { class: 'list-row' }, icon('mail'), h('span', { class: 'grow', text: T('邮箱') }), h('span', { class: 'tail', text: S.me.email })),
        h('button', { class: 'list-row', onclick: () => { localStorage.setItem('wzm_lang', lang === 'zh' ? 'en' : 'zh'); location.reload(); } }, icon('translate'), h('span', { class: 'grow', text: T('界面语言') }), h('span', { class: 'tail', text: lang === 'zh' ? '中文' : 'English' })),
        h('div', { class: 'group-label', text: T('信件提醒') }),
        notifyRows(),
        h('div', { class: 'group-label', text: T('账号与隐私') }),
        h('button', { class: 'list-row', onclick: blocksSheet }, icon('block'), h('span', { class: 'grow', text: T('屏蔽的人') }), icon('next')),
        h('button', { class: 'list-row', onclick: passwordSheet }, icon('edit'), h('span', { class: 'grow', text: T('修改密码') }), icon('next')),
        h('button', { class: 'list-row', style: { color: 'var(--red)' }, onclick: async () => {
          if (!await confirmBox(T('退出登录？'), '', T('退出'), true)) return;
          try { await api('POST', '/auth/logout'); } catch (_) {}
          localStorage.removeItem('wzm_token');
          S.me = null; setUnread(0); close(); dropCache();
          toast(T('已退出'));
          go('#/');
        } }, icon('logout'), h('span', { class: 'grow', text: T('退出登录') })));
    });
  }

  function notifyRows() {
    const prefs = (S.me && S.me.prefs) || { notify: {} };
    return [['like', '有人赞了我'], ['comment', '有人评论或回复我'], ['follow', '有人关注我'], ['review', '审核结果']].map(([k, label]) => {
      const inp = h('input', { type: 'checkbox', checked: prefs.notify[k] !== false });
      inp.addEventListener('change', async () => {
        try {
          const r = await api('POST', '/me/prefs', { notify: { [k]: inp.checked } });
          if (S.me) S.me.prefs = r;
        } catch (e) { inp.checked = !inp.checked; toast(e.message, 'err'); }
      });
      return h('label', { class: 'list-row' }, h('span', { class: 'grow', text: T(label) }), h('span', { class: 'switch' }, inp, h('i')));
    });
  }

  function blocksSheet() {
    sheet(T('屏蔽的人'), async (inner) => {
      put(inner, h('div', { class: 'spinner' }));
      try {
        const rows = await api('GET', '/me/blocks');
        if (!rows.length) { fill(inner, h('div', { class: 'empty', text: T('没有屏蔽任何人') })); return; }
        fill(inner, rows.map((u) => {
          const btn = h('button', { class: 'btn sm', text: T('解除') });
          const row = userRow(u, btn);
          btn.addEventListener('click', () => busy(btn, async () => { if (await blockUser(u, false)) row.remove(); }));
          return row;
        }));
      } catch (e) { fill(inner, h('div', { class: 'empty', text: e.message })); }
    });
  }

  function passwordSheet() {
    sheet(T('修改密码'), (inner, right, close) => {
      const old = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
      const nw = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: T('至少 8 位，包含字母和数字') });
      const save = h('button', { class: 'btn primary sm', text: T('保存') });
      put(right, save);
      put(inner, field(T('当前密码'), old), field(T('新密码'), nw), h('a', { class: 'more-link', href: '#/reset', onclick: close, text: T('忘了当前密码？用邮箱找回') }));
      save.addEventListener('click', () => busy(save, async () => {
        try { await api('POST', '/me/password', { old: old.value, new: nw.value }); close(); toast(T('密码已修改'), 'ok'); } catch (e) { toast(e.message, 'err'); }
      }));
    });
  }

  // ---------- search ----------
  function searchView() {
    if (S.cache.search) { mount(S.cache.search); return; }
    const v = view();
    v.dataset.keep = '1';
    const inp = h('input', { class: 'input search-input', type: 'search', enterkeyhint: 'search', maxlength: 40, placeholder: T('搜帖子内容、昵称或账号') });
    const users = h('div', { class: 'user-hits' });
    const list = h('div');
    let kw = '', pg = null;
    const foot = h('div');
    function run() {
      const q = inp.value.trim();
      if (!q || q === kw) return;
      kw = q;
      fill(users); fill(list);
      pg = pager(list, async (next) => {
        const r = await api('GET', '/search', { q: kw, page: next || 0 });
        if (!next) fill(users, r.users.length ? [h('div', { class: 'group-label', text: T('用户') }), ...r.users.map((u) => userRow(u, h('span', { class: 'tail', text: T('{1} 粉丝', num(u.followers || 0)) })))] : null);
        return { items: r.items.map((p) => ({ el: postCard(p) })), next: r.next, empty: r.users.length ? '' : T('没有找到相关内容') };
      });
      fill(foot, pg.foot);
      pg.more();
    }
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); run(); } });
    put(v, topbar(h('div', { class: 'search-bar' }, icon('search'), inp), { back: true }), h('div', { class: 'content' }, users, list, foot));
    S.cache.search = v;
    mount(v);
    setTimeout(() => inp.focus(), 200);
  }

  // ---------- mail ----------
  const LETTER = {
    like_post: '赞了你的帖子', like_comment: '赞了你的评论', fav: '收藏了你的帖子', comment: '评论了你的帖子', reply: '回复了你',
    follow: '关注了你', review_ok: '你的帖子通过了审核', review_reject: '你的帖子没有通过审核', bug_state: '更新了你的反馈',
    level: '等级提升', grow: '调整了你的经验或积分'
  };
  async function lettersView() {
    if (!S.me) { go('#/login'); return; }
    const v = view();
    const list = h('div');
    const pg = pager(list, async (next) => {
      const r = await api('GET', '/me/letters', { before: next || 0 });
      return {
        items: r.items.map((l) => {
          const a = l.actor || { nickname: T('社区通知'), avatar: '', id: 0 };
          const el = h('button', { class: 'letter' + (l.read ? '' : ' unread'), onclick: () => go(l.post ? '#/post/' + l.post + (l.comment ? '/c' : '') : l.type === 'follow' && l.actor ? '#/user/' + l.actor.id : '#/me') },
            avatar(a, 40),
            h('div', { class: 'body' }, h('div', { class: 'line1' }, h('b', { text: a.nickname }), a.dev ? h('span', { class: 'badge-dev', text: T('开发者') }) : null, ' ', T(LETTER[l.type] || '提醒了你')),
              l.excerpt ? h('div', { class: 'ex', text: plainText(l.excerpt) }) : null, h('div', { class: 't', text: ago(l.time) })));
          return { el };
        }), next: r.next, empty: T('还没有信件')
      };
    });
    put(v, topbar(T('信件')), h('div', { class: 'content' }, list, pg.foot));
    mount(v);
    await pg.more();
    if (S.unread) { api('POST', '/me/letters/read').then(() => setUnread(0)).catch(() => {}); }
  }

  // ---------- login / sign-up / reset ----------
  function authView(mode) {
    const v = view();
    const box = h('div', { class: 'auth' });
    put(v, topbar('', { back: true }), box);
    mount(v);
    if (mode === 'login') loginForm(box);
    else if (mode === 'register') registerForm(box);
    else resetForm(box);
  }

  function field(label, input, extra) {
    return h('label', { class: 'field' }, h('span', { text: label }), input, extra || null);
  }

  function codeButton(getEmail, purpose) {
    const btn = h('button', { class: 'btn', type: 'button', text: T('获取验证码') });
    let timer = 0;
    btn.addEventListener('click', async () => {
      const email = getEmail();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast(T('先填一个正确的邮箱')); return; }
      const ticket = await captcha(api);
      if (!ticket) return;
      await busy(btn, async () => {
        try {
          const r = await api('POST', '/auth/email-code', { email, purpose, ticket });
          toast(T('验证码已发送，注意查收'), 'ok');
          let left = r.cooldown || 60;
          btn.disabled = true;
          btn.textContent = left + 's';
          timer = setInterval(() => {
            left -= 1;
            if (left <= 0) { clearInterval(timer); btn.disabled = false; btn.textContent = T('重新获取'); } else btn.textContent = left + 's';
          }, 1000);
        } catch (e) { toast(e.message, 'err'); }
      });
    });
    return btn;
  }

  function loginForm(box) {
    const login = h('input', { class: 'input', autocomplete: 'username', placeholder: T('账号或邮箱') });
    const pass = h('input', { class: 'input', type: 'password', autocomplete: 'current-password', placeholder: T('密码') });
    const btn = h('button', { class: 'btn primary block', text: T('登录') });
    let needCap = false;
    const submit = () => busy(btn, async () => {
      if (!login.value.trim() || !pass.value) { toast(T('账号和密码都要填')); return; }
      let ticket = '';
      if (needCap) { ticket = await captcha(api); if (!ticket) return; }
      try {
        const r = await api('POST', '/auth/login', { login: login.value.trim(), password: pass.value, ticket });
        signedIn(r, T('欢迎回来，{1}', r.user.nickname));
      } catch (e) { if (e.code === 'need_captcha' || e.code === 'captcha_required') needCap = true; toast(e.message, 'err'); }
    });
    pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    btn.addEventListener('click', submit);
    put(box, h('h2', { text: T('登录') }),
      field(T('账号'), login), field(T('密码'), pass), btn,
      h('div', { class: 'links' }, h('a', { href: '#/reset', text: T('忘记密码') }), h('a', { class: 'strong', href: '#/register', text: T('注册账号') })));
  }

  function registerForm(box) {
    put(box, h('h2', { text: T('注册') }));
    if (!device) {
      put(box, h('div', { class: 'notice-bar', text: T('注册在游戏里完成：点悬浮球，进面板的「社区」。') }),
        h('a', { class: 'btn block', href: '#/login', text: T('已有账号，去登录') }));
      return;
    }
    const account = h('input', { class: 'input', autocomplete: 'username', maxlength: 20, placeholder: T('4 到 20 位字母、数字或下划线') });
    const nick = h('input', { class: 'input', maxlength: 16, placeholder: T('2 到 16 个字') });
    const email = h('input', { class: 'input', type: 'email', autocomplete: 'email', placeholder: 'name@example.com' });
    const code = h('input', { class: 'input', inputmode: 'numeric', maxlength: 6, placeholder: T('6 位数字') });
    const pass = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: T('至少 8 位，包含字母和数字') });
    const btn = h('button', { class: 'btn primary block', text: T('注册并登录') });
    btn.addEventListener('click', () => busy(btn, async () => {
      try {
        const r = await api('POST', '/auth/register', { account: account.value.trim(), nickname: nick.value, email: email.value.trim(), code: code.value.trim(), password: pass.value, device });
        signedIn(r, T('注册完成'));
      } catch (e) { toast(e.message, 'err'); }
    }));
    put(box, h('p', { class: 'lead', text: T('一台设备、一个网络只能注册一个账号') }),
      field(T('账号'), account), field(T('昵称'), nick), field(T('邮箱'), email),
      field(T('邮箱验证码'), h('div', { class: 'row-input' }, code, codeButton(() => email.value.trim(), 'register'))),
      field(T('密码'), pass), btn,
      h('div', { class: 'links' }, h('span'), h('a', { class: 'strong', href: '#/login', text: T('已有账号，去登录') })));
  }

  function resetForm(box) {
    const email = h('input', { class: 'input', type: 'email', autocomplete: 'email', placeholder: T('注册时用的邮箱') });
    const code = h('input', { class: 'input', inputmode: 'numeric', maxlength: 6, placeholder: T('6 位数字') });
    const pass = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: T('至少 8 位，包含字母和数字') });
    const btn = h('button', { class: 'btn primary block', text: T('重置密码') });
    btn.addEventListener('click', () => busy(btn, async () => {
      try {
        await api('POST', '/auth/reset', { email: email.value.trim(), code: code.value.trim(), password: pass.value });
        localStorage.removeItem('wzm_token');
        S.me = null;
        toast(T('密码已重置，用新密码登录吧'), 'ok');
        go('#/login');
      } catch (e) { toast(e.message, 'err'); }
    }));
    put(box, h('h2', { text: T('找回密码') }), h('p', { class: 'lead', text: T('验证码会发到你的注册邮箱') }),
      field(T('邮箱'), email), field(T('邮箱验证码'), h('div', { class: 'row-input' }, code, codeButton(() => email.value.trim(), 'reset'))),
      field(T('新密码'), pass), btn);
  }

  function dropCache() {
    for (const k in S.cache) S.cache[k].remove();
    S.cache = {};
  }
  function signedIn(r, msg) {
    localStorage.setItem('wzm_token', r.token);
    S.me = r.user;
    dropCache();
    setUnread(r.user.unread || 0);
    toast(msg, 'ok');
    go('#/');
  }

  // ---------- sticker panel ----------
  const STK = { mine: null, loading: null };
  function loadMine(force) {
    if (force) STK.mine = null;
    if (STK.mine) return Promise.resolve(STK.mine);
    if (!STK.loading) STK.loading = api('GET', '/stickers/mine').then((r) => (STK.mine = r)).finally(() => { STK.loading = null; });
    return STK.loading;
  }
  function recentStk() {
    try { return (JSON.parse(localStorage.getItem('wzm_stk_recent') || '[]') || []).filter((x) => x > 0).slice(0, 16); } catch (_) { return []; }
  }
  function pushRecent(id) {
    const a = [id].concat(recentStk().filter((x) => x !== id)).slice(0, 16);
    try { localStorage.setItem('wzm_stk_recent', JSON.stringify(a)); } catch (_) {}
  }
  // input: editable div, stickers show as images, read back as [s:id] codes
  function richInput(cls, placeholder, max) {
    const el = h('div', { class: 'rich ' + cls, contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'data-ph': placeholder, spellcheck: 'false' });
    el._max = max;
    el._range = null;
    const keep = () => {
      const sel = window.getSelection();
      if (sel.rangeCount && el.contains(sel.getRangeAt(0).startContainer)) el._range = sel.getRangeAt(0).cloneRange();
    };
    document.addEventListener('selectionchange', keep);
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      const t = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, t);
    });
    el.addEventListener('drop', (e) => e.preventDefault());
    el.addEventListener('input', () => { if (!el.textContent && !el.querySelector('img')) el.innerHTML = ''; });
    Object.defineProperty(el, 'value', {
      get() { return serialize(el).replace(/\u00a0/g, ' '); },
      set(v) { fill(el); put(el, ...String(v || '').split(/(\[s:\d{1,9}\])/).map((part) => { const m = part.match(/^\[s:(\d+)\]$/); return m ? editImg(+m[1]) : part ? document.createTextNode(part) : null; })); }
    });
    return el;
  }
  function editImg(id) {
    return h('img', { class: 'stk', src: stkUrl(id, true), alt: '', 'data-s': id, draggable: 'false' });
  }
  function serialize(root) {
    let out = '';
    root.childNodes.forEach((n, i) => {
      if (n.nodeType === 3) out += n.nodeValue;
      else if (n.nodeName === 'BR') out += '\n';
      else if (n.nodeName === 'IMG' && n.dataset.s) out += '[s:' + n.dataset.s + ']';
      else if (n.nodeType === 1) {
        const inner = serialize(n);
        out += (i > 0 && /^(DIV|P)$/.test(n.nodeName) && !out.endsWith('\n') ? '\n' : '') + (inner === '\n' ? '' : inner);
      }
    });
    return out;
  }
  function insertAt(ta, str) {
    const id = +str.match(/\d+/)[0];
    if (Array.from(ta.value).length + str.length > (ta._max || 9999)) { toast(T('字数到上限了')); return; }
    let r = ta._range;
    if (!r || !ta.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(ta); r.collapse(false); }
    r.deleteContents();
    const img = editImg(id);
    r.insertNode(img);
    r.setStartAfter(img);
    r.collapse(true);
    ta._range = r.cloneRange();
    const sel = window.getSelection();
    if (document.activeElement === ta) { sel.removeAllRanges(); sel.addRange(r); }
    ta.dispatchEvent(new Event('input'));
  }

  // Bilibili-style sticker popup: grid on top, pack switcher at the bottom, store on the far right
  function stickerPanel(ta, onChange) {
    const grid = h('div', { class: 'stk-grid' });
    const tabs = h('div', { class: 'stk-tabs' });
    const shop = h('a', { class: 'stk-tab shop', href: '#/stickers', 'aria-label': T('贴纸商店'), onclick: () => el.closest('.sheet')?.querySelector('.topbar .iconbtn')?.click() }, icon('plus'));
    const el = h('div', { class: 'stk-panel', hidden: true }, grid, h('div', { class: 'stk-bar' }, tabs, shop));
    const button = h('button', { class: 'iconbtn stk-btn', type: 'button', 'aria-label': T('贴纸') }, icon('smile'));
    let cur = 'recent', packs = [];
    function paintGrid() {
      let ids;
      if (cur === 'recent') {
        const own = new Set(packs.flatMap((p) => p.items.map((x) => x.id)));
        ids = recentStk().filter((x) => own.has(x));
        if (!ids.length) { fill(grid, h('div', { class: 'stk-empty', text: packs.length ? T('还没用过贴纸') : T('还没有贴纸包') })); return; }
      } else {
        const p = packs.find((x) => x.id === cur);
        ids = p ? p.items.map((x) => x.id) : [];
      }
      fill(grid, ids.map((id) => h('button', { class: 'stk-cell', type: 'button', onclick: () => { insertAt(ta, '[s:' + id + ']'); pushRecent(id); onChange && onChange(); } },
        h('img', { src: stkUrl(id, true), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }))));
      grid.scrollTop = 0;
    }
    function paintTabs() {
      const tab = (key, child, label) => h('button', { class: 'stk-tab' + (cur === key ? ' on' : ''), type: 'button', 'aria-label': label, onclick: () => { cur = key; paintTabs(); paintGrid(); } }, child);
      fill(tabs, tab('recent', icon('clock'), T('最近')),
        packs.map((p) => tab(p.id, p.cover ? h('img', { src: p.cover, alt: '', decoding: 'async' }) : h('span', { text: p.name.slice(0, 1) }), p.name)));
    }
    button.addEventListener('click', async () => {
      if (!el.hidden) { el.hidden = true; button.classList.remove('on'); ta.focus(); return; }
      ta.blur();
      el.hidden = false;
      button.classList.add('on');
      fill(grid, h('div', { class: 'spinner' }));
      try {
        packs = await loadMine();
        if (cur === 'recent' && !recentStk().length && packs[0]) cur = packs[0].id;
        paintTabs(); paintGrid();
      } catch (e) { fill(grid, h('div', { class: 'stk-empty', text: e.message })); }
    });
    return { el, button };
  }

  // ---------- level and check-in ----------
  function rollNumber(el, from, to) {
    if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = num(to); return; }
    const t0 = performance.now(), d = 520;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3);
      el.textContent = num(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function growCard(u) {
    const card = h('div', { class: 'grow-card' });
    function paint(g, prev) {
      const max = g.lv >= 10;
      const pct = max ? 100 : Math.max(0, Math.min(100, (g.exp - g.floor) / Math.max(1, g.next - g.floor) * 100));
      const pts = h('b', { text: num(prev ? prev.points : g.points) });
      const sign = g.signed
        ? h('span', { class: 'sign-done', text: g.streak > 1 ? T('已连签 {1} 天', g.streak) : T('已签到') })
        : h('button', { class: 'btn primary sm', onclick: (e) => doSign(e.currentTarget, g) }, T('签到'));
      const bar = h('span', { class: 'bar' }, h('i', { style: { transform: 'translateX(-' + (prev ? 100 : 100 - pct) + '%)' } }));
      fill(card,
        h('button', { class: 'grow-lv', onclick: expSheet, title: max ? '' : T('距 Lv{1} 还差 {2} 经验', g.lv + 1, num(g.next - g.exp)) },
          lvBadge(g.lv), bar, h('span', { class: 'frac', text: max ? T('已满级') : num(g.exp) + ' / ' + num(g.next) })),
        h('div', { class: 'grow-acts' },
          h('button', { class: 'gchip', onclick: pointsSheet }, icon('coin'), pts),
          h('a', { class: 'gchip', href: '#/stickers' }, icon('smile'), T('贴纸')),
          sign));
      if (prev) rollNumber(pts, prev.points, g.points);
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.firstChild.style.transform = 'translateX(-' + (100 - pct) + '%)'; }));
    }
    async function doSign(btn, g) {
      await busy(btn, async () => {
        try {
          const r = await api('POST', '/grow/sign');
          u.grow = r.grow;
          paint(r.grow, g);
          toast(T('签到成功，经验 +{1}，积分 +{2}', r.exp, r.points) + (r.lvUp ? T('，升到 Lv{1}', r.grow.lv) : ''), 'ok');
        } catch (e) {
          toast(e.message, 'err');
          if (e.code === 'signed') { u.grow.signed = true; paint(u.grow); }
        }
      });
    }
    paint(u.grow || { exp: 0, lv: 1, points: 0, floor: 0, next: 30, signed: false, streak: 0 });
    return card;
  }

  const PT_REASON = { sign: '签到', lvup: '升级奖励', sticker: '获取贴纸', admin: '后台调整' };
  const EXP_EV = { sign: '签到', post: '发帖', comment: '评论', liked: '被点赞', followed: '被关注', faved: '被收藏', applied: '配置或键位被使用', admin: '后台调整' };
  function ledgerSheet(title, path, row, head) {
    sheet(title, (inner) => {
      const list = h('div');
      const pg = pager(list, async (next) => {
        const r = await api('GET', path, { before: next || 0 });
        return { items: r.items.map((x) => ({ el: row(x) })), next: r.next, empty: T('还没有记录') };
      });
      put(inner, head ? head() : null, list, pg.foot);
      pg.more();
    });
  }
  function ledgerRow(label, sub, delta, time, voided) {
    return h('div', { class: 'ledger' + (voided ? ' void' : '') },
      h('div', { class: 'grow' }, h('div', { text: label }), h('div', { class: 't', text: (sub ? sub + '  ' : '') + fullTime(time) })),
      h('b', { class: delta > 0 ? 'up' : delta < 0 ? 'down' : '', text: (delta > 0 ? '+' : '') + delta }));
  }
  function pointsSheet() {
    ledgerSheet(T('积分明细'), '/grow/points', (x) => ledgerRow(T(PT_REASON[x.reason] || x.reason),
      x.reason === 'sign' ? T('连签 {1} 天', x.note) : x.note, x.delta, x.time));
  }
  function expSheet() {
    ledgerSheet(T('经验明细'), '/grow/exp', (x) => ledgerRow(T(EXP_EV[x.ev] || x.ev), x.void ? T('内容被删除，已扣回') : '', x.exp, x.time, x.void), () => {
      const box = h('div', { class: 'rules' }, h('div', { class: 'spinner' }));
      api('GET', '/grow/levels').then((r) => {
        const e = r.exp || {};
        const rule = (k, cap) => e[k] ? h('li', { text: T(EXP_EV[k]) + '  +' + e[k] + (cap && e[cap] ? T('，每天前 {1} 次', e[cap]) : '') }) : null;
        fill(box,
          h('div', { class: 'group-label', text: T('怎么涨经验') }),
          h('ul', null,
            e.sign ? h('li', { text: T('签到') + '  +' + e.sign[0] + '~' + e.sign[1] }) : null,
            rule('post', 'post_cap'), rule('comment', 'comment_cap'), rule('liked', 'liked_cap'), rule('followed'), rule('faved'), rule('applied')),
          h('div', { class: 'group-label', text: T('等级门槛') }),
          h('div', { class: 'lv-table' }, r.levels.map((need, i) => h('div', null, lvBadge(i + 1), h('span', { text: num(need) })))),
          h('div', { class: 'group-label', text: T('记录') }));
      }).catch(() => fill(box));
      return box;
    });
  }

  // ---------- sticker store ----------
  async function shopView() {
    const v = view();
    const pts = h('span', { class: 'pts-chip' }, icon('coin'), h('b', { text: '0' }));
    const box = h('div', { class: 'content' }, h('div', { class: 'spinner' }));
    put(v, topbar(T('贴纸商店'), { back: true, right: S.me ? pts : null }), box);
    mount(v);
    let r;
    try { r = await api('GET', '/stickers/shop'); } catch (e) { fill(box, h('div', { class: 'empty', text: e.message })); return; }
    const state = { points: r.points };
    pts.lastChild.textContent = num(r.points);
    const mine = r.items.filter((p) => p.owned), more = r.items.filter((p) => !p.owned);
    const tile = (p) => {
      const tag = h('span', { class: 'tile-tag' });
      const paintTag = () => {
        tag.className = 'tile-tag' + (p.owned ? ' own' : '');
        tag.textContent = p.owned ? T(p.preinstall ? '预装' : '已拥有') : p.price ? T('{1} 积分', num(p.price)) : T('免费');
      };
      paintTag();
      const el = h('button', { class: 'pack-tile', onclick: () => packSheet(p, state, () => { paintTag(); pts.lastChild.textContent = num(state.points); }) },
        h('span', { class: 'cover' }, p.cover ? h('img', { src: p.cover.replace('_s.webp', '.webp'), alt: '', loading: 'lazy', decoding: 'async' }) : null),
        h('span', { class: 'nm', text: WZM.LANG === 'en' && p.nameEn ? p.nameEn : p.name }),
        h('span', { class: 'cnt', text: T('{1} 张', p.count) }), tag);
      return el;
    };
    fill(box,
      !r.items.length ? h('div', { class: 'empty', text: T('商店还没有上架贴纸') }) : null,
      mine.length ? h('div', { class: 'group-label', text: T('我的贴纸') }) : null,
      mine.length ? h('div', { class: 'pack-grid' }, mine.map(tile)) : null,
      more.length ? h('div', { class: 'group-label', text: T('更多贴纸') }) : null,
      more.length ? h('div', { class: 'pack-grid' }, more.map(tile)) : null);
  }

  function packSheet(p, state, changed) {
    modal(async (box, close) => {
      box.classList.add('pack-box');
      window.addEventListener('hashchange', () => close(null), { once: true });
      const grid = h('div', { class: 'pack-preview' }, h('div', { class: 'spinner' }));
      const act = h('div', { class: 'actions' });
      put(box, h('div', { class: 'pack-head' },
        h('span', { class: 'cover' }, p.cover ? h('img', { src: p.cover, alt: '' }) : null),
        h('div', null, h('h3', { text: WZM.LANG === 'en' && p.nameEn ? p.nameEn : p.name }), h('p', { text: T('{1} 张', p.count) }))), grid, act);
      function paintAct() {
        const btns = [h('button', { class: 'btn ghost', text: T('关闭'), onclick: () => close(null) })];
        if (p.preinstall) { /* preinstalled packs need no buttons */ } else if (p.owned) btns.push(h('button', { class: 'btn danger', text: T('移除'), onclick: (e) => run(e.currentTarget, 'remove') }));
        else if (!S.me) btns.push(h('a', { class: 'btn primary', href: '#/login', onclick: () => close(null), text: T('登录后获取') }));
        else if (p.price > state.points) btns.push(h('button', { class: 'btn', disabled: true, text: T('积分不够，还差 {1}', num(p.price - state.points)) }));
        else btns.push(h('button', { class: 'btn primary', text: p.price ? T('用 {1} 积分获取', num(p.price)) : T('免费获取'), onclick: (e) => run(e.currentTarget, 'get') }));
        fill(act, btns);
      }
      async function run(btn, what) {
        if (what === 'remove' && !await confirmBox(T('移除这个贴纸包？'), p.price ? T('不退积分，再次获取要重新花 {1} 积分。', num(p.price)) : '', T('移除'), true)) return;
        await busy(btn, async () => {
          try {
            const r = await api('POST', '/stickers/packs/' + p.id + '/' + what);
            p.owned = r.owned;
            if (r.points !== undefined) state.points = r.points;
            STK.mine = null;
            toast(what === 'get' ? T('已获取，发帖和评论里可以用了') : T('已移除'), 'ok');
            paintAct(); changed();
          } catch (e) { toast(e.message, 'err'); }
        });
      }
      paintAct();
      try {
        const d = await api('GET', '/stickers/packs/' + p.id);
        fill(grid, d.items.map((x) => h('span', { class: 'cell' }, h('img', { src: stkUrl(x.id, true), alt: x.name, title: x.name, loading: 'lazy', decoding: 'async' }))));
      } catch (e) { fill(grid, h('div', { class: 'empty', text: e.message })); }
    });
  }

  // ---------- about ----------
  const BILI_SPACE = 'https://space.bilibili.com/3546919997541068';
  function copyText(v, msg) {
    const ok = () => toast(msg, 'ok');
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(ok, () => toast(v));
    else toast(v);
  }
  function aboutView() {
    if (S.cache.about) { mount(S.cache.about); return; }
    const v = view();
    v.dataset.keep = '1';
    const chipLink = (href, img, label) => h('a', { class: 'btn sm', href, target: '_blank', rel: 'noopener' }, h('img', { class: 'ico', src: img, alt: '' }), label);
    const chipCopy = (val, img, label, msg) => h('button', { class: 'btn sm', onclick: () => copyText(val, msg) }, h('img', { class: 'ico', src: img, alt: '' }), label);
    const person = (img, name, role, text, links) => h('div', { class: 'about-who' },
      h('img', { class: 'face', src: img, alt: '', width: 56, height: 56, loading: 'lazy' }),
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, h('b', { text: name }), h('span', { text: role })), h('p', { text: text }), h('div', { class: 'links' }, links)));
    const spGrid = h('div', { class: 'sp-grid' }, h('div', { class: 'spinner' }));
    put(v, topbar(T('关于')), h('div', { class: 'content about' },
      h('section', null, h('h2', { text: T('作者') }),
        person('/assets/a-4k.webp', 'Pixel Gamer 4k', T('原作者'), T('4.5.2 离线版的原作者。本体逆向、离线启动、本地开房等都出自他的工作。'),
          [chipLink('https://x.com/4k_isn', '/about/icons/x.png', '@4k_isn')]),
        person('/assets/a-tomato.webp', T('番茄酱诶'), T('中文改版'), T('维护这个中文改版，负责热更新、实验性功能、崩溃恢复和汉化。'),
          [chipCopy('3758208070', '/about/icons/qq.png', '3758208070', T('QQ 号已复制')), chipLink('https://b23.tv/s2fNWzc', '/about/icons/bilibili.png', 'Bilibili')])),
      h('section', null, h('h2', { text: T('QQ 群') }),
        person('/assets/logo.jpg?v=3', T('WZM 离线版交流群'), '1135093006', T('提问、反馈问题、第一时间知道新版本。'),
          [chipCopy('1135093006', '/about/icons/qq.png', T('复制群号'), T('群号已复制')), chipLink('https://qm.qq.com/q/hPdS5cKQMw', '/about/icons/qq.png', T('加入群聊'))])),
      h('section', null, h('h2', { text: T('充电赞助') }),
        h('p', { class: 'lead', text: T('感谢在 B 站给俺充电的小伙伴') }), spGrid,
        h('a', { class: 'btn primary sp-go', href: BILI_SPACE, target: '_blank', rel: 'noopener' }, icon('bili'), T('去 B 站充电'))),
      h('section', null, h('h2', { text: T('声明') }),
        h('p', { class: 'lead', text: T('免费分享，禁止倒卖。《使命召唤》版权归 Activision 所有，本项目与官方无关，仅分享学习作用。') }))));
    S.cache.about = v;
    mount(v);
    fetch('/sponsors.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
      const a = (d && d.list || []).slice().sort((x, y) => ((+y.months || 0) - (+x.months || 0)) || String(y.last_seen || '').localeCompare(String(x.last_seen || '')));
      fill(spGrid, a.length ? a.map((s) => h('a', { class: 'sp', href: 'https://space.bilibili.com/' + s.mid, target: '_blank', rel: 'noopener', title: s.name },
        h('img', { src: s.face, alt: '', width: 48, height: 48, loading: 'lazy', decoding: 'async' }), h('span', { text: s.name })))
        : h('div', { class: 'empty', text: T('名单还是空的') }));
    }).catch(() => fill(spGrid, h('div', { class: 'empty', text: T('名单暂时加载不了') })));
  }

  // ---------- nav ----------
  // top group is content, bottom group is personal, whitespace in between
  const NAV = [['#/', 'home', '广场'], ['#/follow', 'users', '关注'], ['#/config', 'sliders', '配置'], ['#/keymap', 'pad', '键位'], ['#/gun', 'gun', '枪械'], ['#/bug', 'bug', '反馈'], null, ['#/letters', 'mail', '信件'], ['#/me', 'user', '我的'], ['#/about', 'info', '关于']];
  const navEls = {};
  function buildRail() {
    fill(rail, inGame
      ? h('button', { class: 'iconbtn rail-top', 'aria-label': T('关闭'), onclick: closeCommunity }, icon('close'))
      : h('img', { class: 'brand rail-top', src: '/assets/logo.jpg?v=3', alt: '' }));
    for (const it of NAV) {
      if (!it) { rail.appendChild(h('div', { class: 'gap' })); continue; }
      const [hash, ic, label] = it;
      const badge = hash === '#/letters' ? h('span', { class: 'count-dot', hidden: true }) : null;
      const el = h('a', { class: 'nav-item', href: hash, title: T(label), 'aria-label': T(label), onclick: (e) => {
        if (location.hash === hash || (hash === '#/' && !location.hash)) { e.preventDefault(); stage.querySelector('.view:not([hidden])')?.scrollTo({ top: 0, behavior: 'smooth' }); }
      } }, h('span', { class: 'pill' }, icon(ic), badge), h('span', { text: T(label) }));
      el._badge = badge;
      navEls[hash] = el;
      rail.appendChild(el);
    }
  }
  function setUnread(n) {
    S.unread = n;
    const b = navEls['#/letters'] && navEls['#/letters']._badge;
    if (b) { b.hidden = !n; b.textContent = n > 99 ? '99+' : String(n); }
  }
  function markNav(hash) {
    const top = '#/' + (hash.split('/')[1] || '');
    const key = navEls[top] ? top : top === '#/stickers' ? '#/me' : top === '#/search' ? '' : '#/';
    for (const k in navEls) navEls[k].classList.toggle('on', k === key);
  }

  S.navCount = -1;
  function render() {
    S.navCount++;
    const hash = location.hash || '#/';
    markNav(hash);
    const m = hash.match(/^#\/(\w+)?(?:\/(\d+))?(?:\/(\w+))?/) || [];
    const [, page, id, sub] = m;
    switch (page) {
      case 'post': return postView(+id, sub === 'c');
      case 'user': return userView(+id);
      case 'me': return meView();
      case 'letters': return lettersView();
      case 'follow': case 'bug': case 'config': case 'keymap': case 'gun': return feedView(page);
      case 'search': return searchView();
      case 'stickers': return shopView();
      case 'about': return aboutView();
      case 'login': return authView('login');
      case 'register': return authView('register');
      case 'reset': return authView('reset');
      default: return feedView('feed');
    }
  }

  async function boot() {
    buildRail();
    if (localStorage.getItem('wzm_token')) {
      try { S.me = await api('GET', '/me'); setUnread(S.me.unread); } catch (e) { if (e.status === 403) toast(e.message, 'err'); S.me = null; }
    }
    window.addEventListener('hashchange', render);
    render();
    const poll = () => { if (S.me && !document.hidden) api('GET', '/me/unread').then((r) => setUnread(r.letters)).catch(() => {}); };
    setInterval(poll, 60000);
    document.addEventListener('visibilitychange', poll);
  }
  boot();
})();
