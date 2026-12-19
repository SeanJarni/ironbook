"""Rebuild ../index.html from the React source in this folder.
   npm install, then: python3 build.py, then: python3 ../tools/build_sw.py"""
import subprocess, os
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
subprocess.run('npx tailwindcss -i src/input.css -o build.css --minify', shell=True, check=True, cwd=here)
subprocess.run("npx esbuild src/main.jsx --bundle --minify --format=iife --define:process.env.NODE_ENV='\"production\"' --loader:.js=jsx --outfile=build.js", shell=True, check=True, cwd=here)
css = open(os.path.join(here, 'build.css')).read(); js = open(os.path.join(here, 'build.js')).read().replace('</script', '<\\/script')
p = os.path.join(root, 'index.html'); html = open(p).read()
head = html[:html.index('<style>')]
open(p, 'w').write(head + '<style>' + css + '</style>\n</head>\n<body>\n<div id="root"></div>\n<script>' + js + '</script>\n</body>\n</html>')
for f in ('build.css', 'build.js'): os.remove(os.path.join(here, f))
print('index.html rebuilt')
