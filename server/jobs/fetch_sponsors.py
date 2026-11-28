#!/usr/bin/env python3
# Bilibili charge list -> <site>/sponsors.json
# runs hourly. The monthly board resets each month, everyone ever seen is kept.
import hashlib, json, os, pwd, re, sys, time, traceback, urllib.request
from datetime import datetime, timedelta, timezone

UP = 3546919997541068
API = 'https://api.bilibili.com/x/ugcpay-rank/elec/month/up?up_mid=%d' % UP
SITE = os.environ.get('SITE_ROOT', '/www/wwwroot/wzm.tomato.loan')
STATE = os.environ.get('WZM_STATE', '/var/lib/wzm')
OUT = SITE + '/sponsors.json'
FACES = SITE + '/assets/sponsors'
LOG = os.path.join(STATE, 'fetch.log')
UA = ('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 '
      '(KHTML, like Gecko) Mobile/15E148')
REF = 'https://space.bilibili.com/%d' % UP
CST = timezone(timedelta(hours=8))
NOFACE = 'noface'


def log(msg):
    line = '%s %s\n' % (datetime.now(CST).strftime('%Y-%m-%d %H:%M:%S'), msg)
    try:
        lines = []
        if os.path.exists(LOG):
            with open(LOG, encoding='utf-8', errors='replace') as f:
                lines = f.readlines()
        lines = (lines + [line])[-500:]
        tmp = LOG + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            f.writelines(lines)
        os.replace(tmp, LOG)
    except Exception:
        sys.stderr.write(line)


COOKIE_FILE = os.path.join(STATE, 'buvid.json')
SPI = 'https://api.bilibili.com/x/frontend/finger/spi'


def get(url, timeout=15, cookie=''):
    h = {'User-Agent': UA, 'Referer': REF}
    if cookie:
        h['Cookie'] = cookie
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(2 * 1024 * 1024)


def www_ids():
    try:
        p = pwd.getpwnam('www')
        return p.pw_uid, p.pw_gid
    except KeyError:
        return None


def put(path, data):
    # write a temp file then rename, the page never reads half a file
    tmp = path + '.tmp%d' % os.getpid()
    with open(tmp, 'wb') as f:
        f.write(data)
    os.chmod(tmp, 0o644)
    ids = www_ids()
    if ids:
        os.chown(tmp, *ids)
    os.replace(tmp, path)


def is_image(b):
    return b[:3] == b'\xff\xd8\xff' or b[:8] == b'\x89PNG\r\n\x1a\n' or (b[:4] == b'RIFF' and b[8:12] == b'WEBP') or b[:4] == b'GIF8'


def clean_src(u):
    u = (u or '').strip()
    if u.startswith('//'):
        u = 'https:' + u
    u = re.sub(r'^http://', 'https://', u)
    if not re.match(r'^https://[a-z0-9.-]+\.hdslb\.com/', u):
        return ''
    return u.split('@')[0]


def fetch_face(src, name):
    # try the 96x96 thumbnail first, then the original
    path = os.path.join(FACES, name + '.jpg')
    for u in (src + '@96w_96h_1c.jpg', src):
        try:
            b = get(u, 15)
            if len(b) > 200 and is_image(b):
                put(path, b)
                return True
        except Exception as e:
            log('avatar fail %s: %s' % (u, e))
        time.sleep(0.5)
    return False


def load_cookie(fresh=False):
    # without buvid3 Bilibili answers -352 (risk control); keep one and reuse it, refresh when it stops working
    if not fresh:
        try:
            with open(COOKIE_FILE) as f:
                c = json.load(f).get('cookie', '')
            if c:
                return c
        except Exception:
            pass
    d = json.loads(get(SPI).decode('utf-8'))['data']
    c = 'buvid3=%s; buvid4=%s' % (d['b_3'], d['b_4'])
    tmp = COOKIE_FILE + '.tmp'
    with open(tmp, 'w') as f:
        json.dump({'cookie': c, 'at': datetime.now(CST).strftime('%Y-%m-%d %H:%M')}, f)
    os.chmod(tmp, 0o600)
    os.replace(tmp, COOKIE_FILE)
    return c


