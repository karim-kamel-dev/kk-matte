import base64, json, subprocess

TOKEN_PATH = '/home/sandbox/.vault/github-token-kube-push-b1337e/password'
OWNER, REPO = 'karim-kamel-dev', 'kk-matte'
API = 'https://api.github.com'
token = open(TOKEN_PATH).read().strip()

path = '/downloads/kk-matte/repo/README.md'
content = open(path, 'rb').read().decode()
# تصحيح حجم التحميل الأول بناءً على القياس الفعلي
content = content.replace('أول تحميل بياخد حوالي ٢٥ ميجا (الموديل + wasm)، وبعدها المتصفح بيكاشها.',
                          'أول تحميل بياخد حوالي ١٧ ميجا (الموديل ١٤.٣ ميجا + wasm مضغوط)، وبعدها المتصفح بيكاشها.')

json.dump({'message': 'تصحيح حجم التحميل الأول في الوصف',
           'content': base64.b64encode(content.encode()).decode(),
           'sha': subprocess.run(['curl', '-sS', '-H', 'Authorization: Bearer ' + token,
                                  f'{API}/repos/{OWNER}/{REPO}/contents/README.md'],
                                 capture_output=True, text=True).stdout and json.loads(
               subprocess.run(['curl', '-sS', '-H', 'Authorization: Bearer ' + token,
                               f'{API}/repos/{OWNER}/{REPO}/contents/README.md'],
                              capture_output=True, text=True).stdout)['sha']},
          open('/tmp/_readme.json', 'w'))

r = subprocess.run(['curl', '-sS', '-X', 'PUT', '-H', 'Authorization: Bearer ' + token,
                    '-H', 'Accept: application/vnd.github+json',
                    '--data-binary', '@/tmp/_readme.json',
                    f'{API}/repos/{OWNER}/{REPO}/contents/README.md'], capture_output=True, text=True)
try:
    d = json.loads(r.stdout)
    print('updated:', d.get('commit', {}).get('sha', d.get('message')))
except Exception:
    print('raw', r.stdout[:300])
