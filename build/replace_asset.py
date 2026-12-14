import json, subprocess

TOKEN_PATH = '/home/sandbox/.vault/github-token-kube-push-b1337e/password'
OWNER, REPO = 'karim-kamel-dev', 'kk-matte'
API = 'https://api.github.com'
token = open(TOKEN_PATH).read().strip()


def curl(args, out_file='/tmp/_r.json'):
    cmd = ['curl', '-sS', '-H', 'Authorization: Bearer ' + token,
           '-H', 'Accept: application/vnd.github+json', '-H', 'User-Agent: instinct-agent',
           '-o', out_file] + args
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr[:300])
    try:
        return json.load(open(out_file))
    except Exception:
        return {'raw': open(out_file).read()[:300]}


rel = curl([f'{API}/repos/{OWNER}/{REPO}/releases/tags/v1.1.0'])
rid = rel.get('id')
print('release id', rid)
for a in rel.get('assets', []):
    d = curl(['-X', 'DELETE', f'{API}/repos/{OWNER}/{REPO}/releases/assets/{a["id"]}'])
    print('deleted asset', a['name'], a['id'])

up = subprocess.run([
    'curl', '-sS', '-X', 'POST',
    '-H', 'Authorization: Bearer ' + token,
    '-H', 'Content-Type: text/html',
    '-H', 'User-Agent: instinct-agent',
    '--data-binary', '@/downloads/kk-matte/dist/kk-matte.html',
    f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases/{rid}/assets?name=kk-matte.html',
], capture_output=True, text=True)
try:
    asset = json.loads(up.stdout)
except Exception:
    asset = {'raw': up.stdout[:300], 'err': up.stderr[:300]}
print('ASSET:', json.dumps({k: asset.get(k) for k in ('name', 'size', 'state', 'browser_download_url', 'message')}))
