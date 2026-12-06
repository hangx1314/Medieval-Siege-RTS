import { ORDERS as O, STEP } from './config.js'
import { World } from './world.js'

const idsFor=(w,side,army=true)=>{
  const ids=[]
  for(let i=0;i<w.u.length;i++) if(w.u.alive[i]&&w.u.side[i]===side&&(!army||w.u.type[i])) ids.push(i)
  return ids
}
export function battleScenario(count,opponent=true) {
  const w=new World({seed:481516,sandbox:true,setup:false})
  const width=Math.ceil(Math.sqrt(count/(opponent?2:1)))
  for(let i=0;i<count;i++) {
    const side=opponent&&i%2===1?1:0
    const rank=opponent?i>>1:i, col=rank%width,row=rank/width|0
    const x=-122+col*2.7,z=24+(row-((width-1)/2))*2.7+(opponent?(side?Math.ceil(width*1.38):-Math.ceil(width*1.38)):0)
    w.spawn(side,1+(rank%7===0?4:rank%5===0?3:rank%3),x,z)
  }
  w.hash.rebuild(w.u);w.updateFog()
  return w
}
export function economyScenario() {
  const w=new World({sandbox:true})
  const before=[...w.factions[0].resources]
  const built=w.build(0,'house',[{x:-99,z:18}])
  const wall=w.build(0,'wall',[{x:-123,z:9},{x:-118,z:9},{x:-113,z:9}])
  const gate=w.build(0,'gate',[{x:-108,z:9}])
  const g=w.nav.cell(-108,9)
  const access=[w.nav.pass(g,0),w.nav.pass(g,1)]
  const queued=w.queue(0,w.factions[0].keep,0)
  for(let i=0;i<480;i++) {w.step();w.events.length=0}
  const result={built,wall,gate,access,queued,workers:w.factions[0].workers,capacity:w.factions[0].capacity,
    resources:w.factions[0].resources.map((v,i)=>Math.round(v-before[i])),builtCount:w.stats.built[0]}
  result.passed=built===1&&wall===3&&gate===1&&access[0]&&!access[1]&&queued&&result.workers===11&&result.builtCount===5&&result.resources[2]>0
  return result
}
export function campaign({seed=481516,difficulty='normal',persona='balanced',humanAttack=false}={}) {
  const w=new World({seed,difficulty,persona})
  const log=[]
  const start=performance.now()
  let lastMode=''
  for(let i=0;i<20*60*50&&w.winner<0;i++) {
    if(humanAttack&&i%160===0) {
      const base=w.buildings.get(w.factions[1].keep)
      if(base) w.issue(0,idsFor(w,0),O.march,base.x,base.z)
      for(const b of w.buildings.values()) if(b.side===0&&b.type==='barracks'&&b.queue.length<2) w.queue(0,b.id,1)
    }
    w.step()
    if(w.brain.state.armyState!==lastMode) {
      lastMode=w.brain.state.armyState
      if(log.length<30) log.push([w.time,lastMode,w.factions[1].army])
    }
    w.events.length=0
  }
  return {seconds:w.time,winner:w.winner,stats:w.stats,pop:w.factions.map(f=>f.pop),log,elapsed:Math.round(performance.now()-start)}
}
export function playerCampaign() {
  const world = new World({ difficulty: 'easy', persona: 'defensive' })
  const buildingSites = []
  for (let z = -18; z < 95; z += 7) {
    for (let x = -147; x < -83; x += 7) buildingSites.push([x, z])
  }
  const towerSites = [[-65,31], [-65,47], [-62,55], [-69,65], [-58,33], [-70,14]]
  const workerJobs = [2, 0, 0, 0, 3, 3, 3, 1, 1]
  const objective = world.map.bases[1]
  let launched = false

  function construct(type, sites) {
    for (const [x, z] of sites) {
      if (world.map.nodes.some(node => Math.hypot(node.x - x, node.z - z) < 6)) continue
      if (world.build(0, type, [{ x, z }])) return true
    }
    return false
  }

  for (let tick = 0; tick < 1800 / STEP && world.winner < 0; tick++) {
    if (tick % 40 === 0) {
      const crown = world.factions[0]
      const buildings = [...world.buildings.values()].filter(building => building.side === 0)
      const { u } = world
      const army = idsFor(world, 0)
      const workers = idsFor(world, 0, false).filter(id => u.type[id] === 0)
      const stock = crown.resources
      const housesNeeded = crown.pop + crown.queued > crown.capacity - 10 ? 20 : 0
      const planned = [['tower', 3], ['house', housesNeeded], ['workshop', 4], ['mine', 2],
        ['range', 2], ['farm', 3], ['quarry', 2]]
      for (const [type, count] of planned) {
        if (buildings.filter(building => building.type === type).length >= count) continue
        if (construct(type, type === 'tower' ? towerSites : buildingSites)) break
      }

      for (const building of buildings) {
        if (building.queue.length) continue
        const { id, type } = building
        if (type === 'keep' && crown.workers < 30) world.queue(0, id, 0)
        if (type === 'workshop') world.queue(0, id, 5)
        if (type === 'range' && (stock[0] > 130 || army.length < 25)) world.queue(0, id, 3)
        if (type === 'barracks' && (stock[2] > 65 || army.length < 20)) world.queue(0, id, 2)
        if (type !== 'keep' && type !== 'tower') building.rally = { x: -72 + (id % 4) * 3, z: 53 + (id % 5) * 2 }
      }

      if (tick % 160 === 0) {
        workers.forEach((id, index) => {
          const node = workerJobs[index % workerJobs.length]
          if (u.job[id] !== node) world.gather(0, [id], node)
        })
        const siege = army.filter(id => u.type[id] === 5)
        const field = army.filter(id => u.type[id] !== 5)
        launched ||= siege.length >= 12 && field.length > 34
        if (launched) {
          const enemy = world.buildings.get(world.factions[1].keep)
          world.issue(0, field, O.march, objective.x, objective.z)
          if (world.visible(0, objective.x, objective.z)) {
            world.issue(0, siege, O.attack, enemy.x, enemy.z, { building: enemy.id, style: 'line' })
          } else {
            world.issue(0, siege, O.march, objective.x - 40, objective.z, { style: 'line' })
          }
        } else {
          world.issue(0, field, O.march, -62, 46)
          world.issue(0, siege, O.march, -72, 55)
        }
      }
    }
    world.step()
    world.events.length = 0
  }
  return world
}

