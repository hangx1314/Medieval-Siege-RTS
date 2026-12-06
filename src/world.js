import { BUILDINGS, HALF, LIMITS, MAX_UNITS, ORDERS as O, SIZE, STEP, UNITS, UPGRADES, clamp, distance2 } from './config.js'
import { createMap } from './map.js'
import { Navigation } from './navigation.js'
import { Units, SpatialHash, formation, unitFields } from './units.js'
import { Commander } from './ai.js'

const countCells=128
const fogCell=(x,z)=>clamp((x/4+64)|0,0,127)+128*clamp((z/4+64)|0,0,127)
const numShots=2048
const shotFields=['x','z','tx','tz','age','duration','side','damage','kind','target','aimBuilding','height','aimHeight']
const economyBonusRadius=37

export class World {
  constructor({seed=481516, difficulty='normal', persona='balanced', battleSize=0, sandbox=false, setup=true}={}) {
    this.settings={seed,difficulty,persona,battleSize,sandbox}
    this.limit=[1000,2500].includes(battleSize)?battleSize:LIMITS[difficulty]??340
    this.map=createMap(seed)
    this.nav=new Navigation(this.map)
    this.u=new Units()
    this.hash=new SpatialHash()
    this.paths=new Array(MAX_UNITS)
    this.groups=new Map()
    this.nextGroup=1
    this.buildings=new Map()
    this.factions=[0,1].map(()=>({resources:[340,205,290,135],pop:0,capacity:0,workers:0,army:0,queued:0,keep:-1,techs:[0,0,0,0,0,0],research:null,income:[0,0,0,0]}))
    this.fog=[0,1].map(()=>new Uint8Array(countCells**2))
    this.visionTurn=0
    this.shots={}
    for(const k of shotFields) this.shots[k]=new Float32Array(numShots)
    this.shotSlots=new Uint8Array(numShots)
    this.shotCursor=0
    this.nextBuilding=1
    this.ticks=0
    this.time=0
    this.winner=-1
    this.events=[]
    this.lastAlert=-20
    this.stats={units:0,kills:[0,0],built:[0,0],trained:[0,0],captured:[0,0],researched:[0,0]}
    this.brain=new Commander(difficulty,persona)
    if(setup) this.start()
  }
  start() {
    for(let side=0;side<2;side++) {
      const {x,z}=this.map.bases[side], d=side===0?1:-1
      this.addBuilding(side,'keep',x,z)
      this.addBuilding(side,'house',x-15*d,z-12)
      this.addBuilding(side,'farm',x-16*d,z+11)
      this.addBuilding(side,'barracks',x+1*d,z+19)
      this.addBuilding(side,'lumber',x-28*d,z-22)
      this.addBuilding(side,'tower',x+22*d,z-12)
      this.addBuilding(side,'wall',x+22*d,z-6,1)
      this.addBuilding(side,'wall',x+22*d,z-1,1)
      this.addBuilding(side,'gate',x+22*d,z+4,1)
      this.addBuilding(side,'wall',x+22*d,z+9,1)
      this.addBuilding(side,'wall',x+22*d,z+14,1)
      for(let j=0;j<10;j++) {
        const id=this.spawn(side,0,x-10*d+(j%5)*2,z+9+3*(j/5|0))
        this.gather(side,[id],side*4+[0,0,0,1,1,2,2,2,3,3][j])
      }
      for(let j=0;j<14;j++) this.spawn(side,j<6?1:j<10?2:3,x+11*d+(j%3)*2*d,z+((j/3|0)-2)*3.25)
    }
    this.hash.rebuild(this.u)
    this.updateFog()
  }
  emit(kind,x,z,side,detail='') {
    if(this.events.length<160) this.events.push({kind,x,z,side,detail})
  }
  hasTech(side,index) { return !!this.factions[side]?.techs?.[index] }
  unitStats(side,type) {
    const def=UNITS[type]
    const melee=type===1||type===2||type===4
    const damage=Math.round(def.damage*(melee&&this.hasTech(side,2)?1.2:type===3&&this.hasTech(side,4)?1.2:1)*10)/10
    const armor=def.armor+(type>=1&&type<=4&&this.hasTech(side,3)?2:0)
    const range=def.range+(type===3&&this.hasTech(side,4)?3:type===5&&this.hasTech(side,5)?4:0)
    const speed=Math.round(def.speed*(type===0&&this.hasTech(side,0)?1.15:1)*10)/10
    return {damage,armor,range,speed}
  }
  addBuilding(side,type,x,z,rot=0,progress=1) {
    const def=BUILDINGS[type]
    const max=Math.round(def.hp*(this.hasTech(side,1)?1.2:1))
    const b={id:this.nextBuilding++,side,type,x,z,rot,size:def.size,hp:max,max,progress,queue:[],cooldown:0}
    this.buildings.set(b.id,b)
    this.nav.change(b,1)
    if(type==='keep') this.factions[side].keep=b.id
    if(progress===1) this.factions[side].capacity+=def.pop||0
    return b
  }
  canPay(side,cost) { return cost.every((v,i)=>this.factions[side].resources[i]>=v) }
  pay(side,cost,multiplier=1) {
    for(let i=0;i<4;i++) this.factions[side].resources[i]-=cost[i]*multiplier
  }
  canPlace(side,type,x,z) {
    const def=BUILDINGS[type]
    if(!def||type==='keep'||!Number.isFinite(x+z)||Math.max(Math.abs(x),Math.abs(z))>HALF-def.size) return false
    if(this.factions[side].workers<1||this.map.flooded(x,z)||Math.abs(x-this.map.river(z))<17) return false
    if(!this.explored(side,x,z)) return false
    let inRange=false
    for(const b of this.buildings.values()) {
      if(b.side===side&&b.progress===1&&distance2(x,z,b.x,b.z)<(b.type==='outpost'?78:96)**2) inRange=true
      if(Math.abs(b.x-x)<(b.size+def.size)/2-.25&&Math.abs(b.z-z)<(b.size+def.size)/2-.25) return false
    }
    return inRange
  }
  build(side,type,points,rot=0) {
    if(this.winner>=0||!BUILDINGS[type]||!points.length||points.length>60) return 0
    const {size,cost}=BUILDINGS[type]
    if(!this.canPay(side,cost.map(v=>v*points.length))) return 0
    const allowed=points.every(({x,z},i)=>this.canPlace(side,type,x,z)&&
      points.slice(0,i).every(p=>Math.abs(p.x-x)>=size-.25||Math.abs(p.z-z)>=size-.25))
    if(!allowed) return 0
    this.pay(side,cost,points.length)
    for(const {x,z} of points) this.addBuilding(side,type,x,z,rot,0)
    this.emit('build',points[0].x,points[0].z,side,BUILDINGS[type].name)
    return points.length
  }
  spawn(side,type,x,z) {
    const cell=this.nav.nearest(x,z,side)
    if(cell<0) return -1
    if(!this.nav.pass(this.nav.cell(x,z),side)) { x=this.nav.x(cell); z=this.nav.z(cell) }
    const id=this.u.spawn(side,type,x,z)
    if(id<0) return id
    const faction=this.factions[side]
    faction.pop++
    if(type===0) faction.workers++
    else faction.army++
    this.stats.units++
    return id
  }
  queue(side,building,type) {
    const b=this.buildings.get(building), def=UNITS[type], faction=this.factions[side]
    if(this.winner>=0||!def||b?.side!==side||b.progress<1||b.type!==def.building||b.queue.length>=8||
      faction.pop+faction.queued>=Math.min(faction.capacity,this.limit)||!this.canPay(side,def.cost)) return false
    this.pay(side,def.cost)
    faction.queued++
    b.queue.push({type,left:def.time})
    return true
  }
  cancel(side,building,index) {
    const b=this.buildings.get(building), item=b?.queue[index]
    if(b?.side!==side||!item) return false
    b.queue.splice(index,1)
    this.pay(side,UNITS[item.type].cost,-1)
    this.factions[side].queued--
    return true
  }
  hasBuilding(side,type) {
    for(const b of this.buildings.values()) if(b.side===side&&b.type===type&&b.progress===1) return true
    return false
  }
  canResearch(side,id) {
    const tech=UPGRADES[id], f=this.factions[side]
    return !!(this.winner<0&&tech&&!f.techs[id]&&!f.research&&this.hasBuilding(side,tech.building)&&this.canPay(side,tech.cost))
  }
  research(side,id) {
    if(!this.canResearch(side,id)) return false
    const tech=UPGRADES[id], f=this.factions[side]
    this.pay(side,tech.cost)
    f.research={id,left:tech.time,total:tech.time}
    return true
  }
  cancelResearch(side) {
    const f=this.factions[side]
    if(!f?.research) return false
    this.pay(side,UPGRADES[f.research.id].cost,-1)
    f.research=null
    return true
  }
  repair(side,ids,buildingId) {
    const b=this.buildings.get(buildingId)
    if(!b||b.side!==side||(b.progress>=1&&b.hp>=b.max)) return false
    const u=this.u, r=b.size*.5+2.1
    let count=0
    for(const id of ids) {
      if(!u.alive[id]||u.side[id]!==side||u.type[id]!==0) continue
      const angle=(id*2.399+count*.8)%(Math.PI*2)
      this.setOrder(id,O.repair,b.x+Math.cos(angle)*r,b.z+Math.sin(angle)*r)
      u.job[id]=b.id
      count++
    }
    return count>0
  }
  sendNearestRepair(side,buildingId) {
    const b=this.buildings.get(buildingId), u=this.u
    if(!b||b.side!==side||(b.progress>=1&&b.hp>=b.max)) return false
    let best=-1, bestScore=Infinity
    for(let id=0;id<u.length;id++) {
      if(!u.alive[id]||u.side[id]!==side||u.type[id]!==0||u.order[id]===O.repair&&u.job[id]===b.id) continue
      const score=distance2(u.x[id],u.z[id],b.x,b.z)*(u.order[id]===O.idle?.35:1)
      if(score<bestScore) { bestScore=score; best=id }
    }
    return best>=0?this.repair(side,[best],buildingId):false
  }
  demolish(side,buildingId) {
    const b=this.buildings.get(buildingId)
    if(this.winner>=0||!b||b.side!==side||b.type==='keep') return false
    const refund=b.progress<1?.6:.25
    this.pay(side,BUILDINGS[b.type].cost,-refund)
    for(const item of b.queue) this.pay(side,UNITS[item.type].cost,-1)
    const f=this.factions[side]
    if(b.progress===1) f.capacity-=BUILDINGS[b.type].pop||0
    f.queued-=b.queue.length
    this.buildings.delete(b.id)
    this.nav.change(b,-1)
    this.emit('collapse',b.x,b.z,side,BUILDINGS[b.type].name)
    return true
  }
  ungarrison(side,wallId) {
    const b=this.buildings.get(wallId), u=this.u
    if(!b||b.side!==side||b.type!=='wall') return 0
    const ids=[]
    for(let id=0;id<u.length;id++) if(u.alive[id]&&u.side[id]===side&&u.job[id]===wallId&&(u.mounted[id]||u.order[id]===O.deploy)) ids.push(id)
    if(!ids.length) return 0
    const d=side===0?-1:1
    return this.issue(side,ids,O.move,b.x+4*d,b.z)
  }
  gather(side,ids,node) {
    const n=this.map.nodes[node]
    if(!n||!this.explored(side,n.x,n.z)&&this.ticks>0) return false
    const u=this.u
    let workers=0
    for(const id of ids) {
      if(!u.alive[id]||u.side[id]!==side||u.type[id]!==0) continue
      this.setOrder(id,O.gather,n.x+Math.sin(id*2)*5,n.z+Math.cos(id*2)*5)
      u.job[id]=node
      workers++
    }
    return workers>0
  }
  setOrder(id,order,x,z) {
    const u=this.u
    if(u.mounted[id]) {
      u.mounted[id]=0
      const cell=this.nav.nearest(u.x[id],u.z[id],u.side[id])
      if(cell>=0) { u.x[id]=this.nav.x(cell); u.z[id]=this.nav.z(cell) }
    }
    u.order[id]=order
    u.target[id]=u.building[id]=u.job[id]=u.group[id]=-1
    u.gx[id]=clamp(x,-HALF+3,HALF-3)
    u.gz[id]=clamp(z,-HALF+3,HALF-3)
    u.repath[id]=0
    this.paths[id]=null
  }
  issue(side,ids,order,x,z,{style='block',target=-1,building=-1}={}) {
    if(this.winner>=0||!Number.isFinite(x+z)) return 0
    const u=this.u, chosen=ids.filter(id=>u.alive[id]&&u.side[id]===side)
    const group=chosen.length>=9&&order!==O.hold?this.nextGroup++:-1
    if(group>=0) this.groups.set(group,{x,z,side,version:-1,field:null,used:this.ticks})
    for(const [id,gx,gz] of formation(chosen,u,x,z,style)) {
      this.setOrder(id,order,order===O.hold?u.x[id]:gx,order===O.hold?u.z[id]:gz)
      u.group[id]=group
      u.target[id]=target
      u.building[id]=building
    }
    return chosen.length
  }
  move(id,gx,gz,dt) {
    const u=this.u, side=u.side[id], x=u.x[id], z=u.z[id], d2=distance2(x,z,gx,gz)
    if(d2<.5) return false
    const nav=this.nav, start=nav.cell(x,z)
    let nx=gx,nz=gz
    const group=this.groups.get(u.group[id])
    let path=this.paths[id]
    const goal=nav.nearest(gx,gz,side)
    if(goal<0) return false
    if(!nav.pass(nav.cell(gx,gz),side)) { nx=nav.x(goal); nz=nav.z(goal) }
    if(group) {
      group.used=this.ticks
      if(group.version!==nav.version) {
        group.field=nav.flow(nav.nearest(group.x,group.z,side),side)
        group.version=nav.version
      }
    }
    if(path?.version!==nav.version||!path||path.goal!==goal) {
      const direct=nav.visible(x,z,nx,nz,side)
      const shared=!direct&&group?.field&&distance2(x,z,group.x,group.z)>625
      const route=!direct&&!shared?nav.route(start,goal,side):null
      path={version:nav.version,goal,direct,shared,route,index:0,origin:start}
      this.paths[id]=path
    }
    if(!path.direct) {
      if(path.shared&&distance2(x,z,group.x,group.z)>625) {
        const next=path.waypoint!==undefined&&distance2(x,z,nav.x(path.waypoint),nav.z(path.waypoint))>.58
          ?path.waypoint:nav.down(start,side,group.field)
        if(next===start&&distance2(x,z,nav.x(next),nav.z(next))<=.58) {
          this.paths[id]=null
          u.group[id]=-1
          return true
        }
        path.waypoint=next; nx=nav.x(next); nz=nav.z(next)
      } else {
        if(path.shared) { this.paths[id]=null; u.group[id]=-1; return true }
        const route=path.route
        while(route&&path.index<route.length&&distance2(x,z,nav.x(route[path.index]),nav.z(route[path.index]))<.75) path.index++
        if(route&&path.index<route.length) {
          nx=nav.x(route[path.index]); nz=nav.z(route[path.index])
        } else if(!nav.visible(x,z,nx,nz,side)) return false
      }
    }
    let dx=nx-x,dz=nz-z
    const distance=Math.hypot(dx,dz)
    if(distance<.12) return false
    dx/=distance; dz/=distance
    const unitSpeed=UNITS[u.type[id]].speed*(u.type[id]===0&&this.hasTech(side,0)?1.15:1)
    const speed=Math.min(distance,unitSpeed*dt)
    let sx=0,sz=0,checked=0
    this.hash.visit(x,z,2.2,other=>{
      if(other===id||!u.alive[other]||u.mounted[other]) return
      const vx=x-u.x[other],vz=z-u.z[other], d=vx*vx+vz*vz
      if(d<3.9) {
        const scale=(3.9-d)*.145
        sx+=(d<.001?((id-other)%2||1)*.6:vx)*scale
        sz+=vz*scale
      }
      if(++checked>=10) return false
    })
    const attempt=(a,b)=>nav.pass(nav.cell(a,b),side)||nav.cell(a,b)===start
    const baseX=x+dx*speed, baseZ=z+dz*speed
    const finalX=baseX+clamp(sx,-.6,.6)*speed*.55
    const finalZ=baseZ+clamp(sz,-.6,.6)*speed*.55
    if(distance>1.2&&attempt(finalX,finalZ)) { u.x[id]=finalX; u.z[id]=finalZ }
    else if(attempt(baseX,baseZ)) { u.x[id]=baseX; u.z[id]=baseZ }
    else {
      this.paths[id]=null
      return ++u.repath[id]<10
    }
    u.repath[id]=0
    u.angle[id]=Math.atan2(dx,dz)
    u.walk[id]+=speed*.92
    return true
  }
  nearestBuilding(side,x,z,range) {
    let target=null, best=range
    for(const b of this.buildings.values()) {
      if(b.side===side) continue
      const d=Math.hypot(x-b.x,z-b.z)-b.size*.48
      if(d<best) { best=d; target=b }
    }
    return target
  }
  alertAttack(x,z,detail='') {
    if(this.settings.sandbox||this.time-this.lastAlert<(detail?6:11)) return
    this.lastAlert=this.time
    this.emit('alert',x,z,0,detail)
  }
  damageUnit(id,damage,side) {
    const u=this.u
    if(!u.alive[id]) return
    const victimSide=u.side[id], type=u.type[id]
    const armor=UNITS[type].armor+(type>=1&&type<=4&&this.hasTech(victimSide,3)?2:0)
    u.hp[id]-=Math.max(1,damage-armor)
    if(victimSide===0) this.alertAttack(u.x[id],u.z[id])
    if(u.hp[id]>0) return
    const f=this.factions[victimSide]
    f.pop--
    if(type===0) f.workers--
    else f.army--
    this.stats.units--;this.stats.kills[side]++
    u.remove(id)
    this.emit('fall',u.x[id],u.z[id],victimSide)
  }
  damageBuilding(b,damage,side) {
    b.hp-=damage
    if(b.side===0) this.alertAttack(b.x,b.z,BUILDINGS[b.type].name)
    if(b.hp>0) return
    this.buildings.delete(b.id)
    this.nav.change(b,-1)
    const f=this.factions[b.side]
    if(b.progress===1) f.capacity-=BUILDINGS[b.type].pop||0
    f.queued-=b.queue.length
    this.emit('collapse',b.x,b.z,b.side,BUILDINGS[b.type].name)
    if(b.type==='keep') { this.winner=side; this.emit('victory',b.x,b.z,side) }
  }
  shot(kind,x,z,tx,tz,side,damage,target,b,offset=0) {
    const i=this.shotCursor++%numShots
    const s=this.shots
    s.x[i]=x;s.z[i]=z;s.tx[i]=tx;s.tz[i]=tz;s.side[i]=side;s.damage[i]=damage;s.age[i]=0
    s.kind[i]=kind==='stone'?2:1;s.target[i]=target;s.aimBuilding[i]=b?.id??-1
    s.height[i]=this.map.height(x,z)+2+offset
    s.aimHeight[i]=this.map.height(tx,tz)+(b?b.size*.32:1.1)
    s.duration[i]=clamp(Math.hypot(x-tx,z-tz)/(kind==='stone'?34:58),.18,1.3)
    this.shotSlots[i]=1
  }
  impact(i) {
    const s=this.shots, x=s.tx[i],z=s.tz[i],side=s.side[i],dmg=s.damage[i],u=this.u
    const b=this.buildings.get(s.aimBuilding[i])
    if(s.kind[i]===1) {
      const target=u.resolve(s.target[i])
      if(b) this.damageBuilding(b,dmg*.65,side)
      else if(target>=0&&distance2(u.x[target],u.z[target],x,z)<85) this.damageUnit(target,dmg,side)
      return
    }
    this.hash.visit(x,z,9,id=>{
      if(u.alive[id]&&u.side[id]!==side&&distance2(x,z,u.x[id],u.z[id])<75) this.damageUnit(id,dmg*.82,side)
    })
    const siegeBoost=this.hasTech(side,5)?1.25:1
    for(const building of this.buildings.values()) {
      if(building.side!==side&&distance2(x,z,building.x,building.z)<(5+building.size*.5)**2)
        this.damageBuilding(building,dmg*(building===b?3.4:1.3)*siegeBoost,side)
    }
    this.emit('impact',x,z,side)
  }
  fight(id,dt) {
    const u=this.u, side=u.side[id], order=u.order[id], x=u.x[id], z=u.z[id], type=u.type[id], def=UNITS[type]
    if(order===O.move||order===O.retreat||order===O.gather||order===O.deploy||order===O.repair) return false
    const bonusRange=type===3&&this.hasTech(side,4)?3:type===5&&this.hasTech(side,5)?4:0
    const baseRange=def.range+bonusRange
    let target=u.resolve(u.target[id]), b=this.buildings.get(u.building[id])
    if(order!==O.attack&&(order!==O.idle||type===0)&&target>=0&&distance2(x,z,u.x[target],u.z[target])>44**2) target=-1
    if(target<0&&!b&&(this.ticks+id)%9===0) {
      const scout=order===O.hold?baseRange+1:Math.max(13,baseRange+6)
      target=this.hash.enemy(u,side,x,z,scout)
      if(target>=0) u.target[id]=u.handle(target)
      else if(type!==0) {
        b=this.nearestBuilding(side,x,z,scout)
        if(b) u.building[id]=b.id
      }
    }
    if(target<0&&!b) return false
    const tx=b?b.x:u.x[target],tz=b?b.z:u.z[target]
    if(!b&&!def.shot&&u.mounted[target]) {
      u.target[id]=-1
      const wall=this.buildings.get(u.job[target])
      if(wall) u.building[id]=wall.id
      return false
    }
    const offset=u.mounted[id]?4:0
    const range=baseRange+(b?b.size*.5+1.8:0)+(offset?8:0)
    const d2=distance2(x,z,tx,tz)
    if(d2<=range**2&&(def.shot||b||(!u.mounted[target]&&this.nav.visible(x,z,tx,tz,side)))) {
      u.angle[id]=Math.atan2(tx-x,tz-z)
      if(u.cooldown[id]<=0) {
        u.strike[id]=.34;u.cooldown[id]=def.period
        const dmgMult=((type===1||type===2||type===4)&&this.hasTech(side,2)?1.2:type===3&&this.hasTech(side,4)?1.2:1)
        const damage=def.damage*dmgMult*(type===2&&target>=0&&u.type[target]===4?2.8:1)
        if(def.shot) this.shot(def.shot,x,z,tx,tz,side,damage,target<0?-1:u.handle(target),b,offset)
        else if(b) this.damageBuilding(b,damage,side)
        else this.damageUnit(target,damage,side)
        if((id+this.ticks)%7===0) this.emit(def.shot||'strike',x,z,side)
      }
      return true
    }
    if(order!==O.hold&&!u.mounted[id]) {
      const d=Math.sqrt(d2), back=b?b.size*.5+1.5:0
      const a=Math.min(.8,back/Math.max(d,.01))
      return this.move(id,tx+(x-tx)*a,tz+(z-tz)*a,dt)
    }
    u.target[id]=u.building[id]=-1
    return false
  }
  step() {
    if(this.winner>=0) return
    this.time=++this.ticks*STEP
    this.hash.rebuild(this.u)
    if(this.ticks%10===0) {
      this.updateFog()
      this.economy(.5)
    }
    if(!this.settings.sandbox&&this.ticks%30===0) this.brain.run(this)
    if(this.ticks%180===0) for(const [id,g] of this.groups) if(this.ticks-g.used>300) this.groups.delete(id)
    const u=this.u
    for(let id=0;id<u.length&&this.winner<0;id++) {
      if(!u.alive[id]) continue
      u.px[id]=u.x[id];u.pz[id]=u.z[id]
      u.cooldown[id]=Math.max(0,u.cooldown[id]-STEP)
      u.strike[id]=Math.max(0,u.strike[id]-STEP)
      if(u.mounted[id]&&!this.buildings.has(u.job[id])) {
        u.mounted[id]=0;u.order[id]=O.idle
        const cell=this.nav.nearest(u.x[id],u.z[id],u.side[id])
        if(cell>=0) { u.x[id]=this.nav.x(cell);u.z[id]=this.nav.z(cell) }
      }
      if(this.fight(id,STEP)) continue
      const order=u.order[id]
      if(order===O.idle) {
        if(u.type[id]===0&&(this.ticks+id)%20===0) {
          for(const b of this.buildings.values()) {
            if(b.side===u.side[id]&&(b.progress<1||b.hp<b.max)&&distance2(u.x[id],u.z[id],b.x,b.z)<22**2) {
              this.repair(u.side[id],[id],b.id);break
            }
          }
        }
        continue
      }
      if(order===O.hold) continue
      if(order===O.repair) {
        const site=this.buildings.get(u.job[id])
        if(!site||site.side!==u.side[id]||(site.progress>=1&&site.hp>=site.max)) {
          u.order[id]=O.idle;u.job[id]=-1;continue
        }
        if(distance2(u.x[id],u.z[id],site.x,site.z)<(site.size*.5+4.8)**2) {
          u.angle[id]=Math.atan2(site.x-u.x[id],site.z-u.z[id])
          if(u.cooldown[id]<=0) { u.strike[id]=.34;u.cooldown[id]=1.1 }
        } else this.move(id,u.gx[id],u.gz[id],STEP)
        continue
      }
      const wall=order===O.deploy?this.buildings.get(u.job[id]):null
      if(wall&&distance2(u.x[id],u.z[id],wall.x,wall.z)<(wall.size*.5+3.5)**2) {
        const offset=(id%3-1)*1.05
        u.x[id]=wall.x+(wall.rot?0:offset);u.z[id]=wall.z+(wall.rot?offset:0)
        u.order[id]=O.hold;u.mounted[id]=1
      } else if(!this.move(id,u.gx[id],u.gz[id],STEP)&&(order===O.move||order===O.march||order===O.retreat||order===O.deploy)) {
        u.order[id]=order===O.retreat?O.hold:O.idle
      }
    }
    for(let i=0;i<numShots&&this.winner<0;i++) {
      if(!this.shotSlots[i]) continue
      this.shots.age[i]+=STEP
      if(this.shots.age[i]<this.shots.duration[i]) continue
      this.shotSlots[i]=0
      this.impact(i)
    }
    for(const b of this.buildings.values()) {
      if(this.winner>=0) break
      this.tickBuilding(b)
    }
    for(let side=0;side<2&&this.winner<0;side++) {
      const f=this.factions[side], r=f.research
      if(!r||(r.left-=STEP)>0) continue
      const id=r.id
      f.techs[id]=1;f.research=null;this.stats.researched[side]++
      if(id===1) for(const b of this.buildings.values()) if(b.side===side) {
        b.max=Math.round(b.max*1.2);b.hp=Math.min(b.max,b.hp*1.2)
      }
      const home=this.buildings.get(f.keep)
      this.emit('research',home?.x??0,home?.z??0,side,UPGRADES[id].name)
    }
  }
  tickBuilding(b) {
    let builders=0
    if(b.progress<1||b.hp<b.max) {
      const reach=b.size*.5+5.2, r2=reach*reach, u=this.u
      this.hash.visit(b.x,b.z,reach,id=>{
        if(u.alive[id]&&u.side[id]===b.side&&u.type[id]===0&&u.order[id]===O.repair&&u.job[id]===b.id&&distance2(u.x[id],u.z[id],b.x,b.z)<r2) builders++
      })
    }
    const masonry=this.hasTech(b.side,1)?1.35:1
    if(b.progress<1) {
      if(this.factions[b.side].workers===0) return
      const rate=masonry*(1+Math.min(4,builders)*.35)
      b.progress=Math.min(1,b.progress+STEP*rate/BUILDINGS[b.type].time)
      if(b.progress===1) {
        this.factions[b.side].capacity+=BUILDINGS[b.type].pop||0
        this.stats.built[b.side]++
        this.emit('complete',b.x,b.z,b.side,BUILDINGS[b.type].name)
      }
      return
    }
    if(b.hp<b.max&&builders>0) {
      const baseHeal=(20+b.max*.016)*(1+(builders-1)*.55)*masonry*STEP
      const cost=BUILDINGS[b.type].cost, store=this.factions[b.side].resources
      const share=baseHeal/b.max*.25
      const canFund=(cost[0]===0||store[0]>=cost[0]*share)&&(cost[1]===0||store[1]>=cost[1]*share)
      const heal=Math.min(b.max-b.hp,baseHeal*(canFund?1:.45))
      if(canFund) { store[0]-=cost[0]*(heal/b.max*.25); store[1]-=cost[1]*(heal/b.max*.25) }
      b.hp=Math.min(b.max,b.hp+heal)
    }
    const q=b.queue[0]
    if(q&&(q.left-=STEP)<=0) {
      const exit=b.size*.5+5
      const id=this.spawn(b.side,q.type,b.x,b.z+exit)
      if(id>=0) {
        b.queue.shift();this.factions[b.side].queued--;this.stats.trained[b.side]++
        if(q.type===0) {
          const local=this.map.nodes[b.side*4+2]
          this.gather(b.side,[id],local.id)
        }
        if(b.rally) this.issue(b.side,[id],O.move,b.rally.x,b.rally.z)
        this.emit('train',b.x,b.z,b.side,UNITS[q.type].name)
      }
    }
    if(b.type!=='tower'&&b.type!=='keep') return
    b.cooldown-=STEP
    if(b.cooldown>0) return
    const bodkin=this.hasTech(b.side,4)
    const reach=(b.type==='keep'?24:33)+(bodkin?3:0)
    const u=this.u, id=this.hash.enemy(u,b.side,b.x,b.z,reach)
    if(id>=0) {
      const dmg=(b.type==='keep'?19:23)*(bodkin?1.2:1)
      this.shot('arrow',b.x,b.z,u.x[id],u.z[id],b.side,dmg,u.handle(id),null,7)
      b.cooldown=b.type==='keep'?1.1:1.35
    }
  }
  deploy(side,ids,wall) {
    const b=this.buildings.get(wall)
    if(b?.side!==side||b.type!=='wall'||b.progress<1) return false
    const u=this.u
    let occupied=0
    for(let id=0;id<u.length;id++) if(u.alive[id]&&u.job[id]===wall&&(u.mounted[id]||u.order[id]===O.deploy)) occupied++
    const archers=ids.filter(i=>u.alive[i]&&u.type[i]===3&&u.side[i]===side&&!u.mounted[i]&&u.job[i]!==wall).slice(0,Math.max(0,3-occupied))
    for(const id of archers) { this.setOrder(id,O.deploy,b.x,b.z);u.job[id]=wall }
    return archers.length>0
  }
  economy(dt) {
    const u=this.u
    const before=this.factions.map(f=>[...f.resources])
    for(const n of this.map.nodes) {
      if(n.strategic) {
        const presence=[0,0]
        this.hash.visit(n.x,n.z,16,id=>{
          if(u.alive[id]&&u.type[id]&&distance2(n.x,n.z,u.x[id],u.z[id])<256) presence[u.side[id]]++
        })
        for(const b of this.buildings.values()) if(b.type==='outpost'&&b.progress===1&&distance2(n.x,n.z,b.x,b.z)<22**2) presence[b.side]+=2
        const side=presence[0]&&!presence[1]?0:presence[1]&&!presence[0]?1:-1
        if(side!==n.contender) { n.contender=side;n.capture=0 }
        if(side>=0&&n.owner!==side) {
          n.capture+=dt*(1+Math.min(5,presence[side])*.32)
          if(n.capture>=11) { n.owner=side;n.capture=0;this.stats.captured[side]++;this.emit('capture',n.x,n.z,side) }
        }
        if(n.owner>=0) this.factions[n.owner].resources[n.type]+=2.6*dt
      }
      const rate=[1.16,.92,1.28,.85][n.type]
      const camp=[0,0]
      for(const b of this.buildings.values()) if(b.progress===1&&BUILDINGS[b.type].resource===n.type&&
        distance2(b.x,b.z,n.x,n.z)<economyBonusRadius**2) camp[b.side]++
      this.hash.visit(n.x,n.z,10,id=>{
        if(u.alive[id]&&u.order[id]===O.gather&&u.job[id]===n.id&&distance2(u.x[id],u.z[id],n.x,n.z)<100) {
          const side=u.side[id], boost=this.hasTech(side,0)?1.25:1
          this.factions[side].resources[n.type]+=dt*rate*boost*(1+Math.min(3,camp[side])*.4)
        }
      })
    }
    for(const b of this.buildings.values()) {
      const resource=BUILDINGS[b.type].resource
      if(b.progress===1&&resource!==undefined&&this.factions[b.side].workers>0) this.factions[b.side].resources[resource]+=dt*(b.type==='farm'?.78:.34)
    }
    for(let side=0;side<2;side++) {
      const f=this.factions[side]
      f.income??=[0,0,0,0]
      for(let i=0;i<4;i++) f.income[i]=Math.round((f.resources[i]-before[side][i])/dt*10)/10
    }
  }
  explored(side,x,z) { return this.fog[side][fogCell(x,z)]>0 }
  visible(side,x,z) { return this.settings.sandbox||this.fog[side][fogCell(x,z)]===2 }
  updateFog() {
    const {u,fog}=this
    this.visionTurn++
    for(const grid of fog) for(let i=0;i<grid.length;i++) if(grid[i]===2) grid[i]=1
    const reveal=(side,x,z,r)=>{
      const cell=fogCell(x,z), a=cell%128,b=cell/128|0,grid=fog[side]
      for(let dz=-r;dz<=r;dz++) {
        if(b+dz<0||b+dz>=128) continue
        const dx=Math.floor(Math.sqrt(r*r-dz*dz))
        grid.fill(2,(b+dz)*128+Math.max(0,a-dx),(b+dz)*128+Math.min(127,a+dx)+1)
      }
    }
    for(const b of this.buildings.values()) if(b.progress===1) reveal(b.side,b.x,b.z,b.type==='keep'?18:b.type==='tower'||b.type==='outpost'?12:7)
    const marked=[new Uint8Array(countCells**2),new Uint8Array(countCells**2)]
    for(let i=0;i<u.length;i++) {
      if(!u.alive[i]) continue
      const side=u.side[i],cell=fogCell(u.x[i],u.z[i]),r=u.type[i]===4?12:9
      if(marked[side][cell]>=r) continue
      marked[side][cell]=r
      reveal(side,u.x[i],u.z[i],r)
    }
  }
  serialise() {
    const u=this.u
    return {version:1,settings:this.settings,ticks:this.ticks,winner:this.winner,stats:this.stats,factions:this.factions,
      brain:this.brain.state,buildings:[...this.buildings.values()],nextBuilding:this.nextBuilding,
      units:Object.fromEntries(unitFields.map(k=>[k,Array.from(u[k].subarray(0,u.length))])),
      groups:[...this.groups].map(([id,{x,z,side,used}])=>[id,{x,z,side,used,version:-1,field:null}]),
      nextGroup:this.nextGroup,nodes:this.map.nodes,fog:this.fog.map(f=>Array.from(f)),
      shots:Object.fromEntries(shotFields.map(k=>[k,Array.from(this.shots[k])])),
      shotSlots:Array.from(this.shotSlots),shotCursor:this.shotCursor}
  }
  static load(data) {
    if(data?.version!==1||!data.units||data.units.alive.length>MAX_UNITS) throw new Error('Unsupported save')
    const w=new World({...data.settings,setup:false})
    w.ticks=data.ticks;w.time=w.ticks*STEP;w.winner=data.winner
    w.stats={...data.stats,researched:data.stats.researched??[0,0]}
    w.factions=data.factions.map(f=>({...f,techs:f.techs??[0,0,0,0,0,0],research:f.research??null,income:f.income??[0,0,0,0]}))
    for(const k of unitFields) w.u[k].set(data.units[k])
    w.u.length=data.units.alive.length
    for(let i=0;i<w.u.length;i++) if(!w.u.alive[i]) w.u.free.push(i)
    for(const b of data.buildings) { w.buildings.set(b.id,b);w.nav.change(b,1) }
    w.nextBuilding=data.nextBuilding;w.groups=new Map(data.groups);w.nextGroup=data.nextGroup
    w.map.nodes=data.nodes;w.fog=data.fog.map(f=>Uint8Array.from(f))
    for(const k of shotFields) w.shots[k].set(data.shots[k])
    w.shotSlots.set(data.shotSlots);w.shotCursor=data.shotCursor
    w.brain.state=data.brain;w.hash.rebuild(w.u);w.updateFog()
    return w
  }
}

