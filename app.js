const el=id=>document.getElementById(id), fmt=n=>n.toLocaleString('en-US')
const names=['Battery pack','Drive motor','Inverter','Body shell','Seat set','Brake kit']
const labels=['New demand','Assembly capacity','Outbound capacity','Finished stock at start','Vehicle safety stock']
function simulate([d,a,o,f,target],rows){
 const need=Math.max(0,d+target-f)
 const parts=rows.map(([s,t,i,safety])=>{
 const r=Math.min(s,t,Math.max(0,need+safety-i))
 return {r,safety,available:r+i,missing:Math.max(0,need-r-i),cause:s===t?'supply and inbound':s<t?'supply':'inbound'}
 })
 const kits=Math.min(...parts.map(p=>p.available)),build=Math.min(need,a,kits),ship=Math.min(d,o,build+f)
 return {need,parts,kits,build,ship,gap:d-ship,end:f+build-ship}
}
const field=(l)=>'<span class="adjusted" hidden></span><input type="number" min="0" max="999999999" step="1" aria-label="'+l+'">'
el('plan').innerHTML=labels.map(l=>'<label>'+l+field(l)+'</label>').join('')+'<div><small>Required build</small><b id="need"></b></div>'
el('parts').innerHTML=names.map((n,i)=>'<tr><td>S'+String(i+1).padStart(2,'0')+' · '+n+'</td>'+['Supply','Inbound','Opening stock','Safety target'].map(l=>'<td>'+field(n+' '+l)+'</td>').join('')+'<td></td><td></td><td></td><td></td></tr>').join('')
const inputs=[...document.querySelectorAll("#plan input,#parts input")]

