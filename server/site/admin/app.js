(function () {
  'use strict';
  const { h, put, fill, icon, toast, modal, confirmBox, ago, fullTime, num, bytes, avatar, client, busy } = WZM;
  const api = client('/api/v1', 'wzm_admin');
  const app = document.getElementById('app');
  let me = null;

  // sidebar: fixed on desktop, slides in from the left on phone and tablet, same entries and order
  const PAGES = [
    ['#/', 'grid', '概览'], ['#/review', 'check', '审核'], ['#/posts', 'doc', '帖子'], ['#/users', 'users', '用户'],
    ['#/grow', 'bolt', '等级积分'], ['#/stickers', 'smile', '贴纸商城'], ['#/feedback', 'bug', '反馈'], ['#/notices', 'bell', '公告'], ['#/site', 'home', '官网'], ['#/texts', 'edit', '面板文字'], ['#/settings', 'gear', '设置']
  ];
  const badges = [];
  let pendingTotal = 0;

  function currentKey(hash) {
    const keys = PAGES.map((p) => p[0]).filter((k) => k === '#/' ? hash === '#/' || hash === '' : hash.startsWith(k));
    return keys.sort((a, b) => b.length - a.length)[0] || '#/';
  }
  function navLink(k, ic, label, on) {
    const badge = k === '#/review' ? h('span', { class: 'nbadge', hidden: !pendingTotal || null, text: pendingTotal > 99 ? '99+' : String(pendingTotal) }) : null;
    if (badge) badges.push(badge);
    return h('a', { href: k, class: 'side-item' + (on ? ' on' : ''), 'aria-current': on ? 'page' : null }, h('span', { class: 'ic' }, icon(ic)), h('span', { class: 'lb', text: label }), badge);
  }

  // drawer: scrim tap, Esc or a left swipe closes it
  function drawer(shellEl, side) {
    const set = (open) => {
      shellEl.classList.toggle('open', open);
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) side.focus({ preventScroll: true });
    };
    let x0 = null;
    side.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    side.addEventListener('pointerup', (e) => { if (x0 !== null && x0 - e.clientX > 60) set(false); x0 = null; });
    side.addEventListener('pointercancel', () => { x0 = null; });
    document.onkeydown = (e) => { if (e.key === 'Escape' && shellEl.classList.contains('open')) set(false); };
    return set;
  }

  function shell(title, body, opts) {
    opts = opts || {};
    const on = currentKey(location.hash || '#/');
    badges.length = 0;
    document.body.style.overflow = '';
    const side = h('aside', { class: 'a-side', tabindex: '-1', 'aria-label': '导航' },
      h('div', { class: 'brand' }, h('img', { src: '/about/tomato_192.png', alt: '' }), h('span', { text: 'WZM 管理' })),
      PAGES.map(([k, ic, label]) => navLink(k, ic, label, on === k)),
      h('div', { class: 'grow' }),
      h('a', { href: '#/logout', class: 'side-item' }, h('span', { class: 'ic' }, icon('logout')), h('span', { class: 'lb', text: '退出' })));
    const scrim = h('div', { class: 'a-scrim' });
    const dot = h('i', { class: 'dot', hidden: !pendingTotal || null });
    badges.push(dot);
    const shellEl = h('div', { class: 'a-shell' }, side, scrim);
    const toggle = drawer(shellEl, side);
    scrim.addEventListener('click', () => toggle(false));
    side.addEventListener('click', (e) => { if (e.target.closest('a')) toggle(false); });
    put(shellEl, h('div', { class: 'a-main' },
      h('header', { class: 'a-top' },
        opts.back
          ? h('button', { class: 'iconbtn', 'aria-label': '返回', onclick: () => history.length > 1 ? history.back() : (location.hash = opts.back) }, icon('back'))
          : h('button', { class: 'iconbtn menu-btn', 'aria-label': '菜单', onclick: () => toggle(true) }, icon('menu'), dot),
        h('h1', { text: title }), opts.right || null),
      h('div', { class: 'a-body' + (opts.wide ? ' wide' : '') }, body)));
    fill(app, shellEl);
    window.scrollTo(0, 0);
  }
  function setPending(n) {
    pendingTotal = n;
    for (const b of badges) { b.hidden = !n; if (b.tagName !== 'I') b.textContent = n > 99 ? '99+' : String(n); }
  }
  async function refreshPending() {
    try { const s = await api('GET', '/admin/stats'); setPending(s.pendingPosts + s.pendingComments + s.openReports); } catch (_) {}
  }
  function card(title, ...kids) {
    return h('section', { class: 'card' }, title ? h('h2', null, title) : null, ...kids);
  }
  function loading() { return h('div', { class: 'spinner' }); }
  function fail(e) { return h('div', { class: 'empty', text: e.message }); }

  // ---------- login ----------
  function loginView() {
    const user = h('input', { class: 'input', autocomplete: 'username', placeholder: '管理员账号' });
    const pass = h('input', { class: 'input', type: 'password', autocomplete: 'current-password', placeholder: '密码' });
    const btn = h('button', { class: 'btn primary block', text: '登录' });
    const go = () => busy(btn, async () => {
      if (!user.value.trim() || !pass.value) { toast('账号和密码都要填'); return; }
      try {
        const r = await api('POST', '/admin/login', { username: user.value.trim(), password: pass.value });
        localStorage.setItem('wzm_admin', r.token);
        me = { username: r.username };
        toast('欢迎回来', 'ok');
        location.hash = '#/';
        render();
      } catch (e) { toast(e.message, 'err'); }
    });
    pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    btn.addEventListener('click', go);
    fill(app, h('div', { class: 'login-wrap' }, h('div', { class: 'login' },
      h('img', { class: 'logo', src: '/about/tomato_192.png', alt: '' }), h('h1', { text: 'WZM 管理' }), h('p', { text: '社区、公告和官网设置' }),
      h('label', { class: 'field' }, h('span', { text: '账号' }), user), h('label', { class: 'field' }, h('span', { text: '密码' }), pass), btn)));
  }

  // ---------- overview ----------
  async function dashView() {
    const body = h('div', null, loading());
    shell('概览', body);
    try {
      const s = await api('GET', '/admin/stats');
      setPending(s.pendingPosts + s.pendingComments + s.openReports);
      const used = s.imageBytes, free = s.diskFree;
      fill(body, 
        s.pendingPosts + s.pendingComments + s.openReports ? h('a', { class: 'todo', href: '#/review' },
          h('span', { class: 'ic' }, icon('check')),
          h('div', { class: 'grow' }, h('div', { class: 't1', text: '有内容在等你审核' }),
            h('div', { class: 't2', text: [s.pendingPosts ? s.pendingPosts + ' 条帖子' : '', s.pendingComments ? s.pendingComments + ' 条评论' : '', s.openReports ? s.openReports + ' 条举报' : ''].filter(Boolean).join('，') })),
          icon('back', 'flip')) : null,
        h('div', { class: 'tiles' },
          tile('待审核', num(s.pendingPosts + s.pendingComments), s.openReports ? h('span', null, '举报 ', h('b', { class: 'warn', text: String(s.openReports) })) : '没有举报'),
          tile('未处理反馈', num(s.openBugs), h('a', { href: '#/feedback', text: '去看看' })),
          tile('用户', num(s.users), s.usersToday ? h('span', null, '今天 ', h('b', { text: '+' + s.usersToday })) : '今天没有新用户'),
          tile('帖子', num(s.posts), s.postsToday ? h('span', null, '今天 ', h('b', { text: '+' + s.postsToday })) : '今天没有新帖'),
          tile('评论', num(s.comments), s.commentsToday ? h('span', null, '今天 ', h('b', { text: '+' + s.commentsToday })) : '今天没有新评论'),
          tile('已封禁', num(s.banned), '个账号')),
        card(h('span', null, '存储空间'), h('div', { class: 'kv' },
          h('dt', { text: '社区图片' }), h('dd', { text: bytes(used) }),
          h('dt', { text: '磁盘剩余' }), h('dd', { text: free ? bytes(free) : '未知' })),
          h('div', { class: 'bar' }, h('i', { style: { width: Math.min(100, free ? used / (used + free) * 100 : 0).toFixed(1) + '%' } })),
),
        card(h('span', null, '当前公告', h('small', null, h('a', { href: '#/notices', text: '管理' }))),
          s.notice ? h('div', { class: 'notice-item' }, h('div', { class: 'txt', text: s.notice.content }), h('div', { class: 'foot', text: fullTime(+s.notice.created_at) })) : h('div', { class: 'empty', style: { padding: '20px' }, text: '还没有发布公告' })),
        card('最近操作', s.log.length ? s.log.map((l) => h('div', { class: 'u-row' }, h('div', { class: 'grow' }, h('div', { class: 't1', text: ACTION[l.action] || l.action }), h('div', { class: 't2' }, l.detail ? h('span', { text: l.detail }) : null, h('span', { class: 'mono', text: l.ip }))), h('span', { class: 'c-meta', text: ago(+l.created_at) })))
          : h('div', { class: 'empty', style: { padding: '20px' }, text: '暂无记录' })));
    } catch (e) { fill(body, fail(e)); }
  }
  const ACTION = { review_ok: '审核通过', review_reject: '审核拒绝', pin: '置顶帖子', unpin: '取消置顶', report_remove: '举报属实并删除', report_dismiss: '驳回举报', bug_state: '更新反馈状态', model_add: '补充机型', model_del: '删除机型', review_rule: '修改审核规则', login: '登录后台', password: '修改后台密码', ban: '封禁账号', unban: '解封账号', delete_post: '删除帖子', delete_comment: '删除评论', notice_add: '发布公告', notice_edit: '编辑公告', notice_delete: '删除公告', smtp: '修改邮件设置', smtp_test: '发送测试邮件', register_rule: '修改注册规则', site_pack: '修改启动页参数', site_downloads: '修改下载按钮', site_display: '修改显示版本', site_testers: '修改测试人员', site_icon: '更换悬浮球图标', texts: '修改面板文字',
    grow_rule: '修改等级积分规则', grow_user: '调整用户经验积分', sticker_up: '上架贴纸', sticker_edit: '修改贴纸包', sticker_item_del: '删除单张贴纸', sticker_del: '删除贴纸包' };
  function tile(k, v, s) { return h('div', { class: 'tile' }, h('div', { class: 'k', text: k }), h('div', { class: 'v', text: v }), h('div', { class: 's' }, s)); }

  // ---------- users ----------
  const U = { q: '', filter: '', page: 0 };
  async function usersView() {
    const list = h('div', null, loading());
    const q = h('input', { class: 'input', placeholder: '账号、昵称、邮箱、IP、设备 ID', value: U.q, type: 'search' });
    const run = () => { U.q = q.value.trim(); U.page = 0; load(); };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    const chips = [['', '全部'], ['banned', '已封禁']].map(([k, l]) => h('button', { class: 'chip' + (U.filter === k ? ' on' : ''), text: l, onclick: () => { U.filter = k; U.page = 0; chips.forEach((c, i) => c.classList.toggle('on', ['', 'banned'][i] === k)); load(); } }));
    shell('用户', [h('div', { class: 'search' }, q, h('button', { class: 'btn', onclick: run }, icon('search'))), h('div', { class: 'filters' }, chips), card(null, list)]);
    async function load() {
      fill(list, loading());
      try {
        const r = await api('GET', '/admin/users', { q: U.q, filter: U.filter, page: U.page });
        if (!r.items.length) { fill(list, h('div', { class: 'empty', text: '没有找到用户' })); return; }
        fill(list, ...r.items.map((u) => h('a', { class: 'u-row', href: '#/users/' + u.id }, avatar(u, 40),
          h('div', { class: 'grow' }, h('div', { class: 't1' }, h('b', { text: u.nickname }), h('span', { class: 'tag gray', text: 'Lv' + u.lv }), u.dev ? h('span', { class: 'tag gold', text: '开发者' }) : null, u.banned ? h('span', { class: 'tag red', text: '已封禁' }) : null),
            h('div', { class: 't2' }, h('span', { text: u.account }), h('span', { text: u.email }))),
          h('span', { class: 'c-meta', text: fullTime(u.joined, true) }))),
          pagerEl(r, (p) => { U.page = p; load(); }));
      } catch (e) { fill(list, fail(e)); }
    }
    load();
  }
  function pagerEl(r, goPage) {
    const pages = Math.max(1, Math.ceil(r.total / 20));
    if (pages <= 1) return h('div', { class: 'pager', text: '共 ' + r.total + ' 条' });
    return h('div', { class: 'pager' },
      h('button', { class: 'btn sm', disabled: r.page <= 0 || null, onclick: () => goPage(r.page - 1) }, '上一页'),
      h('span', { text: (r.page + 1) + ' / ' + pages + '，共 ' + r.total + ' 条' }),
      h('button', { class: 'btn sm', disabled: r.page >= pages - 1 || null, onclick: () => goPage(r.page + 1) }, '下一页'));
  }

  async function userDetail(id) {
    const body = h('div', null, loading());
    shell('用户详情', body, { back: '#/users' });
    let u;
    try { u = await api('GET', '/admin/users/' + id); } catch (e) { fill(body, fail(e)); return; }
    const actions = h('div', { class: 'form-actions' });
    if (!u.dev) {
      put(actions, u.banned
        ? h('button', { class: 'btn primary', text: '解除封禁', onclick: (e) => busy(e.currentTarget, async () => {
          if (!await confirmBox('解除封禁？', '同时会解除这台设备的注册限制。', '解除')) return;
          try { await api('POST', '/admin/users/' + id + '/unban'); toast('已解除封禁', 'ok'); userDetail(id); } catch (er) { toast(er.message, 'err'); }
        }) })
        : h('button', { class: 'btn danger', text: '封禁账号', onclick: () => banDialog(u) }));
    }
    fill(body, 
      card(null, h('div', { class: 'c-head' }, avatar(u, 56), h('div', { class: 'grow' },
        h('div', { class: 't1', style: { display: 'flex', gap: '6px', alignItems: 'center', fontSize: '17px', fontWeight: '600' } }, u.nickname, u.dev ? h('span', { class: 'tag gold', text: '开发者' }) : null, u.banned ? h('span', { class: 'tag red', text: '已封禁' }) : null),
        h('div', { class: 'c-meta', text: u.bio || '没有简介' }))),
        u.banned && u.banReason ? h('p', { class: 'hint', style: { color: '#ff8b8e' }, text: '封禁原因：' + u.banReason }) : null,
        actions),
      card('账号信息', h('dl', { class: 'kv' },
        kv('ID', String(u.id)), kv('账号', u.account), kv('邮箱', u.email), kv('注册时间', fullTime(u.joined)), kv('最近登录', u.lastLogin ? fullTime(u.lastLogin) : '无'),
        kv('设备型号', u.model || '无'), kv('设备 ID', u.device ? u.device + (u.deviceBanned ? '（已拉黑）' : '') : '无', true), kv('注册 IP', u.regIp || '无', true), kv('最近 IP', u.lastIp || '无', true),
        kv('帖子 / 评论', u.posts + ' / ' + u.comments))),
      card(h('span', null, '等级与积分', h('small', null, h('button', { class: 'linkbtn', text: '调整', onclick: () => growDialog(u, () => userDetail(id)) }))), h('dl', { class: 'kv' },
        kv('等级', 'Lv' + u.lv), kv('总经验', num(u.exp)), kv('积分', num(u.points)))),
      card('最近帖子', u.recent.length ? u.recent.map((p) => postRow(p)) : h('div', { class: 'empty', style: { padding: '20px' }, text: '还没有发过帖子' })));
  }
  function kv(k, v, mono) { return [h('dt', { text: k }), h('dd', { class: mono ? 'mono' : '', text: v })]; }

  function banDialog(u) {
    modal((box, close) => {
      const reason = h('input', { class: 'input', maxlength: 100, placeholder: '例如：刷屏广告' });
      const dev = h('input', { type: 'checkbox', checked: true });
      const hide = h('input', { type: 'checkbox' });
      const ok = h('button', { class: 'btn danger', text: '封禁' });
      ok.addEventListener('click', () => busy(ok, async () => {
        try {
          await api('POST', '/admin/users/' + u.id + '/ban', { reason: reason.value, device: dev.checked ? '1' : '0', hide: hide.checked ? '1' : '0' });
          close(true);
          toast('已封禁', 'ok');
          userDetail(u.id);
        } catch (e) { toast(e.message, 'err'); }
      }));
      put(box, h('h3', { text: '封禁 ' + u.nickname }),
        h('label', { class: 'field' }, h('span', { text: '原因（用户登录时能看到）' }), reason),
        switchRow(dev, '同时拉黑这台设备', '这台设备以后不能再注册新账号'),
        switchRow(hide, '隐藏他的全部帖子', '帖子不会删除，解封后需要手动处理'),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', text: '取消', onclick: () => close(false) }), ok));
    });
  }
  function switchRow(input, t, d) {
    return h('label', { class: 'switch-row' }, h('div', { class: 'grow' }, h('div', { class: 't', text: t }), d ? h('div', { class: 'd', text: d }) : null), h('span', { class: 'switch' }, input, h('i')));
  }

  // ---------- posts and comments ----------
  const KIND = { post: '帖子', bug: '反馈', config: '配置', keymap: '键位', gun: '枪械' };
  const STATUS = { pending: ['审核中', 'gray'], rejected: ['未通过', 'red'] };
  function metaLine(p) {
    return h('div', { class: 'c-meta row' },
      h('span', { text: fullTime(p.time) }),
      p.device ? h('span', { class: 'dev' }, icon('phone'), h('span', { text: p.device })) : null,
      p.likes !== undefined ? h('span', { text: '赞 ' + p.likes }) : null,
      p.comments !== undefined ? h('span', { text: '评论 ' + p.comments }) : null);
  }
  function tags(p) {
    return [
      p.kind && p.kind !== 'post' ? h('span', { class: 'tag gray', text: KIND[p.kind] }) : null,
      p.pinned ? h('span', { class: 'tag gold', text: '置顶' }) : null,
      STATUS[p.status] ? h('span', { class: 'tag ' + STATUS[p.status][1], text: STATUS[p.status][0] }) : null,
      p.reports ? h('span', { class: 'tag red', text: '被举报 ' + p.reports }) : null,
      p.kind === 'bug' ? h('span', { class: 'tag ' + (p.bugState === 2 ? 'green' : 'gold'), text: ['待处理', '处理中', '已修复'][p.bugState || 0] }) : null];
  }
  function configBox(meta) {
    if (!meta || !meta.cfg) return null;
    const keys = Object.keys(meta.cfg);
    return h('div', { class: 'cfg-box' },
      h('div', { class: 'cfg-head' }, h('b', { text: meta.title || '面板配置' }), h('span', { text: keys.length + ' 项' + (meta.ver ? '，脚本 ' + meta.ver : '') })),
      h('div', { class: 'cfg-list' }, keys.slice(0, 12).map((k) => h('span', { text: (meta.names && meta.names[k]) || (k + ' = ' + meta.cfg[k]) }))),
      keys.length > 12 ? h('div', { class: 'c-meta', text: '还有 ' + (keys.length - 12) + ' 项' }) : null);
  }
  function keymapBox(meta) {
    if (!meta) return null;
    const scr = meta.screen && meta.screen.w ? meta.screen.w + '×' + meta.screen.h : '屏幕未知';
    return h('div', { class: 'cfg-box' },
      h('div', { class: 'cfg-head' }, h('b', { text: meta.title || '自定义键位' }),
        h('span', { text: [scr, (meta.count || 0) + ' 个文件', meta.ver ? '脚本 ' + meta.ver : ''].filter(Boolean).join('，') })));
  }
  function gunBox(meta) {
    if (!meta || !meta.g) return null;
    const g = meta.g, nm = meta.names || {};
    const att = Object.keys(g).filter((k) => /^attachmentSetup\.\d+\.attachmentLootID$/.test(k) && g[k] > 0).map((k) => nm[k] || '#' + g[k]);
    return h('div', { class: 'cfg-box' },
      h('div', { class: 'cfg-head' }, h('b', { text: meta.title || nm.weaponLootID || '枪械 #' + g.weaponLootID }),
        h('span', { text: [meta.bp, att.length + ' 个配件', meta.ver ? '脚本 ' + meta.ver : ''].filter(Boolean).join('，') })),
      att.length ? h('div', { class: 'cfg-list' }, att.map((t) => h('span', { text: t }))) : null);
  }
  function postRow(p, opts) {
    opts = opts || {};
    const row = h('div', { class: 'c-row' + (opts.select ? ' selectable' : '') },
      opts.select || null,
      h('div', { class: 'c-main' },
        h('div', { class: 'c-head' }, avatar(p.user, 32), h('div', { class: 'grow' },
          h('div', { class: 't1 nm' }, h('span', { text: p.user.nickname }), p.user.dev ? h('span', { class: 'tag gold', text: '开发者' }) : null, tags(p)),
          metaLine(p)),
          opts.tools || null),
        p.content ? h('div', { class: 'c-text', text: p.content }) : null,
        p.kind === 'config' ? configBox(p.meta) : null,
        p.kind === 'keymap' ? keymapBox(p.meta) : null,
        p.kind === 'gun' ? gunBox(p.meta) : null,
        p.images && p.images.length ? h('div', { class: 'c-pics' }, p.images.map((im) => h('a', { href: im.url, target: '_blank', rel: 'noopener' }, h('img', { src: im.thumb, alt: '', loading: 'lazy' })))) : null,
        opts.foot || null));
    return row;
  }
  function delBtn(path, what, after) {
    return h('button', { class: 'iconbtn', 'aria-label': '删除', title: '删除', onclick: async (e) => {
      e.stopPropagation();
      if (!await confirmBox('删除这条' + what + '？', what === '评论' ? '它下面的回复也会一起删除。' : '前台会立即消失。', '删除', true)) return;
      try { await api('DELETE', path); toast('已删除', 'ok'); after(); } catch (er) { toast(er.message, 'err'); }
    } }, icon('trash'));
  }

  const C = { tab: 'posts', kind: '', q: '', page: 0 };
  async function postsView() {
    const list = h('div', null, loading());
    const q = h('input', { class: 'input', type: 'search', placeholder: C.tab === 'posts' ? '内容、昵称或账号' : '评论内容', value: C.q });
    const run = () => { C.q = q.value.trim(); C.page = 0; load(); };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    const tabs = [['posts', '帖子'], ['comments', '评论']].map(([k, l]) => h('button', { class: 'seg-btn' + (C.tab === k ? ' on' : ''), text: l, onclick: () => { C.tab = k; C.page = 0; C.q = ''; postsView(); } }));
    const kinds = C.tab === 'posts' ? [['', '全部'], ['post', '普通帖'], ['bug', '反馈'], ['config', '配置'], ['keymap', '键位'], ['gun', '枪械'], ['pinned', '置顶']].map(([k, l]) => h('button', { class: 'chip' + (C.kind === k ? ' on' : ''), text: l, onclick: () => { C.kind = k; C.page = 0; postsView(); } })) : null;
    shell('帖子', [h('div', { class: 'toolbar' }, h('div', { class: 'seg' }, tabs), h('div', { class: 'search' }, q, h('button', { class: 'btn', onclick: run }, icon('search')))),
      kinds ? h('div', { class: 'filters' }, kinds) : null, card(null, list)], { wide: true });
    async function load() {
      fill(list, loading());
      try {
        const qs = { q: C.q, page: C.page };
        if (C.tab === 'posts' && C.kind === 'pinned') qs.pinned = '1'; else if (C.tab === 'posts') qs.kind = C.kind;
        const r = await api('GET', '/admin/' + C.tab, qs);
        if (!r.items.length) { fill(list, h('div', { class: 'empty', text: '没有内容' })); return; }
        fill(list, ...r.items.map((it) => {
          if (C.tab === 'comments') return postRow({ ...it, images: it.image ? [it.image] : [], comments: it.replies }, { tools: delBtn('/admin/comments/' + it.id, '评论', load) });
          const pin = it.status === 'ok' ? h('button', { class: 'btn sm ghost', text: it.pinned ? '取消置顶' : '置顶', onclick: (e) => busy(e.currentTarget, async () => {
            try { await api('POST', '/admin/posts/' + it.id + '/pin', { on: it.pinned ? '0' : '1' }); toast(it.pinned ? '已取消置顶' : '已置顶，广场最上面会显示', 'ok'); load(); } catch (er) { toast(er.message, 'err'); }
          }) }) : null;
          return postRow(it, { tools: h('div', { class: 'row-tools' }, pin, delBtn('/admin/posts/' + it.id, '帖子', load)) });
        }), pagerEl(r, (p) => { C.page = p; load(); }));
      } catch (e) { fill(list, fail(e)); }
    }
    load();
  }

  // ---------- review ----------
  const RV = { tab: 'posts' };
  const REJECT = ['广告或引流', '内容重复', '与游戏无关', '违规图片', '辱骂或引战'];
  const REPORT = { spam: '广告刷屏', abuse: '辱骂引战', porn: '色情低俗', cheat: '外挂诈骗', other: '其他' };
  async function reviewView() {
    const body = h('div', null, loading());
    const segs = h('div', { class: 'seg' });
    shell('审核', [segs, body], { wide: true });
    const picked = new Set();
    const bar = h('div', { class: 'batch', hidden: true });
    function paintTabs(c) {
      fill(segs, ...[['posts', '帖子', c.posts], ['comments', '评论', c.comments], ['reports', '举报', c.reports]].map(([k, l, n]) =>
        h('button', { class: 'seg-btn' + (RV.tab === k ? ' on' : ''), onclick: () => { RV.tab = k; reviewView(); } }, l, n ? h('span', { class: 'cnt', text: String(n) }) : null)));
      setPending(c.posts + c.comments + c.reports);
    }
    function paintBar() {
      bar.hidden = !picked.size;
      fill(bar, h('span', { class: 'grow', text: '已选 ' + picked.size + ' 条' }),
        h('button', { class: 'btn sm ghost', text: '拒绝', onclick: () => decide([...picked], false) }),
        h('button', { class: 'btn sm primary', text: '通过', onclick: () => decide([...picked], true) }));
    }
    async function decide(ids, ok, reason) {
      if (!ok && reason === undefined) { reason = await askReason(ids.length); if (reason === null) return; }
      try {
        const r = await api('POST', '/admin/review', { type: RV.tab === 'posts' ? 'post' : 'comment', action: ok ? 'ok' : 'reject', ids, reason: reason || '' });
        toast((ok ? '已通过 ' : '已拒绝 ') + r.done + ' 条', 'ok');
        ids.forEach((id) => picked.delete(id));
        load();
      } catch (e) { toast(e.message, 'err'); }
    }
    async function load() {
      try {
        if (RV.tab === 'reports') {
          const [rows, c] = await Promise.all([api('GET', '/admin/reports'), api('GET', '/admin/review', { type: 'posts' })]);
          paintTabs(c.counts);
          fill(body, rows.length ? card(null, rows.map(reportRow)) : h('div', { class: 'empty big' }, icon('check'), h('div', { text: '没有待处理的举报' })));
          return;
        }
        const r = await api('GET', '/admin/review', { type: RV.tab });
        paintTabs(r.counts);
        picked.clear();
        paintBar();
        if (!r.items.length) { fill(body, h('div', { class: 'empty big' }, icon('check'), h('div', { text: '都审完了' }))); return; }
        const rows = r.items.map((it) => {
          const cb = h('input', { type: 'checkbox', class: 'pick', onchange: () => { cb.checked ? picked.add(it.id) : picked.delete(it.id); paintBar(); } });
          const foot = h('div', { class: 'review-acts' },
            RV.tab === 'comments' && it.postExcerpt ? h('div', { class: 'c-meta grow', text: '评论在：' + it.postExcerpt }) : h('div', { class: 'grow' }),
            h('button', { class: 'btn sm ghost', text: '拒绝', onclick: () => decide([it.id], false) }),
            h('button', { class: 'btn sm primary', text: '通过', onclick: () => decide([it.id], true) }));
          const data = RV.tab === 'posts' ? it : { ...it, images: it.image ? [it.image] : [] };
          const el = postRow(data, { select: cb, foot });
          el.tabIndex = 0;
          el.dataset.id = it.id;
          return el;
        });
        fill(body, card(null, rows), bar);
        if (rows[0] && window.matchMedia('(min-width: 1024px)').matches) rows[0].focus();
      } catch (e) { fill(body, fail(e)); }
    }
    body.onkeydown = (e) => {
      const row = e.target.closest && e.target.closest('.c-row');
      if (!row || e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
      const id = +row.dataset.id;
      if (e.key === 'a' || e.key === 'A') { e.preventDefault(); decide([id], true); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); decide([id], false); }
      else if (e.key === 'ArrowDown' && row.nextElementSibling) { e.preventDefault(); row.nextElementSibling.focus(); }
      else if (e.key === 'ArrowUp' && row.previousElementSibling) { e.preventDefault(); row.previousElementSibling.focus(); }
    };
    load();

    function reportRow(r) {
      const it = r.item;
      const head = h('div', { class: 'rep-head' }, h('span', { class: 'tag red', text: r.count + ' 人举报' }),
        r.reasons.map((x) => h('span', { class: 'tag gray', text: REPORT[x] || x })), h('span', { class: 'c-meta', text: ago(r.time) }));
      const act = async (action) => {
        if (action === 'remove' && !await confirmBox('删除被举报的' + (r.type === 'post' ? '帖子' : '评论') + '？', '举报会一起标为已处理。', '删除', true)) return;
        try { await api('POST', '/admin/reports', { type: r.type, id: r.id, action }); toast(action === 'remove' ? '已删除' : '已驳回', 'ok'); load(); } catch (e) { toast(e.message, 'err'); }
      };
      const foot = h('div', { class: 'review-acts' },
        r.notes.length ? h('div', { class: 'c-meta grow', text: '补充：' + r.notes.join('；') }) : h('div', { class: 'grow' }),
        h('button', { class: 'btn sm ghost', text: '驳回', onclick: () => act('dismiss') }),
        h('button', { class: 'btn sm danger', text: '删除内容', onclick: () => act('remove') }));
      if (!it) return h('div', { class: 'c-row' }, head, h('div', { class: 'c-meta', text: '内容已经不存在了' }), foot);
      const data = r.type === 'post' ? it : { ...it, images: it.image ? [it.image] : [] };
      return h('div', { class: 'rep' }, head, postRow(data, { foot }));
    }
  }
  function askReason(n) {
    return modal((box, close) => {
      const inp = h('input', { class: 'input', maxlength: 60, placeholder: '写给作者看的理由，可不填' });
      put(box, h('h3', { text: n > 1 ? '拒绝这 ' + n + ' 条' : '拒绝这条' }),
        h('div', { class: 'chips-wrap' }, REJECT.map((t) => h('button', { class: 'chip', text: t, onclick: () => { inp.value = t; } }))), inp,
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', text: '取消', onclick: () => close(null) }), h('button', { class: 'btn danger', text: '拒绝', onclick: () => close(inp.value.trim()) })));
      setTimeout(() => inp.focus(), 60);
    });
  }

  // ---------- feedback ----------
  const FB = { state: 'open', page: 0 };
  async function feedbackView() {
    const list = h('div', null, loading());
    const chips = [['open', '没修完的'], ['done', '已修复'], ['', '全部']].map(([k, l]) => h('button', { class: 'chip' + (FB.state === k ? ' on' : ''), text: l, onclick: () => { FB.state = k; FB.page = 0; feedbackView(); } }));
    shell('反馈', [h('div', { class: 'filters' }, chips), card(null, list)], { wide: true });
    async function load() {
      fill(list, loading());
      try {
        const r = await api('GET', '/admin/feedback', { state: FB.state, page: FB.page });
        if (!r.items.length) { fill(list, h('div', { class: 'empty', text: '没有反馈' })); return; }
        fill(list, ...r.items.map((p) => {
          const stateBtns = [[1, '处理中'], [2, '已修复'], [0, '重新打开']].filter(([v]) => v !== (p.bugState || 0)).map(([v, l]) =>
            h('button', { class: 'btn sm ' + (v === 2 ? 'primary' : 'ghost'), text: l, onclick: (e) => busy(e.currentTarget, async () => {
              try { await api('POST', '/admin/feedback/' + p.id, { state: v }); toast('已更新，玩家会收到信件', 'ok'); load(); } catch (er) { toast(er.message, 'err'); }
            }) }));
          const foot = h('div', { class: 'review-acts' },
            h('div', { class: 'c-meta grow', text: p.meta && p.meta.ver ? p.meta.ver : '' }),
            p.meta && p.meta.log ? h('button', { class: 'btn sm', onclick: () => showLog(p) }, icon('doc'), '看日志') : null, stateBtns);
          return postRow(p, { foot });
        }), pagerEl(r, (pg) => { FB.page = pg; load(); }));
      } catch (e) { fill(list, fail(e)); }
    }
    load();
  }
  function showLog(p) {
    modal((box, close) => {
      const pre = h('pre', { class: 'log-view', text: '加载中…' });
      const q = h('input', { class: 'input', type: 'search', placeholder: '在日志里找，回车跳到下一个' });
      let text = '', from = 0;
      q.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !q.value) return;
        const i = text.toLowerCase().indexOf(q.value.toLowerCase(), from);
        if (i < 0) { toast('找不到了，从头再找'); from = 0; return; }
        from = i + 1;
        const lines = text.slice(0, i).split('\n').length;
        pre.scrollTop = Math.max(0, (lines - 4) * 17);
      });
      box.classList.add('wide');
      put(box, h('h3', { text: '反馈日志' }), q, pre,
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', text: '复制全部', onclick: () => { navigator.clipboard.writeText(text).then(() => toast('已复制', 'ok'), () => toast('浏览器不让复制，手动选中吧')); } }), h('button', { class: 'btn primary', text: '关闭', onclick: () => close() })));
      api('GET', '/admin/feedback/' + p.id + '/log').then((r) => { text = r.text; pre.textContent = r.text; }).catch((e) => { pre.textContent = e.message; });
    });
  }

  // ---------- notices ----------
  async function noticesView() {
    const ta = h('textarea', { class: 'textarea', rows: 5, maxlength: 2000, placeholder: '公告内容。玩家打开游戏后会弹窗显示，点「嗯呐」关闭。' });
    const pub = h('button', { class: 'btn primary', text: '发布公告' });
    const list = h('div', null, loading());
    pub.addEventListener('click', () => busy(pub, async () => {
      if (!ta.value.trim()) { toast('先写点内容'); return; }
      if (!await confirmBox('发布这条公告？', '所有玩家下次进游戏都会看到弹窗。', '发布')) return;
      try { await api('POST', '/admin/notices', { content: ta.value }); ta.value = ''; toast('已发布', 'ok'); load(); } catch (e) { toast(e.message, 'err'); }
    }));
    shell('公告', [card('发布新公告', ta, h('div', { class: 'form-actions' }, pub)), card('历史公告', list)]);
    async function load() {
      try {
        const rows = await api('GET', '/admin/notices');
        if (!rows.length) { fill(list, h('div', { class: 'empty', style: { padding: '20px' }, text: '还没有公告' })); return; }
        fill(list, ...rows.map((n, i) => h('div', { class: 'notice-item' },
          h('div', { class: 'txt', text: n.content }),
          h('div', { class: 'foot' },
            h('span', { class: 'tag ' + (n.published ? (i === rows.findIndex((x) => x.published) ? 'gold' : 'gray') : 'red'), text: n.published ? (i === rows.findIndex((x) => x.published) ? '展示中' : '已发布') : '已下线' }),
            h('span', { class: 'grow', text: fullTime(n.time) + (n.updated !== n.time ? '，改于 ' + fullTime(n.updated) : '') }),
            h('button', { class: 'btn sm ghost', text: '编辑', onclick: () => editNotice(n, load) }),
            h('button', { class: 'btn sm ghost', text: n.published ? '下线' : '上线', onclick: async () => {
              try { await api('POST', '/admin/notices/' + n.id, { content: n.content, published: n.published ? '0' : '1' }); toast(n.published ? '已下线' : '已上线', 'ok'); load(); } catch (e) { toast(e.message, 'err'); }
            } }),
            h('button', { class: 'iconbtn', 'aria-label': '删除', onclick: async () => {
              if (!await confirmBox('删除这条公告？', '', '删除', true)) return;
              try { await api('DELETE', '/admin/notices/' + n.id); toast('已删除', 'ok'); load(); } catch (e) { toast(e.message, 'err'); }
            } }, icon('trash'))))));
      } catch (e) { fill(list, fail(e)); }
    }
    load();
  }
  function editNotice(n, after) {
    modal((box, close) => {
      const ta = h('textarea', { class: 'textarea', rows: 6, maxlength: 2000 });
      ta.value = n.content;
      const ok = h('button', { class: 'btn primary', text: '保存' });
      ok.addEventListener('click', () => busy(ok, async () => {
        try { await api('POST', '/admin/notices/' + n.id, { content: ta.value, published: n.published ? '1' : '0' }); close(true); toast('已保存', 'ok'); after(); } catch (e) { toast(e.message, 'err'); }
      }));
      put(box, h('h3', { text: '编辑公告' }), ta, h('p', { class: 'hint', text: '已读过的玩家不会再弹，要所有人再看一遍就发新的' }),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', text: '取消', onclick: () => close(false) }), ok));
    });
  }

  // ---------- levels and points ----------
  const EXP_ROWS = [['post', '发帖（审核通过）'], ['post_cap', '发帖每天计经验上限（帖）'], ['comment', '评论'], ['comment_cap', '评论每天计经验上限（条）'],
    ['liked', '帖子或评论被点赞'], ['liked_cap', '被点赞每天上限（次）'], ['followed', '被关注（同一人只算一次）'], ['faved', '帖子被收藏'], ['applied', '配置或键位被别人使用']];
  async function growView() {
    const body = h('div', null, loading());
    shell('等级与积分', body);
    let r;
    try { r = await api('GET', '/admin/grow'); } catch (e) { fill(body, fail(e)); return; }
    const c = r.conf;
    const numIn = (v) => h('input', { class: 'input', inputmode: 'numeric', value: String(v) });
    const lvIn = c.levels.map((v, i) => { const x = numIn(v); if (i === 0) x.disabled = true; return x; });
    const expIn = {}; EXP_ROWS.forEach(([k]) => { expIn[k] = numIn(c.exp[k]); });
    const signE = [numIn(c.exp.sign[0]), numIn(c.exp.sign[1])];
    const signP = [numIn(c.points.sign[0]), numIn(c.points.sign[1])];
    const lvup = numIn(c.points.lvup);
    const save = h('button', { class: 'btn primary', text: '保存规则' });
    save.addEventListener('click', () => busy(save, async () => {
      const exp = { sign: signE.map((x) => +x.value || 0) };
      EXP_ROWS.forEach(([k]) => { exp[k] = +expIn[k].value || 0; });
      try {
        await api('POST', '/admin/grow', { levels: lvIn.map((x) => +x.value || 0), exp, points: { sign: signP.map((x) => +x.value || 0), lvup: +lvup.value || 0 } });
        toast('已保存，所有人的等级已按新门槛重算', 'ok');
        growView();
      } catch (e) { toast(e.message, 'err'); }
    }));
    const range = (a, b) => h('div', { class: 'range-in' }, a, h('span', { text: '到' }), b);
    fill(body,
      card('概况', h('p', { class: 'desc', text: '今天已有 ' + num(r.signToday) + ' 人签到。各等级人数：' }),
        h('div', { class: 'lv-dist' }, c.levels.map((_, i) => h('div', null, h('span', { text: 'Lv' + (i + 1) }), h('b', { text: num(r.dist[i + 1] || 0) }))))),
      card('等级门槛', h('p', { class: 'desc', text: '按总经验升级，改完全员重算，已送积分不收回' }),
        h('div', { class: 'grid5' }, lvIn.map((x, i) => h('label', { class: 'field' }, h('span', { text: 'Lv' + (i + 1) }), x)))),
      card('经验规则',
        h('div', { class: 'grid2' },
          h('label', { class: 'field' }, h('span', { text: '每日签到（随机）' }), range(signE[0], signE[1])),
          EXP_ROWS.map(([k, l]) => h('label', { class: 'field' }, h('span', { text: l }), expIn[k])))),
      card('积分规则',
        h('div', { class: 'grid2' },
          h('label', { class: 'field' }, h('span', { text: '每日签到（随机）' }), range(signP[0], signP[1])),
          h('label', { class: 'field' }, h('span', { text: '升级奖励倍数（升到 N 级送 N 乘以它）' }), lvup))),
      h('div', { class: 'form-actions sticky' }, save));
  }

  function growDialog(u, after) {
    modal((box, close) => {
      const exp = h('input', { class: 'input', inputmode: 'numeric', value: String(u.exp) });
      const pts = h('input', { class: 'input', inputmode: 'numeric', value: String(u.points) });
      const reason = h('input', { class: 'input', maxlength: 60, placeholder: '用户会在信件里看到' });
      const ok = h('button', { class: 'btn primary', text: '保存' });
      ok.addEventListener('click', () => busy(ok, async () => {
        if (!reason.value.trim()) { toast('请填写原因'); return; }
        try {
          await api('POST', '/admin/users/' + u.id + '/grow', { exp: +exp.value || 0, points: +pts.value || 0, reason: reason.value.trim() });
          close(true); toast('已修改，已发信件通知', 'ok'); after();
        } catch (e) { toast(e.message, 'err'); }
      }));
      put(box, h('h3', { text: '调整 ' + u.nickname + ' 的经验和积分' }),
        h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', { text: '总经验（等级随之变化）' }), exp), h('label', { class: 'field' }, h('span', { text: '积分余额' }), pts)),
        h('label', { class: 'field' }, h('span', { text: '原因' }), reason),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', text: '取消', onclick: () => close(false) }), ok));
    });
  }

  // ---------- sticker store ----------
  const stkThumb = (id) => '/uploads/sticker/' + id + '_s.webp';
  async function stickersView() {
    const list = h('div', null, loading());
    const name = h('input', { class: 'input', maxlength: 20, placeholder: '例如：千恋万花' });
    const nameEn = h('input', { class: 'input', maxlength: 30, placeholder: '英文界面显示，可不填' });
    const price = h('input', { class: 'input', inputmode: 'numeric', value: '0' });
    const pre = h('input', { type: 'checkbox' });
    const file = h('input', { type: 'file', accept: '.zip,application/zip', class: 'input' });
    const up = h('button', { class: 'btn primary', text: '上架' });
    up.addEventListener('click', () => busy(up, async () => {
      if (!name.value.trim()) { toast('先填名称'); return; }
      if (!file.files[0]) { toast('先选压缩包'); return; }
      if (file.files[0].size > 30 * 1024 * 1024) { toast('压缩包不能超过 30 MB', 'err'); return; }
      const fd = new FormData();
      fd.append('file', file.files[0]); fd.append('name', name.value.trim()); fd.append('nameEn', nameEn.value.trim());
      fd.append('price', String(+price.value || 0)); fd.append('preinstall', pre.checked ? '1' : '0');
      try {
        const r = await api('POST', '/admin/stickers', fd);
        toast('已上架，共 ' + r.added + ' 张', 'ok');
        name.value = nameEn.value = ''; price.value = '0'; pre.checked = false; file.value = '';
        load();
      } catch (e) { toast(e.message, 'err'); }
    }));
    shell('贴纸商城', [
      card('上架贴纸包', h('p', { class: 'desc', text: 'jpg 或 png，最多 120 张、30 MB，按文件名排序，第一张做封面' }),
        h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', { text: '名称' }), name), h('label', { class: 'field' }, h('span', { text: '英文名' }), nameEn),
          h('label', { class: 'field' }, h('span', { text: '价格（积分，0 是免费）' }), price), h('label', { class: 'field' }, h('span', { text: '压缩包' }), file)),
        switchRow(pre, '预装', '所有人默认就有，不用获取，也不能移除'),
        h('div', { class: 'form-actions' }, up)),
      card('已上架', list)]);
    async function load() {
      try {
        const rows = await api('GET', '/admin/stickers');
        if (!rows.length) { fill(list, h('div', { class: 'empty', style: { padding: '20px' }, text: '还没有贴纸包' })); return; }
        fill(list, ...rows.map((p) => h('div', { class: 'u-row', role: 'button', tabindex: '0', onclick: () => packEdit(p.id, load) },
          h('span', { class: 'stk-cover' }, p.cover ? h('img', { src: p.cover, alt: '' }) : null),
          h('div', { class: 'grow' },
            h('div', { class: 't1' }, h('b', { text: p.name }), p.preinstall ? h('span', { class: 'tag gold', text: '预装' }) : null, !p.onSale ? h('span', { class: 'tag red', text: '已下架' }) : null),
            h('div', { class: 't2' }, h('span', { text: p.count + ' 张' }), h('span', { text: p.price ? p.price + ' 积分' : '免费' }), h('span', { text: p.owners + ' 人获取' }))),
          icon('next'))));
      } catch (e) { fill(list, fail(e)); }
    }
    load();
  }

  async function packEdit(id, after) {
    let p;
    try { p = await api('GET', '/admin/stickers/' + id); } catch (e) { toast(e.message, 'err'); return; }
    modal((box, close) => {
      box.classList.add('wide-box');
      const name = h('input', { class: 'input', maxlength: 20, value: p.name });
      const nameEn = h('input', { class: 'input', maxlength: 30, value: p.nameEn });
      const price = h('input', { class: 'input', inputmode: 'numeric', value: String(p.price) });
      const sort = h('input', { class: 'input', inputmode: 'numeric', value: String(p.sort) });
      const pre = h('input', { type: 'checkbox', checked: p.preinstall || null });
      const sale = h('input', { type: 'checkbox', checked: p.onSale || null });
      let cover = 0;
      const grid = h('div', { class: 'stk-admin-grid' });
      const paintGrid = () => fill(grid, p.items.map((x) => {
        const cell = h('div', { class: 'cell' + (p.cover.endsWith('/' + x.id + '_s.webp') ? ' cover' : ''), title: x.name },
          h('img', { src: stkThumb(x.id), alt: '', loading: 'lazy' }),
          h('button', { class: 'x', 'aria-label': '删除这张', onclick: async (e) => {
            e.stopPropagation();
            if (!await confirmBox('删除这张贴纸？', '已经发出去的帖子里会显示成「贴纸已下架」。', '删除', true)) return;
            try { await api('POST', '/admin/stickers/' + p.id + '/remove-item', { sticker: x.id }); p.items = p.items.filter((y) => y.id !== x.id); paintGrid(); } catch (er) { toast(er.message, 'err'); }
          } }, icon('close')));
        cell.addEventListener('click', () => { cover = x.id; p.cover = stkThumb(x.id); paintGrid(); });
        return cell;
      }));
      paintGrid();
      const more = h('input', { type: 'file', accept: '.zip,application/zip', class: 'input' });
      const add = h('button', { class: 'btn', text: '追加' });
      add.addEventListener('click', () => busy(add, async () => {
        if (!more.files[0]) { toast('先选压缩包'); return; }
        const fd = new FormData(); fd.append('file', more.files[0]); fd.append('id', String(p.id));
        try { const r = await api('POST', '/admin/stickers', fd); toast('追加了 ' + r.added + ' 张', 'ok'); p = await api('GET', '/admin/stickers/' + id); more.value = ''; paintGrid(); } catch (e) { toast(e.message, 'err'); }
      }));
      const ok = h('button', { class: 'btn primary', text: '保存' });
      ok.addEventListener('click', () => busy(ok, async () => {
        try {
          await api('POST', '/admin/stickers/' + p.id, { name: name.value.trim(), nameEn: nameEn.value.trim(), price: +price.value || 0, sort: +sort.value || 0,
            preinstall: pre.checked ? '1' : '0', onSale: sale.checked ? '1' : '0', cover });
          close(true); toast('已保存', 'ok'); after();
        } catch (e) { toast(e.message, 'err'); }
      }));
      const del = h('button', { class: 'btn danger', text: '删除整个包' });
      del.addEventListener('click', async () => {
        if (!await confirmBox('删除「' + p.name + '」？', '图片会从服务器删掉，已发出的帖子里显示成「贴纸已下架」。没法恢复。', '删除', true)) return;
        try { await api('DELETE', '/admin/stickers/' + p.id); close(true); toast('已删除', 'ok'); after(); } catch (e) { toast(e.message, 'err'); }
      });
      put(box, h('h3', { text: p.name }),
        h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', { text: '名称' }), name), h('label', { class: 'field' }, h('span', { text: '英文名' }), nameEn),
          h('label', { class: 'field' }, h('span', { text: '价格（积分）' }), price), h('label', { class: 'field' }, h('span', { text: '排序（小的在前）' }), sort)),
        switchRow(pre, '预装', '所有人默认就有'), switchRow(sale, '在商店显示', '关掉后商店看不到，已获取的人照常能用'),
        h('p', { class: 'hint', text: '点一张设为封面。' }), grid,
        h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', { text: '追加图片（zip）' }), more), h('div', { class: 'field end' }, add)),
        h('div', { class: 'actions' }, del, h('span', { class: 'grow' }), h('button', { class: 'btn ghost', text: '取消', onclick: () => close(false) }), ok));
    });
  }

  // ---------- more (phone) ----------

  // ---------- site and start page ----------
  async function siteView() {
    const body = h('div', null, loading());
    shell('官网与启动页', body);
    let s;
    try { s = await api('GET', '/admin/site'); } catch (e) { fill(body, fail(e)); return; }
    fill(body, downloadsCard(s.downloads), packCard(s.pack), iconCard(s.icon), testersCard(s.testers), versionCard(s));
  }

  function downloadsCard(items) {
    const box = h('div', { class: 'list-edit' });
    const rows = [];
    const addRow = (it) => {
      const k = h('input', { class: 'input', placeholder: '按钮名称', value: it.k || '', maxlength: 20 });
      const v = h('input', { class: 'input', placeholder: 'https://', value: it.v || '', inputmode: 'url' });
      const row = { k, v, el: null };
      row.el = h('div', { class: 'item' }, h('div', { class: 'line' }, k,
        h('button', { class: 'iconbtn', 'aria-label': '上移', onclick: () => { const i = rows.indexOf(row); if (i > 0) { rows.splice(i, 1); rows.splice(i - 1, 0, row); paint(); } } }, icon('back', 'up')),
        h('button', { class: 'iconbtn', 'aria-label': '删除', onclick: () => { rows.splice(rows.indexOf(row), 1); paint(); } }, icon('trash'))), v);
      rows.push(row);
    };
    const paint = () => fill(box, ...rows.map((r) => r.el));
    items.forEach(addRow);
    paint();
    const save = h('button', { class: 'btn primary', text: '保存' });
    save.addEventListener('click', () => busy(save, async () => {
      try { await api('POST', '/admin/site/downloads', { items: rows.map((r) => ({ k: r.k.value.trim(), v: r.v.value.trim() })) }); toast('下载按钮已更新，官网刷新即可看到', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));
    return card('官网下载按钮', box,
      h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: () => { addRow({}); paint(); } }, icon('plus'), '添加'), save));
  }

  const PACK_HINT = { '官网下载地址': '官网主按钮跳转的地址', '下载地址': '启动器里“下载数据包”用的地址', '解压后大小GB': '', '数据包至少GB': '', '剩余空间GB': '低于这个值时提醒空间不足', '最低内存GB': '', '最低安卓': '安卓大版本号' };
  function packCard(items) {
    const inputs = items.map((it) => {
      const isUrl = it.k.includes('地址');
      const inp = h('input', { class: 'input', value: it.v, inputmode: isUrl ? 'url' : 'decimal' });
      return { k: it.k, inp, el: h('label', { class: 'field' }, h('span', { text: it.k }), inp, PACK_HINT[it.k] ? h('div', { class: 'hint', text: PACK_HINT[it.k] }) : null) };
    });
    const save = h('button', { class: 'btn primary', text: '保存' });
    save.addEventListener('click', () => busy(save, async () => {
      try { await api('POST', '/admin/site/pack', { items: inputs.map((x) => ({ k: x.k, v: x.inp.value.trim() })) }); toast('已保存，玩家下次打开游戏生效', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));
    return card('启动页参数', inputs.map((x) => x.el), h('div', { class: 'form-actions' }, save));
  }

  function iconCard(path) {
    const img = h('img', { class: 'icon-preview', src: path ? '/' + path + '?t=' + Date.now() : '', alt: '' });
    const btn = h('button', { class: 'btn', text: '上传新图标' });
    btn.addEventListener('click', () => {
      const inp = h('input', { type: 'file', accept: 'image/*' });
      inp.addEventListener('change', () => busy(btn, async () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        const fd = new FormData();
        fd.append('file', f);
        try { const r = await api('POST', '/admin/site/icon', fd); img.src = '/' + r.icon + '?t=' + Date.now(); toast('已更换，玩家进游戏约 20 秒后自动换上', 'ok'); } catch (e) { toast(e.message, 'err'); }
      }));
      inp.click();
    });
    return card('悬浮球图标', h('div', { class: 'c-head' }, img, h('div', { class: 'grow' }, h('div', { class: 'mono c-meta', text: path || '未设置' })), btn));
  }

  function testersCard(list) {
    const ta = h('textarea', { class: 'textarea', rows: 5, placeholder: '一行一个 B 站空间链接或 UID' });
    ta.value = list.join('\n');
    const save = h('button', { class: 'btn primary', text: '保存' });
    save.addEventListener('click', () => busy(save, async () => {
      try { const r = await api('POST', '/admin/site/testers', { items: ta.value.split('\n') }); ta.value = r.join('\n'); toast('已保存，10 分钟内官网名单会更新', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));
    return card('测试人员名单', h('p', { class: 'desc', text: '留空不显示' }), ta, h('div', { class: 'form-actions' }, save));
  }

  function versionCard(s) {
    const inp = h('input', { class: 'input', value: s.display, maxlength: 16 });
    const save = h('button', { class: 'btn primary', text: '保存' });
    save.addEventListener('click', () => busy(save, async () => {
      try { await api('POST', '/admin/site/display', { display: inp.value.trim() }); toast('已保存', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));
    return card('版本显示', h('label', { class: 'field' }, h('span', { text: '官网显示版本' }), inp),
      h('div', { class: 'kv' }, h('dt', { text: '正式脚本' }), h('dd', { class: 'mono', text: s.script || '无' })),
      h('div', { class: 'form-actions' }, save));
  }

  // ---------- panel text ----------
  async function textsView() {
    const body = h('div', null, loading());
    shell('面板文字', body);
    let items;
    try { items = await api('GET', '/admin/texts'); } catch (e) { fill(body, fail(e)); return; }
    const state = items.map((it) => ({ k: it.k, v: it.v, orig: it.v, drop: false, isNew: false }));
    const q = h('input', { class: 'input', type: 'search', placeholder: '搜英文原文或中文' });
    const list = h('div');
    let shown = 40;
    const save = h('button', { class: 'btn primary', text: '保存改动' });
    const dirty = () => state.filter((s) => s.drop || s.isNew || s.v !== s.orig);
    function paint() {
      const kw = q.value.trim().toLowerCase();
      const hits = state.filter((s) => !s.drop && (!kw || s.k.toLowerCase().includes(kw) || s.v.toLowerCase().includes(kw)));
      fill(list, ...hits.slice(0, shown).map((s) => {
        const inp = h('input', { class: 'input', value: s.v });
        const row = h('div', { class: 'text-row' + (s.v !== s.orig || s.isNew ? ' dirty' : '') },
          h('div', { class: 'src', text: s.k }),
          h('div', { class: 'line', style: { display: 'flex', gap: '6px' } }, inp,
            h('button', { class: 'iconbtn', 'aria-label': '恢复默认', title: '删掉这条，面板用默认文字', onclick: () => { s.drop = !s.isNew; if (s.isNew) state.splice(state.indexOf(s), 1); paint(); mark(); } }, icon('trash'))));
        inp.addEventListener('input', () => { s.v = inp.value; row.classList.toggle('dirty', s.v !== s.orig || s.isNew); mark(); });
        return row;
      }), hits.length > shown ? h('button', { class: 'btn block', style: { marginTop: '12px' }, text: '再显示 40 条（共 ' + hits.length + '）', onclick: () => { shown += 40; paint(); } }) : h('div', { class: 'pager', text: '共 ' + hits.length + ' 条' }));
    }
    function mark() { const n = dirty().length; save.textContent = n ? '保存 ' + n + ' 处改动' : '保存改动'; save.disabled = !n; }
    let t = 0;
    q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { shown = 40; paint(); }, 160); });
    save.addEventListener('click', () => busy(save, async () => {
      const d = dirty();
      try {
        const r = await api('POST', '/admin/texts', { items: d.filter((s) => !s.drop).map((s) => ({ k: s.k, v: s.v })), drop: d.filter((s) => s.drop).map((s) => s.k) });
        state.splice(0, state.length, ...r.map((it) => ({ k: it.k, v: it.v, orig: it.v, drop: false, isNew: false })));
        toast('已保存，玩家下次打开游戏生效', 'ok');
        paint(); mark();
      } catch (e) { toast(e.message, 'err'); }
    }));
    const addBtn = h('button', { class: 'btn', onclick: () => addText(state, () => { paint(); mark(); }) }, icon('plus'), '新增');
    fill(body, card(null, h('p', { class: 'desc', style: { marginTop: 0 }, text: '只改中文。删掉一条就用默认文字，{1} {2} 要保留' }),
      h('div', { class: 'search' }, q, addBtn), list), h('div', { class: 'sticky-save' }, save));
    paint(); mark();
  }
  function addText(state, after) {
    modal((box, close) => {
      const k = h('input', { class: 'input', placeholder: '面板里的英文原文，要一字不差' });
      const v = h('input', { class: 'input', placeholder: '显示的中文' });
      put(box, h('h3', { text: '新增一条' }), h('label', { class: 'field' }, h('span', { text: '原文' }), k), h('label', { class: 'field' }, h('span', { text: '中文' }), v),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', text: '取消', onclick: () => close() }), h('button', { class: 'btn primary', text: '加入', onclick: () => {
          const kk = k.value.trim();
          if (!kk || kk.includes('=')) { toast('原文不能为空，也不能带等号'); return; }
          const hit = state.find((s) => s.k === kk);
          if (hit) { hit.v = v.value; hit.drop = false; } else state.unshift({ k: kk, v: v.value, orig: '', drop: false, isNew: true });
          close(); after();
        } })));
    });
  }

  // ---------- settings ----------
  async function settingsView() {
    const body = h('div', null, loading());
    shell('设置', body);
    let s;
    try { s = await api('GET', '/admin/settings'); } catch (e) { fill(body, fail(e)); return; }
    const m = s.smtp;
    const f = {
      host: h('input', { class: 'input', value: m.host }), port: h('input', { class: 'input', value: String(m.port), inputmode: 'numeric' }),
      secure: h('select', { class: 'select' }, h('option', { value: 'ssl', text: 'SSL（465）', selected: m.secure === 'ssl' || null }), h('option', { value: 'tls', text: 'STARTTLS（587）', selected: m.secure === 'tls' || null })),
      user: h('input', { class: 'input', value: m.user, type: 'email' }), pass: h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: m.hasPass ? '已保存，不改就留空' : 'QQ 邮箱填授权码' }),
      name: h('input', { class: 'input', value: m.name, maxlength: 30 })
    };
    const saveMail = h('button', { class: 'btn primary', text: '保存' });
    saveMail.addEventListener('click', () => busy(saveMail, async () => {
      try { await api('POST', '/admin/settings/smtp', { host: f.host.value.trim(), port: +f.port.value, secure: f.secure.value, user: f.user.value.trim(), pass: f.pass.value, name: f.name.value.trim() }); f.pass.value = ''; f.pass.placeholder = '已保存，不改就留空'; toast('邮件设置已保存', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));
    const testTo = h('input', { class: 'input', type: 'email', placeholder: '收件邮箱', value: m.user });
    const test = h('button', { class: 'btn', text: '发测试邮件' });
    test.addEventListener('click', () => busy(test, async () => {
      try { await api('POST', '/admin/settings/smtp/test', { to: testTo.value.trim() }); toast('已发出，去收件箱看看', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));

    const ipOn = h('input', { type: 'checkbox', checked: s.regIpLimit || null });
    const ipDays = h('input', { class: 'input', inputmode: 'numeric', value: String(s.regIpDays) });
    const saveReg = h('button', { class: 'btn primary', text: '保存' });
    saveReg.addEventListener('click', () => busy(saveReg, async () => {
      try { await api('POST', '/admin/settings/register', { ipLimit: ipOn.checked ? '1' : '0', ipDays: +ipDays.value || 0 }); toast('注册规则已保存', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));

    const rv = s.review;
    const rvPosts = h('input', { type: 'checkbox', checked: rv.posts || null });
    const rvCmts = h('input', { type: 'checkbox', checked: rv.comments || null });
    const rvMail = h('input', { type: 'checkbox', checked: rv.mailOn || null });
    const rvTo = h('input', { class: 'input', type: 'email', value: rv.mailTo });
    const rvGap = h('input', { class: 'input', inputmode: 'numeric', value: String(rv.gap) });
    const saveRv = h('button', { class: 'btn primary', text: '保存' });
    saveRv.addEventListener('click', () => busy(saveRv, async () => {
      try {
        await api('POST', '/admin/settings/review', { posts: rvPosts.checked ? '1' : '0', comments: rvCmts.checked ? '1' : '0', mailOn: rvMail.checked ? '1' : '0', mailTo: rvTo.value.trim(), gap: +rvGap.value || 10 });
        toast('审核规则已保存', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    }));

    const oldP = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
    const newP = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: '至少 10 位' });
    const savePw = h('button', { class: 'btn primary', text: '修改密码' });
    savePw.addEventListener('click', () => busy(savePw, async () => {
      try { await api('POST', '/admin/password', { old: oldP.value, new: newP.value }); oldP.value = newP.value = ''; toast('后台密码已修改，其他设备需要重新登录', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));

    fill(body, 
      card('审核与提醒',
        switchRow(rvPosts, '新帖子先审核再公开', '关掉后玩家发的帖子立刻出现在广场'),
        switchRow(rvCmts, '评论也要审核', '一般不用开，开了聊天会变慢'),
        switchRow(rvMail, '有待审内容时发邮件提醒', '第一条马上发，间隔内的新帖合成一封'),
        h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', { text: '提醒邮箱' }), rvTo), h('label', { class: 'field' }, h('span', { text: '合并间隔（分钟）' }), rvGap)),
        h('div', { class: 'form-actions' }, saveRv)),
      modelsCard(),
      card('邮件发送（SMTP）',
        h('label', { class: 'field' }, h('span', { text: '服务器' }), f.host),
        h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', { text: '端口' }), f.port), h('label', { class: 'field' }, h('span', { text: '加密' }), f.secure)),
        h('label', { class: 'field' }, h('span', { text: '发件邮箱' }), f.user), h('label', { class: 'field' }, h('span', { text: '授权码' }), f.pass), h('label', { class: 'field' }, h('span', { text: '发件人名称' }), f.name),
        h('div', { class: 'form-actions' }, saveMail),
        h('div', { class: 'search', style: { marginTop: '14px', marginBottom: 0 } }, testTo, test)),
      card('注册规则', h('p', { class: 'desc', text: '设备和邮箱一人一个。手机流量常多人共用 IP，可按需放宽' }),
        switchRow(ipOn, '同一个 IP 只能注册一个账号', '关掉后只按设备和邮箱限制'),
        h('label', { class: 'field' }, h('span', { text: 'IP 限制有效天数（0 表示永久）' }), ipDays),
        h('div', { class: 'form-actions' }, saveReg)),
      card('后台密码', h('label', { class: 'field' }, h('span', { text: '当前密码' }), oldP), h('label', { class: 'field' }, h('span', { text: '新密码' }), newP), h('div', { class: 'form-actions' }, savePw)));
  }

  // device names: fill in models MobileModels doesn't know
  function modelsCard() {
    const list = h('div', null, loading());
    const test = h('input', { class: 'input', placeholder: '试一下：vivo|V2425A|SM8650' });
    const testOut = h('div', { class: 'c-meta' });
    test.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      try { const r = await api('GET', '/admin/models', { test: test.value.trim() }); testOut.textContent = r.test ? '显示为：' + r.test : '查不到'; } catch (er) { toast(er.message, 'err'); }
    });
    const add = (pre) => modal((box, close) => {
      const kind = h('select', { class: 'select' }, h('option', { value: 'model', text: '手机型号', selected: !pre || pre.kind === 'model' || null }), h('option', { value: 'soc', text: '芯片代号', selected: pre && pre.kind === 'soc' || null }));
      const code = h('input', { class: 'input', placeholder: '系统里的代号，如 V2425A 或 SM8650', value: pre ? pre.code : '' });
      const zh = h('input', { class: 'input', placeholder: '如 iQOO Neo10 或 骁龙 8 Gen 3' });
      const en = h('input', { class: 'input', placeholder: '英文名，可不填' });
      put(box, h('h3', { text: '补充机型' }), h('label', { class: 'field' }, h('span', { text: '类型' }), kind), h('label', { class: 'field' }, h('span', { text: '代号' }), code),
        h('label', { class: 'field' }, h('span', { text: '中文名' }), zh), h('label', { class: 'field' }, h('span', { text: '英文名' }), en),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', text: '取消', onclick: () => close() }), h('button', { class: 'btn primary', text: '保存', onclick: async () => {
          try { await api('POST', '/admin/models', { kind: kind.value, code: code.value, zh: zh.value, en: en.value }); close(); toast('已保存，社区里马上生效', 'ok'); load(); } catch (e) { toast(e.message, 'err'); }
        } })));
    });
    async function load() {
      try {
        const r = await api('GET', '/admin/models');
        fill(list, 
          r.missing.length ? h('div', { class: 'miss' }, h('div', { class: 'c-meta', text: '最近出现但查不到名字的：' }), r.missing.map((m) => h('button', { class: 'chip', onclick: () => add(m) }, (m.kind === 'soc' ? '芯片 ' : '') + (m.brand ? m.brand + ' ' : '') + m.code))) : null,
          r.items.length ? r.items.map((it) => h('div', { class: 'u-row' }, h('div', { class: 'grow' }, h('div', { class: 't1' }, h('span', { class: 'mono', text: it.code }), h('span', { class: 'tag gray', text: it.kind === 'soc' ? '芯片' : '型号' })), h('div', { class: 't2', text: it.zh + (it.en ? '，' + it.en : '') })),
            h('button', { class: 'iconbtn', 'aria-label': '删除', onclick: async () => { try { await api('POST', '/admin/models/delete', { kind: it.kind, code: it.code }); load(); } catch (e) { toast(e.message, 'err'); } } }, icon('trash'))))
            : h('div', { class: 'c-meta', style: { padding: '8px 0' }, text: '还没有手动补充的条目' }));
      } catch (e) { fill(list, fail(e)); }
    }
    load();
    return card('机型对照表', h('p', { class: 'desc', text: '数据来自 MobileModels（KHwang9883，CC BY-NC-SA 4.0），手动补的优先' }),
      h('div', { class: 'search' }, test, h('button', { class: 'btn', onclick: () => add() }, icon('plus'), '补充')), testOut, list);
  }

  async function logout() {
    if (!await confirmBox('退出后台？', '', '退出', true)) { history.back(); return; }
    try { await api('POST', '/admin/logout'); } catch (_) {}
    localStorage.removeItem('wzm_admin');
    me = null;
    location.hash = '#/';
    render();
  }

  // ---------- routes ----------
  async function render() {
    if (!localStorage.getItem('wzm_admin')) { loginView(); return; }
    if (!me) {
      try { me = await api('GET', '/admin/me'); } catch (e) { localStorage.removeItem('wzm_admin'); loginView(); if (e.status !== 401) toast(e.message, 'err'); return; }
    }
    const hash = location.hash || '#/';
    const m = hash.match(/^#\/(\w+)?(?:\/(\d+))?/) || [];
    switch (m[1]) {
      case 'users': return m[2] ? userDetail(+m[2]) : usersView();
      case 'review': return reviewView();
      case 'posts': case 'content': return postsView();
      case 'feedback': return feedbackView();
      case 'grow': return growView();
      case 'stickers': return stickersView();
      case 'notices': return noticesView();
      case 'site': return siteView();
      case 'texts': return textsView();
      case 'settings': return settingsView();
      case 'logout': return logout();
      default: return dashView();
    }
  }
  window.addEventListener('hashchange', render);
  window.addEventListener('wzm-auth', render);
  render();
  setInterval(() => { if (me && !document.hidden) refreshPending(); }, 60000);
})();
