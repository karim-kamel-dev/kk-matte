import base64, json, os, subprocess, sys

TOKEN_PATH = '/home/sandbox/.vault/github-token-kube-push-b1337e/password'
OWNER, REPO = 'karim-kamel-dev', 'kk-matte'
ROOT = '/downloads/kk-matte/repo'
API = 'https://api.github.com'

token = open(TOKEN_PATH).read().strip()


def curl(args, data_file=None, out_file=None):
    cmd = ['curl', '-sS', '-H', 'Authorization: Bearer ' + token,
           '-H', 'Accept: application/vnd.github+json', '-H', 'User-Agent: instinct-agent']
    if data_file:
        cmd += ['--data-binary', '@' + data_file]
    if out_file:
        cmd += ['-o', out_file]
    cmd += args
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError('curl failed: ' + r.stderr[:300])
    if out_file:
        return json.load(open(out_file))
    return json.loads(r.stdout) if r.stdout.strip() else {}


def post(path, payload):
    json.dump(payload, open('/tmp/_gh_payload.json', 'w'))
    return curl(['-X', 'POST', API + path], data_file='/tmp/_gh_payload.json', out_file='/tmp/_gh_resp.json')


# لو المستودع فاضي، أول كوميت عبر Contents API
refs = curl([f'{API}/repos/{OWNER}/{REPO}/git/refs'], out_file='/tmp/_refs.json')
have_main = any(r.get('ref') == 'refs/heads/main' for r in (refs if isinstance(refs, list) else []))
if have_main:
    parent = [r for r in refs if r['ref'] == 'refs/heads/main'][0]['object']['sha']
    print('existing head', parent)
else:
    readme = open(os.path.join(ROOT, 'README.md'), 'rb').read()
    json.dump({'message': 'init', 'content': base64.b64encode(readme).decode()}, open('/tmp/_init.json', 'w'))
    init = curl(['-X', 'PUT', f'{API}/repos/{OWNER}/{REPO}/contents/README.md'],
                data_file='/tmp/_init.json', out_file='/tmp/_initresp.json')
    if 'commit' not in init:
        print('INIT FAIL', json.dumps(init)[:300]); sys.exit(1)
    parent = init['commit']['sha']
    print('init commit', parent)

files = []
for dirpath, dirnames, filenames in os.walk(ROOT):
    if '.git' in dirpath.split(os.sep):
        continue
    for fn in filenames:
        full = os.path.join(dirpath, fn)
        rel = os.path.relpath(full, ROOT)
        files.append((rel, full))
files.sort()
print('files:', len(files))

entries = []
for rel, full in files:
    content = open(full, 'rb').read()
    b64 = base64.b64encode(content).decode()
    json.dump({'content': b64, 'encoding': 'base64'}, open('/tmp/_blob.json', 'w'))
    r = curl(['-X', 'POST', f'{API}/repos/{OWNER}/{REPO}/git/blobs'],
             data_file='/tmp/_blob.json', out_file='/tmp/_blobresp.json')
    if 'sha' not in r:
        print('BLOB FAIL', rel, json.dumps(r)[:300]); sys.exit(1)
    entries.append({'path': rel.replace(os.sep, '/'), 'mode': '100644', 'type': 'blob', 'sha': r['sha']})
    print('  blob', rel, len(content), r['sha'][:8])

tree = post(f'/repos/{OWNER}/{REPO}/git/trees', {'tree': entries})
if 'sha' not in tree:
    print('TREE FAIL', json.dumps(tree)[:400]); sys.exit(1)
print('tree', tree['sha'])

commit = post(f'/repos/{OWNER}/{REPO}/git/commits', {
    'message': 'قص الخلفية أوفلاين: RVM في المتصفح، mp4 داخل وmp4 للشخصية خارج',
    'tree': tree['sha'],
    'parents': [parent],
})
if 'sha' not in commit:
    print('COMMIT FAIL', json.dumps(commit)[:400]); sys.exit(1)
print('commit', commit['sha'])

json.dump({'sha': commit['sha'], 'force': True}, open('/tmp/_refin.json', 'w'))
ref = curl(['-X', 'PATCH', f'{API}/repos/{OWNER}/{REPO}/git/refs/heads/main'],
           data_file='/tmp/_refin.json', out_file='/tmp/_ref.json')
print('ref', json.dumps(ref)[:200])