const now=new Date(), origin=now.getFullYear()*12+now.getMonth()
let start,prior,plan,active,forecast
function month(m){
 return new Date(Math.floor((start+m)/12),(start+m)%12,1).toLocaleDateString('en-US',{month:'short',year:'2-digit'})
}
const types=['Demand surge','Demand decline','Supplier shortage','Supplier shutdown','Manufacturing disruption','Inbound logistics disruption','Outbound logistics disruption','Inventory reduction mandate']
const supplierNames=names.map((n,i)=>'S0'+(i+1)+' · '+n)
const categories=['Finished vehicles','All parts','All inventory',...supplierNames]
const metrics={
 'New demand':x=>x.v[0],Production:x=>x.build,Deliveries:x=>x.ship,
 'Closing backlog':x=>x.gap,'Finished stock':x=>x.end,
 'Parts stock (units)':x=>x.parts.reduce((s,p)=>s+p.available-x.build,0),
 'Carrying cost ($)':x=>Math.round(x.money.holding),
 'Backlog cost ($)':x=>Math.round(x.money.delay),
 'Response premiums ($)':x=>Math.round(x.money.premium),
 'Inventory value ($)':x=>Math.round(x.money.inventory),
 'Parts below target':x=>x.parts.filter(p=>p.available-x.build<p.safety).length
}
const actions=['Assembly overtime','Alternate supplier','Expedited inbound freight','Extra outbound carriers','Pre-build inventory']
const titles=['Baseline','With challenges','After responses']
let events=[],responses=[],baseline,challenged,managed
function base(){
 return [100,105,110,10,10,...names.flatMap((_,i)=>[105+i,110,20,20])]
}
const assumptions=[
 ['Vehicle selling price',40000],['Assembly per vehicle',4500],['Delivery per vehicle',500],
 ['Annual carrying rate (%)',18],['Backlog per vehicle/month',500],
 ['Overtime per extra build',800],['Alternate source premium (%)',20],
 ['Rush freight per part',150],['Extra carrier per vehicle',350],
 ...names.map((n,i)=>[n+' · unit cost',[9000,3500,1800,6000,1300,900][i]])
]
let rates
const usd=n=>Math.round(n).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0})
function resetRates(){
 rates=assumptions.map(a=>a[1])
 el('rates').innerHTML=assumptions.map(([label,n],i)=>'<label>'+label+'<input type="number" min="0" step="0.01" data-rate="'+i+'" value="'+n+'"></label>').join('')
}
el('rates').oninput=({target:t})=>{
 rates[t.dataset.rate]=Math.max(0,Number(t.value)||0)
 render()
}
el('rates').onchange=({target:t})=>{t.value=rates[t.dataset.rate]}
el('defaultRates').onclick=()=>{resetRates();render()}
function financials(x,regular){
 const [price,labor,delivery,annual,late,ot,alt,rush,carrier,...costs]=rates
 const standard=costs.reduce((s,c)=>s+c,labor)
 let opening=x.v[3]*standard,inventory=x.end*standard,source=0,freight=0
 x.parts.forEach((p,i)=>{
   opening+=x.v[7+4*i]*costs[i]
   inventory+=(p.available-x.build)*costs[i]
   source+=Math.max(0,p.r-regular[5+4*i])*costs[i]*alt/100
   freight+=Math.max(0,p.r-regular[6+4*i])*rush
 })
 const overtime=Math.max(0,x.build-regular[1])*ot
 const transport=Math.max(0,x.ship-regular[2])*carrier
 const premium=overtime+source+freight+transport
 const revenue=x.ship*price,variable=x.ship*(standard+delivery)
 const holding=(opening+inventory)/2*annual/1200,delay=x.gap*late
 const burden=holding+delay+premium
 return {revenue,variable,holding,delay,overtime,source,freight,transport,premium,burden,contribution:revenue-variable-burden,inventory,pending:x.gap*price}
}
const lines=[
 ['Revenue','revenue'],['Standard cost of deliveries','variable'],['Inventory carrying cost','holding'],['Backlog cost','delay'],
 ['Assembly overtime','overtime'],['Alternate supplier','source'],['Expedited inbound','freight'],['Extra carriers','transport'],
 ['Response premiums','premium'],['Carrying + backlog + premiums','burden'],['Net contribution','contribution'],
 ['Closing inventory value','inventory'],['Open orders at selling price','pending']
]
const metricNames=Object.fromEntries(lines.map(([name,k])=>[k,name]))
const planNames=[...titles,'With challenges − baseline','After responses − with challenges','After responses − baseline']
const snapshot=k=>k==='inventory'||k==='pending'
const amount=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:6})
function periodData(m){
 return [baseline,challenged,managed].map(arr=>{
   if(m>=0)return arr[m].money
   const totals={}
   for(const [,k] of lines)totals[k]=snapshot(k)?arr[11].money[k]:arr.reduce((s,x)=>s+x.money[k],0)
   return totals
 })
}
const ref=(k,j,m)=>' data-calc="'+[k,j,m].join(',')+'"'
function link(k,j,m,n,caption=amount(n)){
 return '<button class="calc" aria-label="'+metricNames[k]+', '+planNames[j]+', '+caption+', show calculation"'+ref(k,j,m)+'>'+caption+'</button>'
}
const equations={
 revenue:'Vehicles delivered × selling price',
 variable:'Vehicles delivered × (six parts + assembly + normal delivery)',
 holding:'(Opening inventory value + closing inventory value) ÷ 2 × annual carrying rate ÷ 12',
 delay:'Closing backlog × monthly penalty per vehicle',
 overtime:'Max(0, builds − regular assembly capacity) × overtime premium',
 source:'Sum by part of max(0, receipts − regular supply capacity) × unit cost × alternate sourcing rate',
 freight:'Sum by part of max(0, receipts − regular inbound capacity) × rush freight rate',
 transport:'Max(0, deliveries − regular outbound capacity) × extra carrier premium',
 premium:'Overtime + alternate supplier + expedited inbound + extra carriers',
 burden:'Carrying cost + backlog cost + response premiums',
 contribution:'Revenue − standard cost of deliveries − carrying cost − backlog cost − response premiums',
 inventory:'Finished vehicles × manufacturing cost + sum of each part quantity × unit cost',
 pending:'Closing backlog × selling price'
}
const components={premium:['overtime','source','freight','transport'],burden:['holding','delay','premium'],contribution:['revenue','variable','holding','delay','premium']}
function detailTable(head,rows){
 return '<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function explain(k,j,m){
 const data=periodData(m)
 const box=(text,math)=>'<div class="math"><p>'+text+'</p>'+math+'</div>'
 if(j>=3){
   const [u,v]=[[1,0],[2,1],[2,0]][j-3]
   const a=data[u][k],b=data[v][k]
   return box(planNames[j],link(k,u,m,a)+' − '+link(k,v,m,b)+' = '+amount(a-b))+
   detailTable(['Plan',metricNames[k]], [u,v].map(i=>[titles[i],link(k,i,m,data[i][k])]))+'<p>Select either amount to trace its inputs. For expenses, a negative change means a saving.</p>'
 }
 const val=data[j][k],arr=[baseline,challenged,managed][j]
 const breakdown=components[k]
 let html=''
 if(breakdown){
   const sign=k==='contribution'?' − ':' + '
   html=box(equations[k],breakdown.map(key=>link(key,j,m,data[j][key])).join(sign)+' = '+amount(val))+
    detailTable(['Cost or revenue','Amount'],breakdown.map(key=>[metricNames[key],link(key,j,m,data[j][key])]))
 }
 if(m<0&&!snapshot(k)){
   const months=arr.map(x=>x.money[k])
   return html+box('12-month total · '+equations[k],'Sum of monthly amounts = '+amount(val))+
   detailTable(['Month','Monthly input','Amount'],arr.map((x,i)=>[month(i),monthlyInput(k,x),link(k,j,i,months[i])]))+'<p>Choose a monthly amount to inspect the calculation.</p>'
 }
 if(html)return html
 const idx=m<0?11:m,x=arr[idx],v=x.v,reg=j===2?challenged[idx].v:v
 const [price,labor,delivery,annual,late,ot,alt,rush,carrier,...costs]=rates
 const standard=costs.reduce((s,c)=>s+c,labor)
 const units=names.map((n,i)=>[n,v[7+i*4],x.parts[i].available-x.build,costs[i]])
 const stocks=[['Finished vehicles',v[3],x.end,standard],...units]
 const opening=stocks.reduce((s,[,qty,,cost])=>s+qty*cost,0)
 const standardMath=box('Manufacturing cost per vehicle · six parts + assembly',costs.map(amount).join(' + ')+' + '+amount(labor)+' = '+amount(standard))
 const fee=(qty,cap,rate)=>'max(0, '+fmt(qty)+' − '+fmt(cap)+') × '+amount(rate)
 let math='',extra=''
 switch(k){
 case 'revenue':math=fmt(x.ship)+' × '+amount(price);break
 case 'variable':math=fmt(x.ship)+' × ('+amount(standard)+' + '+amount(delivery)+')';extra=standardMath+detailTable(['Component','Unit cost'],units.map(([n,,,c])=>[n,amount(c)]));break
 case 'delay':case 'pending':
 math=fmt(x.gap)+' × '+amount(k==='delay'?late:price)
 extra=box('Closing backlog · new orders + prior backlog − deliveries',x.v[0]+' + '+x.backlog+' − '+x.ship+' = '+x.gap);break
 case 'overtime':math=fee(x.build,reg[1],ot);break
 case 'transport':math=fee(x.ship,reg[2],carrier);break
 case 'source':case 'freight':{
 const source=k==='source'
 const rows=x.parts.map((p,i)=>{
 const cap=reg[(source?5:6)+4*i],qty=Math.max(0,p.r-cap),rate=source?costs[i]*alt/100:rush
 return [names[i],p.r,cap,qty,source?amount(costs[i])+' × '+alt+'%':amount(rate),amount(qty*rate)]
 })
 math='Sum of six part premiums'
 extra=detailTable(['Part','Received','Regular cap','Extra units','Rate per extra unit','Premium'],rows);break
 }
 case 'inventory':case 'holding':
 math=k==='holding'?'('+amount(opening)+' + '+amount(x.money.inventory)+') ÷ 2 × '+annual+'% ÷ 12':stocks.map(([,,qty,c])=>amount(qty*c)).join(' + ')
 extra=detailTable(['Item','Unit value','Opening qty','Opening value','Closing qty','Closing value'],stocks.map(([n,a,b,c])=>[n,amount(c),a,amount(a*c),b,amount(b*c)]).concat([['Total','','',amount(opening),'',amount(x.money.inventory)]]))+standardMath;break
 }
 return (m<0?'<p>Closing balance at '+month(idx)+'. This figure uses the final month only.</p>':'')+box(equations[k],math+' = '+amount(val))+extra+
 (['overtime','transport','source','freight'].includes(k)?'<p>Regular capacity includes applicable disruptions before management adds capacity. Only extra units used incur premiums.</p>':'')
}
function monthlyInput(k,x){
 if(k==='revenue'||k==='variable')return x.ship+' delivered'
 if(k==='delay')return x.gap+' overdue'
 if(k==='holding')return amount(x.money.inventory)+' closing stock'
 if(k==='overtime')return x.build+' built'
 if(k==='transport')return x.ship+' shipped'
 return 'View breakdown'
}
const trail=[]
function displayCalc(){
 const [k,j,m]=trail[trail.length-1]
 el('formulaTitle').textContent=metricNames[k]
 el('formulaContext').textContent=planNames[j]+' · '+(m<0?month(0)+' – '+month(11):month(m))
 el('formulaBody').innerHTML=explain(k,j,m)
 el('backCalc').hidden=trail.length<2
 const modal=el('formula')
 if(!modal.open)modal.showModal()
 el('formulaBody').scrollTop=0
 el('closeCalc').focus()
}
function openCalc(button){
 if(!el('formula').open)trail.length=0
 const [k,j,m]=button.dataset.calc.split(',')
 trail.push([k,+j,+m]);displayCalc()
}
for(const id of ['moneyBody','moneyCards','formulaBody'])el(id).onclick=e=>{
 const button=e.target.closest('[data-calc]')
 if(button)openCalc(button)
}
el('closeCalc').onclick=()=>el('formula').close()
el('backCalc').onclick=()=>{trail.pop();displayCalc()}
function moneyView(){
 const single=el('scopeMoney').selectedIndex===1
 const m=single?active:-1
 const data=periodData(m)
 const [a,b,c]=data
 el('moneyPeriod').textContent=single?month(active):'12 months'
 el('moneyCards').innerHTML=[['Disruption impact',b.contribution-a.contribution],['Response premiums',c.premium],['Net response benefit',c.contribution-b.contribution],['Managed vs. baseline',c.contribution-a.contribution]].map(([label,n],i)=>'<div><small>'+label+'</small><b style="color:'+(i===1?'#183344':n<0?'#b04d18':'#087568')+'">'+link(i===1?'premium':'contribution',[3,2,4,5][i],m,n,(n>=0.5&&i!==1?'+':'')+usd(n))+'</b></div>').join('')
 el('moneyBody').innerHTML=lines.map(([label,k])=>'<tr class="'+(['premium','contribution'].includes(k)?'subtotal':'')+'"><td>'+label+'</td>'+[a[k],b[k],c[k],b[k]-a[k],c[k]-b[k]].map((v,j)=>'<td>'+link(k,j,m,v,usd(v))+'</td>').join('')+'</tr>').join('')
}
el('scopeMoney').onchange=moneyView

