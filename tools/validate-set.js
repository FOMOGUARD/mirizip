const { chromium } = require('playwright-core');
const fs=require('fs'),path=require('path');
const REPO='/home/hatch/workspace/mirizip-combined',NM='/tmp/h/node_modules';
const raw=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const only=(process.argv[4]||'').split(',').filter(Boolean);
const cases=(Array.isArray(raw)?raw:raw.cases)
 .filter(c=>!only.length||only.includes(c.id))
 .map(c=>({...c,file:c.file.replace(/^~\//,process.env.HOME+'/')}));
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox']});
 const out=[];
 for(const c of cases){
  const t0=Date.now(); const pg=await b.newPage({viewport:{width:1400,height:900}});
  let err='';
  pg.on('pageerror',e=>err+=e.message+';');
  await pg.route('**/*',async r=>{const u=new URL(r.request().url());let f=null;
   if(u.host==='mj.test')f=path.join(REPO,u.pathname);
   else if(u.host==='cdn.jsdelivr.net'){const m=u.pathname.match(/^\/npm\/((?:@[^/]+\/)?[^@/]+)@[^/]+\/(.*)$/);if(m)f=path.join(NM,m[1],m[2]);}
   else if(u.host==='cdnjs.cloudflare.com')f=path.join(NM,'pdfjs-dist',u.pathname.replace(/^.*3\.11\.174\//,'').replace(/^(pdf[^/]*\.js)$/,'build/$1'));
   if(!f||!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.abort();
   let body=fs.readFileSync(f);
   if(f.endsWith('js/create.js'))body=Buffer.from(body.toString().replace(/\n\}\)\(\);\s*$/,'\nwindow.S=S;window.__show=show;\n})();\n'));
   const ct=f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':f.endsWith('.wasm')?'application/wasm':'application/octet-stream';
   r.fulfill({body,contentType:ct,headers:{'access-control-allow-origin':'*'}});});
  try{
   await pg.goto('http://mj.test/create.html');
   await pg.setInputFiles('#file',c.file);
   if(c.page){
     await pg.waitForFunction(p=>[...document.querySelectorAll('#thumbs button .cap')].some(e=>e.textContent.startsWith(p+'쪽')),c.page,{timeout:120000});
     await pg.evaluate(p=>{[...document.querySelectorAll('#thumbs button')].find(e=>e.querySelector('.cap').textContent.startsWith(p+'쪽')).click()},c.page);
   }
   await pg.waitForFunction(()=>{const v=id=>!document.getElementById(id).hidden;return v('sum')||v('s3')||v('s2')||v('s5')},null,{timeout:240000});
   await pg.waitForTimeout(500);
   const r=await pg.evaluate(()=>{const v=id=>!document.getElementById(id).hidden;
     return {stage:v('sum')?'sum':v('s3')?'s3-manual':v('s2')?'s2-crop':v('s5')?'s5':'other',
      head:document.getElementById('sumHead').textContent,
      risks:[...document.querySelectorAll('#riskList li')].map(e=>e.textContent),
      list:[...document.querySelectorAll('#sumList li')].map(e=>e.textContent.replace(/\s+/g,' ')),
      rooms:(window.S&&S.rooms||[]).map(r=>r.name), risky:window.S?S.risky:null,
      problems:window.S&&S.problems?S.problems.length:null,
      s3msg:document.getElementById('s3msg').textContent,
      s2msg:document.getElementById('s2msg').textContent};});
   out.push({...c,...r,sec:Math.round((Date.now()-t0)/1000),err});
  }catch(e){out.push({...c,stage:'timeout/error',error:String(e).slice(0,200),sec:Math.round((Date.now()-t0)/1000),err});}
  console.log(JSON.stringify(out[out.length-1]));
  await pg.close();
 }
 fs.writeFileSync(process.argv[3]||'/tmp/h/results.json',JSON.stringify(out,null,1));
 await b.close();
})();
