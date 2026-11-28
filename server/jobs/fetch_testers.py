#!/usr/bin/env python3
# Tester list: testers.txt (one Bilibili link per line) -> testers.json + avatars
# runs every 10 min: fetch only when the list changed; full refresh once a day so new names and avatars show up
import hashlib, json, os, re, sys, time, traceback, urllib.request
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_sponsors import CST, UA, clean_src, get, is_image, load_cookie, put, www_ids

SITE = os.environ.get('SITE_ROOT', '/www/wwwroot/wzm.tomato.loan')
STATE = os.environ.get('WZM_STATE', '/var/lib/wzm')
SRC = SITE + '/testers.txt'
OUT = SITE + '/testers.json'
FACES = SITE + '/assets/testers'
LOG = os.path.join(STATE, 'testers.log')
CARD = 'https://api.bilibili.com/x/web-interface/card?mid=%d'
FULL_EVERY = 24 * 3600


def log(msg):
    line = '%s %s\n' % (datetime.now(CST).strftime('%Y-%m-%d %H:%M:%S'), msg)
    try:
        lines = open(LOG, encoding='utf-8', errors='replace').readlines() if os.path.exists(LOG) else []
        tmp = LOG + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            f.writelines((lines + [line])[-500:])
        os.replace(tmp, LOG)
    except Exception:
        sys.stderr.write(line)


def short_mid(url):
    # b23.tv short links redirect to the profile, read the final URL
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=15) as r:
        return parse_mid(r.geturl(), False)


def parse_mid(line, follow=True):
    s = line.strip()
    m = re.search(r'(?:space\.bilibili\.com/|bilibili\.com/space/|[?&]mid=)(\d{1,17})', s)
    if m:
        return int(m.group(1))
    m = re.fullmatch(r'(?:uid[:：\s]*)?(\d{1,17})', s, re.I)
    if m:
        return int(m.group(1))
    m = re.search(r'https?://b23\.tv/[\w-]+', s)
    if m and follow:
        return short_mid(m.group(0))
    return None


def read_list():
    raw = open(SRC, 'rb').read() if os.path.exists(SRC) else b''
    mids, bad = [], []
    for line in raw.decode('utf-8', 'replace').splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        try:
            mid = parse_mid(line)
        except Exception as e:
            mid = None
            log('WARN short link %s: %s' % (line, e))
        if mid and mid > 0 and mid not in mids:
            mids.append(mid)
        elif not mid:
            bad.append(line[:80])
    return hashlib.sha1(raw).hexdigest(), mids, bad


def card(mid):
    for fresh in (False, True):
        d = json.loads(get(CARD % mid, cookie=load_cookie(fresh)).decode('utf-8'))
        if d.get('code') != -352:
            break
        time.sleep(2)
    if d.get('code') != 0:
        raise RuntimeError('code=%s msg=%s' % (d.get('code'), d.get('message')))
    c = d['data']['card']
    return str(c.get('name') or '').strip()[:64], clean_src(c.get('face'))


def fetch_face(src, mid):
    for u in (src + '@96w_96h_1c.jpg', src):
        try:
            b = get(u, 15)
            if len(b) > 200 and is_image(b):
                put(os.path.join(FACES, '%d.jpg' % mid), b)
                return True
        except Exception as e:
            log('avatar fail %s: %s' % (u, e))
        time.sleep(0.5)
    return False


def main():
    digest, mids, bad = read_list()
    old = {}
    try:
        with open(OUT, encoding='utf-8') as f:
            prev = json.load(f)
        old = {int(p['mid']): p for p in prev.get('list', [])}
    except Exception:
        prev = {}
    full = time.time() - float(prev.get('full_at') or 0) > FULL_EVERY
    pending = [m for m in mids if m not in old or not old[m].get('ok')]
    if prev.get('src') == digest and not full and not pending:
        return 0

    os.makedirs(FACES, exist_ok=True)
    ids = www_ids()
    if ids:
        os.chown(FACES, *ids)
    todo = mids if full else pending
    fails = 0
    for mid in todo:
        p = old.get(mid) or {'mid': mid, 'name': str(mid), 'face': '', 'ok': False}
        try:
            name, src = card(mid)
            p['name'] = name or p['name']
            if src and not src.endswith('/noface.jpg'):
                want = '/assets/testers/%d.jpg?v=%s' % (mid, hashlib.sha1(src.encode()).hexdigest()[:8])
                if p.get('face') != want or not os.path.exists(os.path.join(FACES, '%d.jpg' % mid)):
                    if fetch_face(src, mid):
                        p['face'] = want
            else:
                p['face'] = ''
            p['ok'] = True
        except Exception as e:
            fails += 1
            log('WARN mid %d: %s' % (mid, e))
        old[mid] = p
        time.sleep(1)

    lst = [dict((k, old[m].get(k)) for k in ('mid', 'name', 'face', 'ok')) for m in mids]
    out = {'updated': datetime.now(CST).strftime('%Y-%m-%dT%H:%M:%S+08:00'), 'src': digest,
           'full_at': time.time() if full and not fails else float(prev.get('full_at') or 0),
           'count': len(lst), 'list': lst}
    put(OUT, json.dumps(out, ensure_ascii=False, indent=1).encode('utf-8'))
    log('ok total=%d fetched=%d fails=%d%s%s' % (len(lst), len(todo), fails, ' full' if full else '',
                                                (' unreadable=' + ' | '.join(bad)) if bad else ''))
    return 1 if fails else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception:
        log('ERROR crash: ' + traceback.format_exc().strip().replace('\n', ' | ')[-800:])
        sys.exit(1)
