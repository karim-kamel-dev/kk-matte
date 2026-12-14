import json, subprocess, sys

TOKEN_PATH = '/home/sandbox/.vault/github-token-kube-push-b1337e/password'
OWNER, REPO = 'karim-kamel-dev', 'kk-matte'
API = 'https://api.github.com'
TAG = 'v1.6.0'
token = open(TOKEN_PATH).read().strip()


def curl(args, data_file=None, out_file='/tmp/_r15.json'):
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
        return {'raw': open(out_file).read()[:400]}


BODY = """غرفة تعديل على النتيجة، بتشتغل على الماسك المحفوظ من غير ما تعيد الموديل — يعني التعديل بياخد ثواني مش دقايق.

- تنعيم الحواف: نعومة قابلة للضبط بدل الحد الحاد.
- توسيع / تقليص الماسك: بيشيل الخط الأخضر الملزوق في الشخص.
- إزالة الأخضر من الحواف: بيشيل المسحة الخضرا من الشعر والهدوم.
- تنظيف النقط: بيشيل الجزر الصغيرة اللي بتفضل لوحدها.
- لون الخلفية: أخضر أو أزرق أو أسود.
- قص البداية والنهاية.

المعاينة بتتحدّث وانت بتحرّك السلايدر، وبعد ما توصل للشكل اللي عايزه تدوس «طبّق على الفيديو» فيطلعلك mp4 جديد.

نفس الملف الواحد اللي فيه الموديل والكود — بيفتح من التحميلات من غير سيرفر ومن غير إنترنت."""


json.dump({'tag_name': TAG, 'name': 'الإصدار 1.6 — غرفة التعديل', 'body': BODY},
          open('/tmp/_rel15.json', 'w'))
rel = curl(['-X', 'POST', f'{API}/repos/{OWNER}/{REPO}/releases'], data_file='/tmp/_rel15.json')
print('RELEASE:', json.dumps({k: rel.get(k) for k in ('id', 'tag_name', 'html_url', 'message')}))
if 'id' not in rel:
    sys.exit(1)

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

head = curl([f'{API}/repos/{OWNER}/{REPO}/git/refs/heads/main'])
sha = head['object']['sha']
json.dump({'ref': 'refs/tags/' + TAG, 'sha': sha}, open('/tmp/_tag15.json', 'w'))
tag = curl(['-X', 'POST', f'{API}/repos/{OWNER}/{REPO}/git/refs'], data_file='/tmp/_tag15.json')
print('TAG:', json.dumps({'ref': tag.get('ref'), 'sha': (tag.get('object') or {}).get('sha'), 'message': tag.get('message')}))
