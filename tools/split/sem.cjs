const ts=require('typescript');
const files=process.argv.slice(2);
const p=ts.createProgram(files,{noResolve:true,skipLibCheck:true,target:99,module:99,jsx:4,strict:false,noEmit:true,types:[]});
for(const f of files){const sf=p.getSourceFile(f);
 for(const d of [...p.getSyntacticDiagnostics(sf),...p.getSemanticDiagnostics(sf)]){
  if([2304,2552,2451,2448,2454,1005,2339].includes(d.code)&&d.code!==2339||d.code<2000){console.log(f,d.code,ts.flattenDiagnosticMessageText(d.messageText,'\n').slice(0,120), sf.getLineAndCharacterOfPosition(d.start).line+1)}}}
