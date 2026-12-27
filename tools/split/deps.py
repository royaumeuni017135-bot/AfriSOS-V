import re,sys
f='server.ts'
L=open(f).read().split('\n')
s=int(sys.argv[1])-1; e=int(sys.argv[2])
block='\n'.join(L[s:e])
rest='\n'.join(L[:s]+L[e:])
# top-level declared names in rest
decl=set(re.findall(r'^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)',rest,re.M))
# imported names
for m in re.finditer(r'^import\s+([^;]*?)\s+from\s+["\'][^"\']+["\'];?',rest,re.M|re.S):
    spec=m.group(1)
    for n in re.findall(r'[A-Za-z_$][\w$]*',spec):
        if n not in ('type','as','from'): decl.add(n)
# names defined inside block top-level
own=set(re.findall(r'^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)',block,re.M))
def strip_line(l):
    l=re.sub(r'^\s*//.*$','',l)
    l=re.sub(r'\s//\s.*$','',l)
    l=re.sub(r'"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'','""',l)
    return l
ids=set(re.findall(r'(?<![\w$.])([A-Za-z_$][\w$]*)','\n'.join(strip_line(l) for l in block.split('\n'))))
used=sorted((ids&decl)-own)
print('USED:',used)
print('OWN:',sorted(own))
# own names used outside block
out=[n for n in own if re.search(r'(?<![\w$.])'+re.escape(n)+r'\b',rest)]
print('OWN USED OUTSIDE:',out)
