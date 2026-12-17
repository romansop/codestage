// Document check for docs/: anchors, links, requirement coverage, Mermaid syntax.
// Usage: node scripts/docs-links.mjs [docs folder] [--write]
// --write regenerates the link definition block at the end of each document.
import fs from 'node:fs'; import path from 'node:path'; import {createRequire} from 'node:module'; import {pathToFileURL} from 'node:url'
const dir=process.argv[2]??'docs', write=process.argv.includes('--write')
const files={spec:'SPECIFICATION.md',arch:'ARCHITECTURE.md',plan:'IMPLEMENTATION_PLAN.md'}
const MARK='<!-- link definitions: generated, do not edit below this line -->'
const idRe=/\[((?:FMT|EL-[A-Z]+|RUN|OUT|REH|UI|CLI|AGT|SEC|NFR|LAT|A|D|R)-\d+|P\d|P-LATER)\](?![(\[:])/g
const fileOf=id=>/^(A|D|R)-\d+$/.test(id)?files.arch:/^P/.test(id)?files.plan:files.spec
const body={},anchors={},slugs={}
for(const f of Object.values(files)){const t=fs.readFileSync(path.join(dir,f),'utf8');const i=t.indexOf(MARK);if(i<0)throw new Error('no marker '+f);body[f]=t.slice(0,i)
  anchors[f]=new Set([...body[f].matchAll(/<a id="([^"]+)"><\/a>/g)].map(m=>m[1]))
  slugs[f]=new Set(body[f].split('\n').filter(l=>/^#{1,6} /.test(l)).map(l=>l.replace(/^#+ /,'').toLowerCase().replace(/[^\w\- ]/g,'').replace(/ /g,'-')))}
const noCode=t=>{let out=[],fence=null;for(const l of t.split('\n')){const m=l.match(/^\s*(`{3,})/);if(m){if(!fence)fence=m[1].length;else if(m[1].length>=fence)fence=null;out.push('');continue}out.push(fence?'':l)}return out.join('\n')}
let problems=0;const bad=m=>{problems++;console.log('PROBLEM',m)}
for(const f of Object.values(files)){const text=noCode(body[f]);const ids=[...new Set([...text.matchAll(idRe)].map(m=>m[1]))]
  for(const id of ids){const tf=fileOf(id);if(!anchors[tf].has(id.toLowerCase()))bad(`${f}: [${id}] has no anchor in ${tf}`)}
  for(const m of text.matchAll(/\]\(([^)#]*)(?:#([^)]+))?\)/g)){const tf=m[1]||f;if(/^https?:/.test(tf))continue;if(!body[tf]){bad(`${f}: link to unknown file ${tf}`);continue}if(m[2]&&!anchors[tf].has(m[2])&&!slugs[tf].has(m[2]))bad(`${f}: bad anchor ${tf}#${m[2]}`)}
  const defs=ids.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(id=>`[${id}]: ${fileOf(id)===f?'':fileOf(id)}#${id.toLowerCase()}`).join('\n')
  if(write)fs.writeFileSync(path.join(dir,f),body[f]+MARK+'\n\n'+defs+'\n')
  console.log(f,'ids referenced:',ids.length,'anchors defined:',anchors[f].size)}
// coverage
const reqIds=[...anchors[files.spec]];const plan=noCode(body[files.plan]);const byTask={}
for(const l of plan.split('\n')){const m=l.match(/^\| (P\d)-T\d+ /)||l.match(/^\| \d+ \|.*\[LAT/)&&['','P-LATER'];if(!m)continue;for(const x of l.matchAll(idRe)){const id=x[1].toLowerCase();if(anchors[files.spec].has(id))(byTask[id]??=new Set()).add(m[1])}}
for(const id of reqIds)if(!byTask[id])bad(`requirement ${id} is in no plan task`)
const sec=plan.slice(plan.indexOf("## 3. Requirement coverage"),plan.indexOf("## 4. Decisions"));const byCov={}
for(const l of sec.split('\n')){if(!l.startsWith('| ['))continue;const [,c1,c2]=l.split('|');const phases=[...c2.matchAll(idRe)].map(m=>m[1]);let expanded=[];const parts=c1.split(',');for(const p of parts){const r=[...p.matchAll(idRe)].map(m=>m[1]);if(/ to /.test(p)&&r.length===2){const pre=r[0].replace(/\d+$/,'');for(let i=+r[0].match(/\d+$/)[0];i<=+r[1].match(/\d+$/)[0];i++)expanded.push(pre+i)}else expanded.push(...r)}
  for(const id of expanded){if(byCov[id.toLowerCase()])bad('coverage table lists twice: '+id);byCov[id.toLowerCase()]=new Set(phases)}}
for(const id of reqIds){const a=[...(byTask[id]||[])].sort().join(','),b=[...(byCov[id]||[])].sort().join(',');if(a!==b)bad(`coverage mismatch ${id}: tasks=${a} table=${b}`)}
// unused anchors in arch (A/D/R never referenced anywhere)
const allText=Object.values(body).map(noCode).join('\n');for(const f of Object.values(files))for(const a of anchors[f]){if(![...allText.matchAll(idRe)].some(m=>m[1].toLowerCase()===a))console.log('note: never referenced:',a)}
// mermaid
const req=createRequire(import.meta.url);const mermaid=(await import(pathToFileURL(req.resolve('mermaid')).href)).default
for(const f of Object.values(files))for(const m of body[f].matchAll(/^```mermaid[^\n]*\n([\s\S]*?)^```/gm)){try{const r=await mermaid.parse(m[1]);console.log(f,'mermaid ok',r.diagramType)}catch(e){bad(`${f}: mermaid: ${String(e.message).split('\n')[0]}`)}}
console.log(problems?`${problems} problem(s)`:'ALL OK');process.exitCode=problems?1:0
