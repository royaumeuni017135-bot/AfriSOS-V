import re,subprocess,glob,sys
new=open('server.ts').read()
old=subprocess.run(['git','show','HEAD:server.ts'],capture_output=True,text=True).stdout
files=[f for f in subprocess.run(['git','ls-files'],capture_output=True,text=True).stdout.split('\n') if re.search(r'\.test\.tsx?$',f)]
for t in files:
    src=open(t).read()
    if 'server.ts' not in src: continue
    for m in re.finditer(r"(?:toContain|includes|indexOf|toMatch|split)\(\s*(['\"`/])((?:\\.|(?!\1).)+)\1",src):
        lit=m.group(2)
        if m.group(1)=='/':
            try:
                if re.search(lit,old) and not re.search(lit,new): print('RE',t,lit[:80])
            except Exception: pass
            continue
        lit=lit.replace("\\'","'").replace('\\"','"').replace('\\n','\n')
        if lit in old and lit not in new: print(t,'|',lit[:90])
print('scan fin')
