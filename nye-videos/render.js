const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const [,,dir,out,mode]=process.argv;const root=__dirname;
const srv=http.createServer((q,s)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';
 fs.readFile(p,(e,d)=>{if(e){s.writeHead(404);return s.end();}s.writeHead(200,{'Content-Type':/\.m?js$/.test(p)?'text/javascript':p.endsWith('.json')?'application/json':'text/html'});s.end(d);});}).listen(+process.env.PORT||8765);
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:1920,height:1080}});pg.on('console',m=>console.log('C:',m.text()));pg.on('pageerror',e=>console.log('E:',e.message));
await pg.goto(`http://localhost:${process.env.PORT||8765}/${dir}/`);await pg.waitForFunction('window.ready',null,{timeout:60000});
fs.mkdirSync(out,{recursive:true});
const times=mode==='test'?(process.env.TT||'1,3,8,13,16.5,17.5,19.5').split(',').map(Number):[...Array(600).keys()].map(i=>i/30);
for(let i=0;i<times.length;i++){await pg.evaluate(t=>renderAt(t),times[i]);await pg.screenshot({path:`${out}/f${String(i).padStart(4,'0')}.png`});if(i%50==0)console.log('frame',i);}
await b.close();srv.close();})();
