"""Rewrite the file list and version in sw.js. Run after changing any app file;
a new VERSION is what makes installed phones pick up the update."""
import hashlib, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = ['index.html', 'manifest.webmanifest', 'logo.png']
files += ['icons/' + f for f in sorted(os.listdir(os.path.join(root, 'icons')))]
files += ['img/' + f for f in sorted(os.listdir(os.path.join(root, 'img')))]
h = hashlib.sha256()
for f in files:
    h.update(f.encode()); h.update(open(os.path.join(root, f), 'rb').read())
block = "// BUILD:START\nconst VERSION='%s';\nconst ASSETS=[\n  './',\n%s\n];\n// BUILD:END" % (
    h.hexdigest()[:12], ',\n'.join("  '%s'" % f for f in files))
p = os.path.join(root, 'sw.js')
s = open(p).read()
s = re.sub(r'// BUILD:START.*?// BUILD:END', block, s, flags=re.S)
open(p, 'w').write(s)
print('sw.js version', h.hexdigest()[:12], len(files), 'files')