function reset(){
 resetRates()
 start=origin;prior=0;plan=Array.from({length:12},base);events=[];responses=[];el("view").selectedIndex=2;editors();show(0)
}
function affected(e){
 const i=e.scope*4
 switch(e.type){
 case 0:case 1:return [0]
 case 2:case 3:return [5+i]
 case 4:return [1]
 case 5:return [6+i]
 case 6:return [2]
 case 7:{
 const parts=names.map((_,j)=>8+j*4)
 return [[4],parts,[4,...parts]][e.scope]||[8+(e.scope-3)*4]
 }
 }
}
function applyEvents(row,m){
 const factors=row.map(()=>1)
 for(const e of events){
 if(!e.on||m<e.from||m>=e.from+e.duration)continue
 const factor=e.type===3?0:(100+(e.type===0?1:-1)*e.pct)/100
 for(const i of affected(e))factors[i]*=factor
 }
 return row.map((v,i)=>Math.round(v*factors[i]))
}
function applyResponses(row,m){
 const v=row.slice()
 for(const e of responses){
   if(!e.on||m<e.from||m>=e.from+e.duration)continue
   const indices=affected({type:[4,2,5,6,7][e.type],scope:e.scope})
   for(const i of indices)v[i]+=e.pct
 }
 return v
}
function options(list,value){
 return list.map((l,i)=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+l+'</option>').join('')
}
function editors(){
 for(const response of [false,true]){
 const rows=response?responses:events
 el(response?'actions':'events').innerHTML=rows.map((e,j)=>{
 const target=response?e.type===4:e.type===7
 const list=target?categories:(response?[1,2]:[2,3,5]).includes(e.type)?supplierNames:null
 const menu=(key,title,items,v)=>'<label>'+title+'<select data-key="'+key+'">'+options(items,v)+'</select></label>'
 return '<div class="event" data-id="'+j+'"><label><input type="checkbox" data-key="on" '+(e.on?'checked':'')+'> On</label><b>'+(response?actions:types)[e.type]+'</b>'+
 (list?menu('scope',target?'Stock target':'Supplier',list,e.scope):'<small>'+(response?['Plant capacity','','','Outbound capacity']:['New orders','New orders','','','Plant capacity','','Outbound capacity'])[e.type]+'</small>')+
 menu('from','Start',plan.map((_,m)=>month(m)),e.from)+menu('duration','Months',Array.from({length:12-e.from},(_,m)=>m+1),e.duration-1)+
 (response?'<label>Extra units<input type="number" min="0" max="999999" data-key="pct" value="'+e.pct+'"></label>':e.type===3?'<small>100% loss</small>':'<label>'+(e.type===0?'Increase':'Cut')+' %<input type="number" min="0" max="'+(e.type===0?500:100)+'" data-key="pct" value="'+e.pct+'"></label>')+
 '<button data-remove="'+j+'">Remove</button></div>'
 }).join('')
 el(response?'clearActions':'clear').disabled=!rows.length
 }
}
el('kind').innerHTML=options(types,0)
el('metric').innerHTML=options(Object.keys(metrics),3)
el('action').innerHTML=options(actions,0)
el('view').onchange=()=>show(active)
for(const response of [false,true]){
const rows=()=>response?responses:events
const panel=el(response?'actions':'events')
el(response?'respond':'add').onclick=()=>{
 const type=+el(response?'action':'kind').value
 rows().push({type,from:active,duration:1,scope:0,pct:response?10:30,on:true});el("view").selectedIndex=2
 editors();show(active)
}
el(response?'clearActions':'clear').onclick=()=>{rows().length=0;editors();show(active)}
panel.onclick=({target:t})=>{
 if(t.dataset.remove===undefined)return
 rows().splice(+t.dataset.remove,1);editors();show(active)
}
panel.oninput=({target:t})=>{
 if(t.dataset.key!=='pct')return
 rows()[+t.closest('.event').dataset.id].pct=Math.max(0,Math.min(+t.max,Math.round(+t.value)))
 show(active)
}
panel.onchange=({target:t})=>{
 const key=t.dataset.key
 if(!key)return
 const e=rows()[+t.closest('.event').dataset.id]
 if(key==='pct'){t.value=e.pct;return}
 e[key]=key==='on'?t.checked:+t.value+(key==='duration'?1:0)
 e.duration=Math.min(e.duration,12-e.from)
 editors();show(active)
}
}
const signed=n=>(n>0?'+':'')+fmt(n)
function compare(){
 const entries=Object.entries(metrics)
 const summary=series=>entries.slice(0,6).map(([,fn],i)=>i<3?series.reduce((s,x)=>s+fn(x),0):fn(series[11]))
 const series=[baseline,challenged,managed]
 const totals=series.map(arr=>[...summary(arr),Math.max(...arr.map(x=>x.gap)),arr.filter(x=>x.gap).length])
 el('summary').innerHTML=titles.map((label,j)=>'<tr><th>'+label+'</th>'+totals[j].map(v=>'<td>'+fmt(v)+'</td>').join('')+'</tr>').join('')
 const delta=i=>signed(totals[2][i]-totals[1][i])
 el('impact').textContent='Response impact vs. challenges alone · '+delta(2)+' deliveries · '+delta(6)+' peak backlog · '+delta(7)+' months in backlog'
 const [label,fn]=entries[+el('metric').value]
 const peak=Math.max(1,...series.flatMap(arr=>arr.map(fn)))
 const colors=['#429d92','#e88d48','#6183d8']
 el('months').innerHTML=baseline.map((x,m)=>{
 const values=series.map(arr=>fn(arr[m]))
 const bars=values.map((v,i)=>'<i style="left:'+i*35+'%;width:29%;background:'+colors[i]+';height:'+100*v/peak+'%"></i>').join('')
 const key={'Carrying cost ($)':'holding','Backlog cost ($)':'delay','Response premiums ($)':'premium','Inventory value ($)':'inventory'}[label]
 const attr=i=>key?ref(key,i,m):''
 const nums=values.map((v,i)=>'<span'+attr(i)+' title="'+titles[i]+'" style="--series:'+colors[i]+'">'+fmt(v)+'</span>').join('')
 return '<button data-m="'+m+'" aria-pressed="'+(active===m)+'">'+month(m)+'<em>'+bars+'</em>'+nums+'<div'+attr(4)+'>Δ '+signed(key?Math.round(managed[m].money[key]-challenged[m].money[key]):values[2]-values[1])+'</div></button>'
 }).join('')
 el('caption').textContent=label+' · '+events.filter(e=>e.on).length+' challenges · '+responses.filter(e=>e.on).length+' responses enabled'
}
el('metric').onchange=compare
function roll(data,backlog){
 let stock=data[0]
 return data.map(row=>{
 const v=row.slice()
 for(let i=3;i<v.length;i+=4)v[i]=stock[i]
 const d=v[0]+backlog
 const x=simulate([d,...v.slice(1)],names.map((_,i)=>v.slice(5+i*4,9+i*4)))
 const result={...x,v,d,backlog}
 stock=v.slice();stock[3]=x.end
 x.parts.forEach((p,i)=>stock[7+i*4]=p.available-x.build)
 backlog=x.gap
 return result
 })
}
function show(m){
 active=m;render()
 inputs.forEach((e,i)=>{e.disabled=m>0&&i%4===3;e.value=i%4===3?forecast[m].v[i]:plan[m][i]})
}
function overview(){
 compare()
 el('range').textContent=month(0)+' – '+month(11)
 el('ledger').innerHTML=forecast.map((x,m)=>'<tr class="'+(x.gap?'warn':'')+'"><td><button data-m="'+m+'">'+month(m)+'</button></td>'+[x.v[0],x.backlog,x.v[3],x.need,x.kits,x.build,x.ship,x.end,x.v[4],x.parts.filter(p=>p.available-x.build<p.safety).length,x.gap].map(n=>'<td>'+fmt(n)+'</td>').join('')+'</tr>').join('')
 const x=forecast[active]
 el('period').textContent=month(active)+' · '+titles[el('view').selectedIndex]
 el('due').textContent=fmt(x.v[0])+' new orders + '+fmt(x.backlog)+' carried orders = '+fmt(x.d)+' vehicles due'
 el('targets').disabled=el('copy').disabled=active===11
}

