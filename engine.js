// Shared monthly planning and cost model. Works offline without a build step.
const SOP = (() => {
const names=['Battery pack','Drive motor','Inverter','Body shell','Seat set','Brake kit']

function simulate([d,a,o,f,target],rows){
 const need=Math.max(0,d+target-f)
 const parts=rows.map(([s,t,i,safety])=>{
 const r=Math.min(s,t,Math.max(0,need+safety-i))
 return {r,safety,available:r+i,missing:Math.max(0,need-r-i),cause:s===t?'supply and inbound':s<t?'supply':'inbound'}
 })
 const kits=Math.min(...parts.map(p=>p.available)),build=Math.min(need,a,kits),ship=Math.min(d,o,build+f)
 return {need,parts,kits,build,ship,gap:d-ship,end:f+build-ship}
}

function base(){
 return [1000,1050,1100,100,100,...names.flatMap((_,i)=>[1050+i*10,1100,200,200])]
}
const assumptions=[
 ['Vehicle selling price',40000],['Assembly per vehicle',4500],['Delivery per vehicle',500],
 ['Annual carrying rate (%)',18],['Backlog per vehicle/month',500],
 ['Overtime per extra build',800],['Alternate source premium (%)',20],
 ['Rush freight per part',150],['Extra carrier per vehicle',350],
 ...names.map((n,i)=>[n+' · unit cost',[9000,3500,1800,6000,1300,900][i]])
]

function financials(x,regular,rates){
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
function applyEvents(row,m,events){
 const factors=row.map(()=>1)
 for(const e of events){
 if(!e.on||m<e.from||m>=e.from+e.duration)continue
 const factor=e.type===3?0:(100+(e.type===0?1:-1)*e.pct)/100
 for(const i of affected(e))factors[i]*=factor
 }
 return row.map((v,i)=>Math.round(v*factors[i]))
}
function applyResponses(row,m,responses){
 const v=row.slice()
 for(const e of responses){
   if(!e.on||m<e.from||m>=e.from+e.duration)continue
   const indices=affected({type:[4,2,5,6,7][e.type],scope:e.scope})
   for(const i of indices)v[i]+=e.pct
 }
 return v
}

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

// A plan row starts with demand, plant, outbound, opening vehicles and target.
// Each subsequent group is supply, inbound, opening parts and target.
// Event pct is a percentage. Response pct is an additive quantity in units.
function run({plan=Array.from({length:12},base),prior=0,events=[],responses=[],rates=assumptions.map(a=>a[1])}={}){
 const disrupted=plan.map((row,m)=>applyEvents(row,m,events))
 const adjusted=disrupted.map((row,m)=>applyResponses(row,m,responses))
 const scenarios=[plan,disrupted,adjusted].map(rows=>roll(rows,prior))
 scenarios.forEach((series,i)=>series.forEach((x,m)=>{
   x.money=financials(x,i===2?disrupted[m]:x.v,rates)
 }))
 return scenarios
}
return {names,base,assumptions,run}
})()