def call_api():
    d = json.loads(get(API, cookie=load_cookie()).decode('utf-8'))
    if isinstance(d, dict) and d.get('code') == -352:
        time.sleep(2)
        d = json.loads(get(API, cookie=load_cookie(fresh=True)).decode('utf-8'))
    return d


def main():
    now = datetime.now(CST)
    month = now.strftime('%Y-%m')
    try:
        d = call_api()
    except Exception as e:
        log('ERROR api: %s; kept old file' % e)
        return 1
    if not isinstance(d, dict) or d.get('code') != 0 or not isinstance(d.get('data'), dict):
        log('ERROR api code=%s msg=%s; kept old file' % (d.get('code') if isinstance(d, dict) else '?', (d.get('message') if isinstance(d, dict) else '')))
        return 1
    rows = d['data'].get('list') or []
    if not rows:
        log('ERROR api returned empty list; kept old file')
        return 2

    old = {}
    if os.path.exists(OUT):
        try:
            with open(OUT, encoding='utf-8') as f:
                for p in json.load(f).get('list', []):
                    old[int(p['mid'])] = p
        except Exception as e:
            log('WARN old json unreadable (%s), starting fresh' % e)

    os.makedirs(FACES, exist_ok=True)
    os.chmod(FACES, 0o755)
    ids = www_ids()
    if ids:
        os.chown(FACES, *ids)

    added = changed = 0
    for r in rows:
        try:
            mid = int(r.get('pay_mid'))
        except (TypeError, ValueError):
            continue
        if mid <= 0:
            continue
        name = str(r.get('uname') or '').strip()[:64] or str(mid)
        src = clean_src(r.get('avatar'))
        p = old.get(mid)
        if p is None:
            p = {'mid': mid, 'name': name, 'face': '', 'first_seen': month, 'last_seen': month, 'months': 1}
            old[mid] = p
            added += 1
        else:
            if p.get('last_seen') != month:
                p['months'] = int(p.get('months') or 0) + 1
                p['last_seen'] = month
            if p.get('name') != name:
                p['name'] = name
                changed += 1
        # avatars: default ones share one file; download again only when the URL changes
        if not src or src.endswith('/noface.jpg'):
            fname, src = NOFACE, (src or 'https://i0.hdslb.com/bfs/face/member/noface.jpg')
        else:
            fname = str(mid)
        v = hashlib.sha1(src.encode()).hexdigest()[:8]
        want = '/assets/sponsors/%s.jpg?v=%s' % (fname, v)
        fpath = os.path.join(FACES, fname + '.jpg')
        if p.get('face') != want or not os.path.exists(fpath):
            if (fname == NOFACE and os.path.exists(fpath)) or fetch_face(src, fname):
                if p.get('face') and p.get('face') != want:
                    changed += 1
                p['face'] = want
            elif not p.get('face'):
                p['face'] = ''

    # order: more months first, then most recently seen
    lst = sorted(old.values(), key=lambda p: (int(p.get('months') or 0), p.get('last_seen') or '', p.get('first_seen') or ''), reverse=True)
    keys = ('mid', 'name', 'face', 'first_seen', 'last_seen', 'months')
    lst = [dict((k, p.get(k)) for k in keys) for p in lst]
    out = {'updated': now.strftime('%Y-%m-%dT%H:%M:%S+08:00'), 'count': len(lst), 'list': lst}
    put(OUT, json.dumps(out, ensure_ascii=False, indent=1).encode('utf-8'))
    log('ok month=%s api=%d total=%d new=%d changed=%d' % (month, len(rows), len(lst), added, changed))
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception:
        log('ERROR crash: ' + traceback.format_exc().strip().replace('\n', ' | ')[-800:])
        sys.exit(1)
