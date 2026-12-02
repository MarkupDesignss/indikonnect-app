const ts=require('typescript'),fs=require('fs'),path=require('path');
const base=path.resolve(process.argv[2] || process.cwd()), src=path.join(base,'src');
const files=(d)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]);
const code=files(src).filter(f=>/\.[jt]sx?$/.test(f));
const pages=files(path.join(src,'app')).filter(f=>/\/page\.[jt]sx?$/.test(f));
const routes=pages.map(f=>'/'+path.relative(path.join(src,'app'),path.dirname(f)).split(path.sep).filter(x=>!x.startsWith('(')).join('/')).map(x=>x.replace(/\/\.$/,'' )||'/');
const canon=new Set(routes.filter((r,i)=>!fs.readFileSync(pages[i],'utf8').includes('LegacyRouteRedirect')));
const known=(r)=>canon.has(r)||(/^\/product\/[^/]+$/.test(r))||(/^\/policies\/(return-refund-policy|privacy-policy|terms-of-use|cookie-preferences|faqs)$/.test(r));
const syntax=[], imports=[], badRoutes=[], apiPaths=[], seen=[];
for(const f of code){const s=fs.readFileSync(f,'utf8'), sf=ts.createSourceFile(f,s,ts.ScriptTarget.Latest,true); const rel=path.relative(base,f);for(const d of sf.parseDiagnostics)syntax.push([rel,d.messageText]);
 if(rel.includes('_route-migration')||rel.includes('_routing')||s.includes('import LegacyRouteRedirect'))continue;
 function inspect(n){
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n)){
   const m=n.moduleSpecifier?.text;if(m&&(m.startsWith('@/')||m.startsWith('.'))){const target=m.startsWith('@/')?path.join(src,m.slice(2)):path.resolve(path.dirname(f),m);if(![target,...['.ts','.tsx','.js','.jsx','.json','.css','.d.ts'].map(x=>target+x),...['index.ts','index.tsx','index.js','index.jsx'].map(x=>path.join(target,x))].some(x=>fs.existsSync(x)&&fs.statSync(x).isFile()))imports.push([rel,m]);}
  }
  const check=(val)=>{if(!val||!ts.isStringLiteralLike(val))return;const v=val.text;if(!v.startsWith('/')||v.startsWith('//'))return;const r=v.split(/[?#]/)[0].replace(/\/+$/,'')||'/';seen.push([rel,v]);if(!known(r))badRoutes.push([rel,v]);};
  if(ts.isJsxAttribute(n)&&n.name.getText(sf)==='href')check(n.initializer&&ts.isJsxExpression(n.initializer)?n.initializer.expression:n.initializer);
  if(ts.isPropertyAssignment(n)&&['href','redirectTo'].includes(n.name.getText(sf).replace(/['"]/g,'')))check(n.initializer);
  if(ts.isCallExpression(n)&&(/^(router\.(push|replace)|withBasePath)$/.test(n.expression.getText(sf))))check(n.arguments[0]);
  if(rel.startsWith('src/lib/redux/api/')&&ts.isPropertyAssignment(n)&&['url','method'].includes(n.name.getText(sf)))apiPaths.push([rel,n.name.getText(sf),n.initializer.getText(sf)]);
  ts.forEachChild(n,inspect);
 }inspect(sf);
}
const duplicates=routes.filter((x,i)=>routes.indexOf(x)!==i);
const caseCollisions=routes.filter((x,i)=>routes.map(r=>r.toLowerCase()).indexOf(x.toLowerCase())!==i);
console.log(JSON.stringify({sourceFiles:code.length,pages:pages.length,canonical:canon.size,duplicates,caseCollisions,syntax,unresolvedLocalImports:imports,badRoutes,checked:seen.length,apiDeclarations:apiPaths.length},null,2));
if(duplicates.length||caseCollisions.length||syntax.length||badRoutes.length||imports.length)process.exitCode=1;
