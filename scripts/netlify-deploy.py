import hashlib, json, os, sys, zipfile, urllib.request, time

TOKEN = open('/home/sandbox/.vault/netlify-token-392519/password').read().strip()
SITE = sys.argv[1]
BASE = 'https://api.netlify.com/api/v1'

def req(method, path, data=None, ctype='application/json', raw=False):
    r = urllib.request.Request(BASE + path, data=data, method=method)
    r.add_header('Authorization', 'Bearer ' + TOKEN)
    r.add_header('Content-Type', ctype)
    with urllib.request.urlopen(r, timeout=90) as resp:
        body = resp.read()
        return json.loads(body) if not raw and body else body

def sha1(b): return hashlib.sha1(b).hexdigest()

files, blobs = {}, {}
for root, _, names in os.walk('dist'):
    for n in names:
        p = os.path.join(root, n)
        b = open(p, 'rb').read()
        rel = '/' + os.path.relpath(p, 'dist').replace(os.sep, '/')
        files[rel] = sha1(b); blobs[rel] = b

funcs, fblobs = {}, {}
for n in sorted(os.listdir('.netlify/functions')):
    p = os.path.join('.netlify/functions', n)
    zpath = '/tmp/fn-' + n + '.zip'
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        z.write(p, n)
    b = open(zpath, 'rb').read()
    name = n.rsplit('.', 1)[0]
    funcs[name] = {'sha': sha1(b)}
    fblobs[name] = b

deploy = req('POST', f'/sites/{SITE}/deploys', json.dumps({'files': files, 'functions': funcs}).encode())
did = deploy['id']
print('deploy', did, 'state', deploy.get('state'), 'required', len(deploy.get('required', [])))
for path in deploy.get('required', []):
    if path.startswith('functions/'):
        name = path.split('/', 1)[1]
        req('PUT', f'/deploys/{did}/functions/{name}', fblobs[name], 'application/zip', raw=True)
    else:
        req('PUT', f'/deploys/{did}/files{path}', blobs[path], 'application/octet-stream', raw=True)
for _ in range(20):
    d = req('GET', f'/deploys/{did}')
    if d.get('state') in ('ready', 'error'):
        print('final state', d.get('state'), 'functions', d.get('available_functions'), d.get('error_message'))
        break
    time.sleep(2)
