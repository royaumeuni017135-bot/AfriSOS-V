const ts=require('typescript'),fs=require('fs');
for(const f of process.argv.slice(2)){const r=ts.transpileModule(fs.readFileSync(f,'utf8'),{reportDiagnostics:true,compilerOptions:{jsx:4,target:99}});console.log(f,r.diagnostics.length);r.diagnostics.slice(0,3).forEach(d=>console.log(d.messageText))}
