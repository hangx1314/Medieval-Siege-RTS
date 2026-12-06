import { BUILDINGS, ORDERS as O, PERSONAS, UNITS, UPGRADES, distance2 } from './config.js'

const power=[.15,1,1,1.15,1.75,1.25]
export class Commander {
  constructor(difficulty,persona) {
    this.difficulty=difficulty
    this.persona=PERSONAS[persona]??PERSONAS.balanced
    this.state={mode:'Develop',armyState:'Muster',nextOrders:0,peak:0,retreatUntil:0,raids:0,cycle:0}
  }
  run(w) {
    const s=this.state, p=this.persona, u=w.u, own=w.factions[1], home=w.buildings.get(own.keep)
    const enemy=w.buildings.get(w.factions[0].keep)
    if(!home||!enemy) return
    const army=[], workers=[], counts=new Uint16Array(6), seen=new Uint16Array(6)
    let threat=0, friendly=0, known=0
    for(let id=0;id<u.length;id++) {
      if(!u.alive[id]) continue
      const type=u.type[id]
      if(u.side[id]===1) {
        counts[type]++
        if(type) { army.push(id);friendly+=power[type] }
        else workers.push(id)
      } else if(w.visible(1,u.x[id],u.z[id])) {
        seen[type]++
        if(type) known+=power[type]
        if(distance2(u.x[id],u.z[id],home.x,home.z)<90**2) threat+=power[type]
      }
    }
    const owned=[...w.buildings.values()].filter(b=>b.side===1)
    const stores=own.resources
    const targetWorkers=this.difficulty==='easy'?17:this.difficulty==='hard'?37:26
    const walls=[...w.buildings.values()].filter(b=>b.side===0&&w.explored(1,b.x,b.z)&&(b.type==='wall'||b.type==='tower')).length
    const strategic=w.map.nodes.filter(n=>n.strategic&&n.owner!==1)
      .sort((a,b)=>distance2(home.x,home.z,a.x,a.z)-distance2(home.x,home.z,b.x,b.z))[0]
    const secured=w.map.nodes.filter(n=>n.strategic&&n.owner===1&&w.explored(1,n.x,n.z))
      .sort((a,b)=>distance2(home.x,home.z,a.x,a.z)-distance2(home.x,home.z,b.x,b.z))[0]
    const scores={
      Develop:(counts[0]<targetWorkers?2.6:1.1)*p.grow,
      Expand:strategic&&army.length>=12?2.4*p.grow:0,
      Defend:threat>2?(2+threat*.43)*p.defend:0,
      Assault:army.length>=12?(2+Math.min(4,friendly/Math.max(14,known)))*p.raid:0
    }
    s.mode=Object.keys(scores).sort((a,b)=>scores[b]-scores[a])[0]
    this.assignWorkers(w,workers,home)
    const desired={
      farm:stores[2]<300?2:1,lumber:1,quarry:1,mine:1,
      house:own.pop+own.queued+9>=own.capacity&&own.capacity<w.limit?Infinity:0,
      barracks:1+Math.min(w.limit>=1000?7:2,Math.floor(army.length/24)),
      range:w.time>45?1+Math.min(w.limit>=1000?5:1,Math.floor(army.length/36)):0,
      stable:w.time>95&&p.cavalry>.75?1+Math.min(2,Math.floor(army.length/110)):0,
      workshop:w.time>130||walls>3?1+Math.min(2,Math.floor(army.length/95)):0,
      tower:threat>3?4:p.defend>1.3?3:1,
      wall:p.defend>1.3&&w.time>75?8:0,
      outpost:secured&&w.time>90?1:0
    }
    const priorities=Object.keys(desired)
    if(s.mode==='Defend') priorities.unshift(priorities.splice(priorities.indexOf('tower'),1)[0])
    if(s.mode==='Assault'&&walls>3) priorities.unshift(priorities.splice(priorities.indexOf('workshop'),1)[0])
    for(const kind of priorities) {
      if(owned.filter(b=>b.type===kind).length>=desired[kind]||!w.canPay(1,BUILDINGS[kind].cost)) continue
      if(this.place(w,kind,home,secured)) break
    }
    const pendingWorkers=home.queue.length
    if(workers.length+pendingWorkers<targetWorkers&&pendingWorkers<2) w.queue(1,home.id,0)
    if(!own.research&&w.time>(this.difficulty==='easy'?190:this.difficulty==='hard'?55:95)) {
      const techOrder=p.grow>1.2?[0,1,2,3,4,5]:p.defend>1.2?[1,4,0,3,2,5]:[2,0,3,4,5,1]
      for(const techId of techOrder) {
        if(techId===5&&counts[5]<1&&walls<3) continue
        if(techId===4&&counts[3]<3&&owned.filter(b=>b.type==='tower').length<2) continue
        if(w.research(1,techId)) break
      }
    }
    if(threat<12&&workers.length>=6) {
      const damaged=owned.find(b=>b.progress===1&&b.hp<b.max*.88&&(b.type==='keep'||b.type==='tower'||b.type==='gate'))
      if(damaged) {
        const repairing=workers.filter(id=>u.order[id]===O.repair&&u.job[id]===damaged.id).length
        if(repairing<2) w.sendNearestRepair(1,damaged.id)
      }
    }
    for(const b of owned) {
      if(b.progress<1||b.queue.length>=2||b.type==='keep') continue
      const options=UNITS.map((def,type)=>({def,type})).filter(({def})=>def.building===b.type)
      const desirability=type=>[0,1.3/(1+counts[1]),(1.08+seen[4]*.26)/(1+counts[2]),
        1/(1+counts[3]*.04),p.cavalry/(1+counts[4]*.055),(1+walls*.3)/(1+counts[5]*.27)][type]
      options.sort((a,b)=>desirability(b.type)-desirability(a.type))
      for(const {type} of options) {
        if(type===4&&counts[4]>army.length*.3+3||type===5&&counts[5]>army.length*.26+2) continue
        if(w.queue(1,b.id,type)) break
      }
    }
    if(s.nextOrders>w.time||!army.length) return
    s.nextOrders=w.time+8
    if(s.armyState==='Assault'&&s.peak>17&&friendly<s.peak*.51) {
      s.retreatUntil=w.time+37;s.armyState='Retreat';s.peak=0
    }
    if(w.time<s.retreatUntil&&threat<9) {
      s.armyState='Retreat'
      w.issue(1,army,O.retreat,home.x+17,home.z+8)
      return
    }
    if(s.mode==='Defend') {
      const attackers=army.map(id=>w.hash.enemy(u,1,u.x[id],u.z[id],48)).find(id=>id>=0)
      const x=attackers>=0?u.x[attackers]:home.x-19, z=attackers>=0?u.z[attackers]:home.z
      s.armyState='Defend'
      w.issue(1,army,O.march,x,z)
      return
    }
    const threshold=(this.difficulty==='easy'?34:this.difficulty==='hard'?25:30)/p.raid
    const preparation=(this.difficulty==='easy'?300:this.difficulty==='hard'?165:240)/p.raid
    if((s.armyState==='Assault'&&army.length>=9)||(w.time>preparation&&friendly>=threshold&&
      (s.mode==='Assault'||w.time>preparation+90))) {
      s.armyState='Assault';s.peak=Math.max(s.peak,friendly)
      const cavalry=army.filter(id=>u.type[id]===4)
      const flank=cavalry.length>=4&&p.cavalry>=.9&&s.cycle++%3===0
      if(flank) {
        const target=enemy.z+(s.raids++%2===0?34:-36)
        w.issue(1,cavalry,O.march,enemy.x+13,target,{style:'column'})
      }
      const main=flank?army.filter(id=>u.type[id]!==4):army
      const siegeTarget=[...w.buildings.values()].filter(b=>b.side===0&&(b.type==='tower'||b.type==='gate'||b.type==='keep')&&w.visible(1,b.x,b.z))
        .sort((a,b)=>(a.type==='tower'?0:a.type==='gate'?1:2)-(b.type==='tower'?0:b.type==='gate'?1:2)||distance2(home.x,home.z,a.x,a.z)-distance2(home.x,home.z,b.x,b.z))[0]
      const siege=main.filter(id=>u.type[id]===5)
      if(siegeTarget&&siege.length) w.issue(1,siege,O.attack,siegeTarget.x,siegeTarget.z,{building:siegeTarget.id})
      w.issue(1,siegeTarget&&siege.length?main.filter(id=>u.type[id]!==5):main,O.march,enemy.x-2,enemy.z,
        {style:'block'})
      return
    }
    if(p.defend>=1) {
      const freeArchers=army.filter(id=>u.type[id]===3&&!u.mounted[id]&&u.order[id]!==O.deploy)
      const frontWalls=owned.filter(b=>b.type==='wall'&&b.progress===1)
      for(const wall of frontWalls) {
        if(!freeArchers.length) break
        if(w.deploy(1,freeArchers.slice(0,2),wall.id)) freeArchers.splice(0,2)
      }
    }
    if(strategic&&army.length>=13&&s.mode!=='Develop') {
      s.armyState='Expand'
      const expedition=army.slice(-Math.min(9,Math.floor(army.length/2)))
      w.issue(1,expedition,O.march,strategic.x,strategic.z)
      w.issue(1,army.slice(0,-expedition.length),O.march,home.x-22,home.z+16)
      return
    }
    s.armyState='Muster';s.peak=0
    w.issue(1,army,O.march,home.x-23,home.z+15)
  }
  assignWorkers(w,workers,home) {
    const stock=w.factions[1].resources
    const assigned=[0,0,0,0], u=w.u
    const nodes=[0,1,2,3].map(type=>w.map.nodes.filter(n=>n.type===type&&(n.owner===1||!n.strategic)&&w.explored(1,n.x,n.z))
      .sort((a,b)=>distance2(home.x,home.z,a.x,a.z)-distance2(home.x,home.z,b.x,b.z))[0])
    for(const id of workers) if(u.order[id]===O.gather&&w.map.nodes[u.job[id]]) assigned[w.map.nodes[u.job[id]].type]++
    const weights=[1.24,.83,1.65,.92]
    for(const id of workers) {
      const job=w.map.nodes[u.job[id]]
      const value=type=>weights[type]*(1+180/(stock[type]+65))/(1+assigned[type]*.57)
      const choices=[0,1,2,3].filter(type=>nodes[type]).sort((a,b)=>value(b)-value(a))
      const type=choices[0]
      if(type===undefined||job?.type===type||job&&value(type)<value(job.type)*1.38) continue
      if(w.gather(1,[id],nodes[type].id)) {
        if(job) assigned[job.type]--
        assigned[type]++
      }
    }
  }
  place(w,type,home,strategic) {
    const def=BUILDINGS[type]
    let anchor=home
    if(def.resource!==undefined) anchor=w.map.nodes[4+def.resource]
    if(type==='tower') anchor={x:home.x-32,z:home.z}
    if(type==='wall') anchor={x:home.x-22,z:home.z+21}
    if(type==='outpost'&&strategic) anchor=strategic
    const points=[]
    for(let radius=6;radius<=54;radius+=5) for(let i=0;i<12;i++) {
      const angle=i*Math.PI/6
      const x=Math.round((anchor.x+Math.cos(angle)*radius)/2)*2
      const z=Math.round((anchor.z+Math.sin(angle)*radius)/2)*2
      if(w.map.nodes.some(n=>distance2(x,z,n.x,n.z)<(def.size*.5+3)**2)) continue
      points.push({x,z})
    }
    if(type==='wall') {
      const x=home.x-22
      for(const z of [19,24,29,-11,-17,-22,-27].map(offset=>home.z+offset)) {
        if(w.build(1,type,[{x,z}],1)) return true
      }
      return false
    }
    const point=points.find(({x,z})=>w.canPlace(1,type,x,z))
    return point?!!w.build(1,type,[point]):false
  }
}

