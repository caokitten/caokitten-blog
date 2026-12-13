import fs from 'node:fs'
import { resolve } from 'node:path'
const dir = resolve(process.argv[2] || '.cache/gallery')
fs.mkdirSync(dir, { recursive: true })
const src = 'src/assets/writing/'
const rows = JSON.parse(fs.readFileSync(src + 'index.json', 'utf8'))
for (const file of ['index.json', 'LICENSE']) fs.copyFileSync(src + file, resolve(dir, file))
for (const row of rows) row.svg = fs.readFileSync(src + row.id + '/' + row.key + '.svg', 'utf8')
fs.writeFileSync(
  resolve(dir, 'index.html'),
  `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>小窝 · 图标手册</title>
<style>
body{font:16px system-ui;background:#eff4f9;color:#293b50;margin:4vw auto;width:min(92%,1120px)}
.dark{background:#161e2b;color:#edf3fa;color-scheme:dark}
header{position:sticky;top:0;background:inherit;padding:14px 0;z-index:1}
select,input,button{font:inherit;color:inherit;padding:10px;border-radius:12px;background:light-dark(white,#202b3b);border:1px solid transparent;margin:2px}
button{cursor:pointer}button:hover{border-color:#729bc3}
section{display:grid;gap:6px;grid-template-columns:repeat(auto-fit,minmax(132px,1fr))}
section button{font-size:14px;padding:16px 4px}svg{display:block;margin:0 auto 10px;width:var(--size,26px);height:auto}
small{font:14px monospace;opacity:.7}output{margin-left:10px}
</style>
<h1>小窝 · 图标手册</h1>
<header><select id="theme" aria-label="风格"><option value="">全部风格</option></select>
<input id="term" type="search" placeholder="名称或语义，例如 concept">
<select id="size" aria-label="尺寸"><option>26</option><option>16</option><option>18</option><option>22</option><option>48</option></select>
<button id="toggle">切换昼夜</button><output id="tip">点击图标复制语法</output></header><main></main>
<script>
const rows=${JSON.stringify(rows)},main=document.querySelector('main')
for(const name of new Set(rows.map(r=>r.name)))theme.add(new Option(name,name))
function draw(){
main.replaceChildren()
for(const row of rows){
if(theme.value&&theme.value!==row.name||!row.key.includes(term.value.toLowerCase()))continue
if(!main.querySelector('#'+row.id))main.insertAdjacentHTML('beforeend','<h2>'+row.name+' <small>'+row.id+' · #'+row.color+'</small></h2><section id="'+row.id+'"></section>')
const b=document.createElement('button')
b.innerHTML=row.svg+row.key
b.firstChild.style.color='#'+row.color
b.title=':icon['+row.id+'/'+row.key+']'
b.onclick=async()=>{try{await navigator.clipboard.writeText(b.title);tip.textContent='已复制 '+b.title}catch{prompt('复制',b.title)}}
main.querySelector('#'+row.id).append(b)
}
}
theme.onchange=term.oninput=draw
size.onchange=()=>main.style.setProperty('--size',size.value+'px')
toggle.onclick=()=>document.body.classList.toggle('dark')
draw()
</script></html>`,
)