export function attachVerification(game) {
  const sample=async(count,frames=240,combat=false)=>{
    const w=battleScenario(count)
    game.reset(w.settings,w,{x:-77,z:24,angle:.28,span:count>=2000?211:150})
    const order=combat?O.march:O.move
    w.issue(0,idsFor(w,0),order,combat?-64:43,combat?65:101)
    w.issue(1,idsFor(w,1),order,combat?-64:71,combat?-18:-107)
    const timings=[]
    let last=0
    for(let i=0;i<=frames;i++) {
      const t=await new Promise(resolve=>requestAnimationFrame(resolve))
      if(last&&i>5) timings.push(t-last)
      last=t
    }
    const sorted=timings.sort((a,b)=>a-b), mean=sorted.reduce((a,b)=>a+b,0)/sorted.length
    const gl=game.view.gl.getContext(), debug=gl.getExtension('WEBGL_debug_renderer_info')
    return {requested:count,alive:w.stats.units,combat,meanMs:+mean.toFixed(1),p95Ms:+sorted[Math.floor(sorted.length*.95)].toFixed(1),
      fps:+(1000/mean).toFixed(1),calls:game.view.gl.info.render.calls,triangles:game.view.gl.info.render.triangles,
      simulatedSeconds:w.time,renderer:gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)}
  }
  window.verification={
    game, campaign, economyScenario, sample,
    playerVictory() {
      const w=playerCampaign()
      game.reset(w.settings,w,{x:86,z:48,span:119})
      return {winner:w.winner,seconds:w.time,stats:w.stats}
    },
    move100() {
      const w=battleScenario(100,false)
      const ids=idsFor(w,0)
      game.reset(w.settings,w,{x:-95,z:25,span:118})
      game.selectBox({x:0,y:73},{x:game.view.width,y:game.view.height-215},false)
      const selected=game.selectedIDs().length
      const start=ids.map(i=>w.u.x[i])
      w.issue(0,ids,O.move,-65,29)
      for(let i=0;i<240;i++) w.step()
      return {selected,moved:ids.filter((id,i)=>w.u.x[id]-start[i]>12).length,alive:w.stats.units}
    },
    fight500() {
      const w=battleScenario(500)
      game.reset(w.settings,w,{x:-80,z:24,span:149})
      w.issue(0,idsFor(w,0),O.march,-90,35)
      w.issue(1,idsFor(w,1),O.march,-90,12)
      let projectiles=0
      for(let i=0;i<700;i++) {w.step();projectiles=Math.max(projectiles,w.shotSlots.reduce((n,v)=>n+v,0));w.events.length=0}
      return {kills:w.stats.kills,alive:w.stats.units,peakProjectiles:projectiles}
    },
    crossRiver() {
      const w=new World({seed:481516,sandbox:true,setup:false})
      for(let i=0;i<100;i++) w.spawn(0,1,-62+i%10*2.6,29+(i/10|0)*2.6)
      const ids=idsFor(w,0)
      w.issue(0,ids,O.move,76,43,{style:'column'})
      for(let i=0;i<700;i++) w.step()
      return {crossed:ids.filter(i=>w.u.x[i]>w.map.river(w.u.z[i])+12).length,total:ids.length}
    },
    roundTrip() {
      const w=game.world
      const before=w.serialise()
      const after=World.load(JSON.parse(JSON.stringify(before))).serialise()
      return {units:JSON.stringify(before.units)===JSON.stringify(after.units),
        resources:JSON.stringify(before.factions)===JSON.stringify(after.factions),ticks:before.ticks===after.ticks,
        buildings:JSON.stringify(before.buildings)===JSON.stringify(after.buildings),shots:JSON.stringify(before.shots)===JSON.stringify(after.shots)}
    }
  }
}