function render(){
 baseline=roll(plan,prior)
 const disrupted=plan.map(applyEvents)
 challenged=roll(disrupted,prior)
 managed=roll(disrupted.map(applyResponses),prior)
 for(const series of [baseline,challenged,managed]){
   series.forEach((x,m)=>{x.money=financials(x,series===managed?disrupted[m]:x.v)})
 }
 moneyView()
 forecast=[baseline,challenged,managed][el('view').selectedIndex]
 overview()
 inputs.forEach((input,i)=>{
   const badge=input.previousElementSibling
   const effective=forecast[active].v[i]
   badge.hidden=i%4===3||effective===plan[active][i]
   badge.innerHTML=badge.hidden?'':'<strong>'+fmt(effective)+'</strong> effective<br>Baseline ↓'
 })
 const changes=inputs.flatMap((e,i)=>i%4!==3&&plan[active][i]!==forecast[active].v[i]?[e.getAttribute('aria-label')+' '+fmt(plan[active][i])+' → '+fmt(forecast[active].v[i])]:[])
 el('effective').textContent=changes.length?changes.join(' · '):'No direct input changes this month. Prior inventory and backlog carry forward.'
 const {v,d,need,parts,kits,build,ship,gap,end}=forecast[active]
 const [,a,o,f]=v
 el('need').textContent=fmt(need)
 el('results').innerHTML=['Complete kits','Vehicles built','Delivered','Delivery gap','Demand met'].map((l,i)=>'<div><small>'+l+'</small><b>'+[fmt(kits),fmt(build),fmt(ship),fmt(gap),d?(100*ship/d).toFixed(1)+'%':'—'][i]+'</b></div>').join('')
 el('fill').style.width=(d?100*ship/d:0)+'%'
 const limits=[]
 parts.forEach(({r,available,missing,cause,safety},i)=>{
 const tr=el('parts').rows[i],c=tr.cells
 tr.className=missing?'warn':''
 c[5].textContent=fmt(r)
 c[6].innerHTML='<i><span style="width:'+(need?100*available/need:100)+'%"></span></i>'+fmt(available)
 c[7].textContent=fmt(missing);c[8].textContent=fmt(available-build)
 c[8].className=available-build<safety?'low':''
 if(missing&&available===build)limits.push(names[i]+' '+cause)
 })
 if(a===build&&build<need)limits.push('assembly capacity')
 const msg=[]
 if(limits.length)msg.push(limits.join(' + ')+' limits production to '+fmt(build)+' vehicles.')
 if(end&&gap)msg.push('Outbound transport leaves '+fmt(Math.min(end,gap))+' needed vehicles at the plant.')
 if(!gap)msg.push('Demand is covered. '+fmt(Math.min(d,f))+' vehicles come from opening stock.')
 const low=parts.filter(p=>p.available-build<p.safety).length
 el('status').textContent='Ending vehicles '+fmt(end)+' / '+fmt(v[4])+' target · '+(end<v[4]?fmt(v[4]-end)+' vehicles below target · ':'')+low+' of 6 parts below target'
 el('why').textContent=msg.join(' ')
 el('flow').innerHTML='<div class="row"><div>Opening vehicles <b>'+fmt(f)+'</b></div> + <div>Production<b>'+fmt(build)+'</b></div> − <div>Deliveries<b>'+fmt(ship)+'</b></div> = <div>Ending vehicles<b>'+fmt(end)+'</b></div></div>'
}
for(const id of ['months','ledger'])el(id).onclick=e=>{
 const calc=e.target.closest('[data-calc]');if(calc)return openCalc(calc)
 const b=e.target.closest('button');if(b)show(+b.dataset.m)
}
el('advance').onclick=()=>{
 const next=managed[1]
 prior=next.backlog;start++;plan.shift();for(let i=3;i<next.v.length;i+=4)plan[0][i]=next.v[i];plan.push(plan[10].slice());
 const advanceRows=rows=>rows.filter(e=>{if(e.from>0)e.from--;else e.duration--;return e.duration>0});events=advanceRows(events);responses=advanceRows(responses);editors();show(0)
}
el('targets').onclick=()=>{
 for(let m=active+1;m<12;m++)
   for(let i=4;i<plan[m].length;i+=4)plan[m][i]=plan[active][i]
 show(active)
}
el('copy').onclick=()=>{
 for(let m=active+1;m<12;m++)plan[m]=plan[active].slice()
 show(active)
}
inputs.forEach((e,i)=>{
 e.oninput=()=>{plan[active][i]=Math.min(999999999,Math.max(0,Math.floor(+e.value)));render()}
 e.onchange=()=>{e.value=plan[active][i]}
})
el('reset').onclick=reset
reset()
