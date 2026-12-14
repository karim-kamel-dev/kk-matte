import base64, re, subprocess, sys

AR = '/tmp/ar.css'
LA = '/tmp/la.css'
OUT = '/tmp/fonts.css'

block_re = re.compile(r'@font-face\s*\{(.*?)\}', re.S)


def parse(path):
    out = []
    for m in block_re.finditer(open(path).read()):
        body = m.group(1)
        weight = re.search(r'font-weight:\s*(\d+)', body).group(1)
        url = re.search(r'url\((https://[^)]+\.woff2)\)', body).group(1)
        ur = re.search(r'unicode-range:\s*([^;]+);', body).group(1).strip()
        out.append((weight, url, ur))
    return out


def keep(ur):
    return ur.startswith('U+0600-06FF') or ur.startswith('U+0000-00FF')


def emit(family, entries):
    css = []
    for weight, url, ur in entries:
        if not keep(ur):
            continue
        raw = subprocess.run(['curl', '-sS', url], capture_output=True).stdout
        if len(raw) < 1000:
            print('download failed', url, file=sys.stderr)
            continue
        b64 = base64.b64encode(raw).decode()
        css.append(
            '@font-face{font-family:"%s";font-style:normal;font-weight:%s;font-display:swap;'
            'src:url(data:font/woff2;base64,%s) format("woff2");unicode-range:%s;}'
            % (family, weight, b64, ur))
        print('  %s %s %d bytes' % (family, weight, len(raw)), file=sys.stderr)
    return css


css = []
css += emit('IBM Plex Sans Arabic', parse(AR))
css += emit('IBM Plex Sans', parse(LA))
open(OUT, 'w').write('\n'.join(css))
print('wrote', OUT, len(open(OUT).read()) // 1024, 'KB')
