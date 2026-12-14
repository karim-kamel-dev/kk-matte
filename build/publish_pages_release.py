import json, subprocess, sys

TOKEN_PATH = '/home/sandbox/.vault/github-token-kube-push-b1337e/password'
OWNER, REPO = 'karim-kamel-dev', 'kk-matte'
API = 'https://api.github.com'
token = open(TOKEN_PATH).read().strip()


def curl(args, data_file=None, out_file='/tmp/_r.json'):
    cmd = ['curl', '-sS', '-H', 'Authorization: Bearer ' + token,
           '-H', 'Accept: application/vnd.github+json', '-H', 'User-Agent: instinct-agent']
    if data_file:
        cmd += ['--data-binary', '@' + data_file]
    cmd += ['-o', out_file]
    cmd += args
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr[:300])
    try:
        return json.load(open(out_file))
    except Exception:
        return {'raw': open(out_file).read()[:300]}


# 1) GitHub Pages
json.dump({'source': {'branch': 'main', 'path': '/'}}, open('/tmp/_pages.json', 'w'))
pages = curl(['-X', 'POST', f'{API}/repos/{OWNER}/{REPO}/pages'], data_file='/tmp/_pages.json')
print('PAGES:', json.dumps({k: pages.get(k) for k in ('html_url', 'status', 'message', 'build_type')}))

# 2) Release
json.dump({
    'tag_name': 'v1.0.0',
    'name': 'الإصدار الأول — ملف واحد أوفلاين',
    'body': ('ملف HTML واحد فيه الموديل والكود جوّاه. نزّله وافتحه من مجلد التحميلات في كروم: '
             'بيشتغل من غير سيرفر ومن غير إنترنت، والفيديو بيتعالج على جهازك.\n\n'
             'الحجم ٣٤.٥ ميجا. تفاصيل الاستخدام والحدود في README.'),
}, open('/tmp/_rel.json', 'w'))
rel = curl(['-X', 'POST', f'{API}/repos/{OWNER}/{REPO}/releases'], data_file='/tmp/_rel.json')
print('RELEASE:', json.dumps({k: rel.get(k) for k in ('id', 'tag_name', 'html_url', 'message')}))

if 'id' in rel:
    up = subprocess.run([
        'curl', '-sS', '-X', 'POST',
        '-H', 'Authorization: Bearer ' + token,
        '-H', 'Content-Type: text/html',
        '-H', 'User-Agent: instinct-agent',
        '--data-binary', '@/downloads/kk-matte/dist/kk-matte.html',
        f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases/{rel["id"]}/assets?name=kk-matte.html',
    ], capture_output=True, text=True)
    try:
        asset = json.loads(up.stdout)
    except Exception:
        asset = {'raw': up.stdout[:300], 'err': up.stderr[:300]}
    print('ASSET:', json.dumps({k: asset.get(k) for k in ('name', 'size', 'state', 'browser_download_url', 'message')}))
