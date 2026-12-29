const $ = id => document.getElementById(id)
const eventRow = (type,pct,from=0,duration=3,scope=0) => ({type,pct,from,duration,scope,on:true})
// Month indices and action types follow the full simulator.
const cases = [
  ['Inbound delay','−30%',0,[eventRow(5,30)],3,
    'A shipping disruption cuts monthly battery transport from 1,100 to 770 units. How long can inventory protect customers?'],
  ['Battery shortage','−30%',3,[eventRow(2,30,3)],1,
    'Battery supply falls to 735 units per month. Other components keep arriving, tying up cash in incomplete sets.'],
  ['Demand surge','+30%',3,[eventRow(0,30,3)],5,
    'Orders jump to 1,300 vehicles a month. The plant can normally build 1,050, and carriers can ship 1,100.'],
  ['Plant downtime','−30%',3,[eventRow(4,30,3)],2,
    'Maintenance reduces assembly capacity to 735 vehicles a month. Can extra shifts prevent missed deliveries?'],
  ['Demand decline','−30%',3,[eventRow(1,30,3)],0,
    'Orders fall to 700 per month. Production adjusts immediately. Try building extra stock and compare its cost with doing nothing.'],
  ['Inventory cut','−50%',0,[eventRow(7,50,0,6,2),eventRow(5,30,3)],6,
    'Safety stock targets are halved for six months. A battery freight disruption hits in months 4–6. Is a smaller buffer worth the risk?']
]
const decisions = [
  ['No intervention','Keep the original plan and absorb the disruption.',()=>[]],
  ['Alternate battery supplier','Add 31 batteries per month. Pay a 20% premium only on extra batteries used.',m=>[eventRow(1,31,m)]],
  ['Assembly overtime','Add 31 builds per month. Each extra build costs $800. Parts and freight limits still apply.',m=>[eventRow(0,31,m)]],
  ['Expedite inbound freight','Add 33 battery freight slots per month at $150 per extra slot used.',m=>[eventRow(2,33,m)]],
  ['Extra outbound carriers','Add 20 vehicle shipments per month at $350 per extra shipment used.',m=>[eventRow(3,20,m)]],
  ['Pre-build vehicles','Raise the vehicle stock target by 15 in months 1–3. Extra inventory incurs carrying costs.',()=>[eventRow(4,15,0)]],
  ['Build a battery buffer','Raise the battery target by 15 in months 1–3. Actual receipts still depend on available supply.',()=>[eventRow(4,15,0,3,3)]]
]
const metrics = [
  ['Backlog',x=>x.gap],['Deliveries',x=>x.ship],
  ['Inventory value',x=>x.money.inventory],['Net contribution',x=>x.money.contribution]
]
const colors=['#58647b','#bf501e','#284fc9'], labels=['Baseline','Disrupted','Managed']
const money=n=>Math.round(n).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0})
const sign=n=>(n>=0.5?'+':'')+money(n)
const sum=(arr,k)=>arr.reduce((s,x)=>s+x.money[k],0)
const peak=arr=>Math.max(...arr.map(x=>x.gap))
let selected=0,series,focusMonth=2,visible=[true,true,true]
$('cases').innerHTML=cases.map(([name,cut],i)=>'<button data-i="'+i+'">'+name+'<small>'+cut+'</small></button>').join('')
$('metric').innerHTML=metrics.map(([name])=>'<option>'+name+'</option>').join('')
function choose(i){
  selected=i
  $('metric').selectedIndex=i===4?1:0
  const [, ,from,,choice]=cases[i]
  Array.from($('cases').children).forEach((b,n)=>b.setAttribute('aria-pressed',n===i))
  $('action').innerHTML=decisions.map(([name],n)=>'<option '+(n===choice?'selected ':'')+(n>=5&&!from&&i!==5?'disabled':'')+'>'+name+'</option>').join('')
  visible=[true,true,true]
  focusMonth=(i===5?3:from)+2
  update()
}
function update(){
  const [,,from,events,,brief]=cases[selected]
  const action=$('action').selectedIndex
  const [,info,respond]=decisions[action]
  const start=selected===5?3:from
  const responses=respond(start)
  series=SOP.run({events,responses})
  const [base,challenge,managed]=series
  const loss=sum(challenge,'contribution')-sum(base,'contribution')
  const gain=sum(managed,'contribution')-sum(challenge,'contribution')
  const premium=sum(managed,'premium')
  const months=arr=>arr.filter(x=>x.gap>0).length
  $('timing').textContent='Months '+(from+1)+'–'+(selected===5?6:from+3)
  $('brief').textContent=brief
  $('actionInfo').textContent=info+(action>0&&action<5?' Applies in months '+(start+1)+'–'+(start+3)+'.':'')
  const cards=[
    ['Peak backlog',peak(managed),'vs. '+peak(challenge)+' disrupted'],
    ['Months with backlog',months(managed)+' / 12','vs. '+months(challenge)+' disrupted'],
    ['Disruption impact',sign(loss),'vs. baseline'],
    ['Net response benefit',sign(gain),'vs. disrupted']
  ]
  $('cards').innerHTML=cards.map(([title,n,sub],i)=>'<div><small>'+title+'</small><b style="color:'+(i<2?'#182a44':[loss,gain][i-2]<0?'#ae451a':'#087260')+'">'+n+'</b><span>'+sub+'</span></div>').join('')
  const served=managed.reduce((s,x,i)=>s+x.ship-challenge[i].ship,0)
  const saved=sum(challenge,'delay')-sum(managed,'delay')
  const holding=sum(managed,'holding')-sum(challenge,'holding')
  let headline=action===0?'What happens without intervention?':gain>0?'This decision improves contribution.':gain<0?'This decision reduces contribution.':'This decision leaves contribution unchanged.'
  let story=action===0?'The disruption leaves '+challenge.at(-1).gap+' orders open at year-end. Try a response to compare outcomes.':
    'The plan '+(saved>=0?'avoids ':'adds ')+money(Math.abs(saved))+' in backlog costs and uses '+money(premium)+' in extra capacity premiums. Inventory carrying costs '+(holding>=0?'rise':'fall')+' by '+money(Math.abs(holding))+'.'
  if(action&&served)story+=' The plant delivers '+Math.abs(served)+(served>0?' more':' fewer')+' vehicles this year.'
  if(action&&managed.every((x,i)=>x.build===challenge[i].build&&x.ship===challenge[i].ship)&&!gain){
    story=['Battery transport still limits receipts. Extra capacity elsewhere cannot move more batteries.','Battery supply still limits production. More freight or assembly capacity cannot create missing parts.','Orders exceed normal capacity. Check the parts, assembly and outbound limits together.','The assembly line still limits output. Additional materials or transport cannot restore plant capacity.','Lower demand already fits existing capacity. Unused extra capacity incurs no premium in this model.','The smaller buffer leaves the plant exposed to the battery transport limit.'][selected]
  }
  if(action===0&&selected===4)story='The plant builds fewer vehicles and keeps its safety stock. The drop in contribution comes from lower sales volume.'
  if(selected===0&&action===3){
    headline='Expedited freight reduces the backlog.'
    story='Spending '+money(premium)+' on freight reduces peak backlog from '+peak(challenge)+' to '+peak(managed)+' vehicles. The net benefit over 12 months is '+money(gain)+' in contribution.'
  }
  $('headline').textContent=headline
  $('story').textContent=story
  chart()
}
function readMonth(i){
  focusMonth=i
  const k=$('metric').selectedIndex
  $('readout').innerHTML='<strong>Month '+(i+1)+'</strong>'+series.map((arr,n)=>{
    const v=metrics[k][1](arr[i])
    return visible[n]?'<span style="color:'+colors[n]+'">'+labels[n]+' '+(k>1?money(v):v)+'</span>':''
  }).join('')
  $('cursor').setAttribute('x',i*50+35)
}
function chart(){
  const k=$('metric').selectedIndex, data=series.map(arr=>arr.map(metrics[k][1]))
  $('legend').innerHTML=labels.map((label,i)=>'<button data-i="'+i+'" aria-pressed="'+visible[i]+'"><span style="border-color:'+colors[i]+'"></span>'+label+'</button>').join('')
  const values=data.filter((_,i)=>visible[i]).flat()
  const low=Math.min(0,...values),high=Math.max(1,...values)
  const y=v=>175-(v-low)/(high-low)*150
  const axis=v=>k<2?Math.round(v):Math.abs(v)>=1e6?'$'+(v/1e6).toFixed(2)+'m':'$'+Math.round(v/1000)+'k'
  let svg='<svg viewBox="0 0 665 211" aria-label="Monthly '+metrics[k][0]+'. Choose a month for exact values."><rect id="cursor" y="14" width="50" height="170" fill="#edf2ff"/>'
  const ticks=k<2?Math.min(4,high-low):4
  for(let i=0;i<=ticks;i++){
    const raw=low+(high-low)*i/ticks,v=k<2?Math.round(raw):raw
    svg+='<path d="M45 '+y(v)+'H647" stroke="#dae1ec"/><text x="40" y="'+(y(v)+4)+'" text-anchor="end">'+axis(v)+'</text>'
  }
  for(const n of [1,0,2]){
    if(!visible[n])continue
    const pts=data[n].map((v,i)=>[60+i*50,y(v)])
    svg+='<polyline fill="none" stroke="'+colors[n]+'" stroke-width="'+[3,5,3][n]+'" stroke-linejoin="round" stroke-dasharray="'+['4 5','none','none'][n]+'" points="'+pts.join(' ')+'"/>'
    for(const [x,h] of pts)svg+='<circle cx="'+x+'" cy="'+h+'" r="'+[5,7,3][n]+'" fill="'+(n===2?colors[n]:'white')+'" stroke="'+colors[n]+'" stroke-width="2"/>'
  }
  for(let i=0;i<12;i++)svg+='<g tabindex="0" role="button" aria-label="Month '+(i+1)+'" data-i="'+i+'"><text x="'+(60+i*50)+'" y="202" text-anchor="middle">M'+(i+1)+'</text><rect x="'+(35+i*50)+'" width="50" height="211" fill="transparent"/></g>'
  $('chart').innerHTML=svg+'</svg>'
  readMonth(focusMonth)
}
$('cases').onclick=e=>{const b=e.target.closest('button');if(b)choose(+b.dataset.i)}
$('action').onchange=update
$('metric').onchange=chart
$('legend').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const i=+b.dataset.i
  if(!visible[i]||visible.filter(Boolean).length>1)visible[i]=!visible[i]
  chart()
}
for(const name of ['pointerover','click','focusin'])$('chart').addEventListener(name,e=>{
  const g=e.target.closest('g[data-i]')
  if(g)readMonth(+g.dataset.i)
})
$('reset').onclick=()=>{$('metric').selectedIndex=0;choose(0)}
choose(0)
