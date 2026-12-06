import { BUILDINGS, ORDERS as O, STEP, UNITS, UPGRADES, distance2 } from './config.js'
import { World } from './world.js'
import { Battlefield } from './renderer.js'
import { Interface, $ } from './interface.js'
import { Audio } from './audio.js'
import { t, toggleLanguage, translateDocument } from './i18n.js'

const SAVE='medieval-siege-match-v1'
const keySensitive=new Set(['INPUT','SELECT','TEXTAREA'])
const arrowKeys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']
const speeds=[1,1.5,2]

class Game {
  constructor() {
    this.view=new Battlefield($('battlefield'))
    this.audio=new Audio()
    this.keys=new Set()
    this.speed=1
    this.idleCursor=0
    this.lastPointer=null
    this.lastUnitClick=null
    this.lastGroupTap=null
    this.ui=new Interface(this)
    this.reset()
    this.input()
    this.last=performance.now()
    this.lastUI=0
    this.loop=this.loop.bind(this)
    requestAnimationFrame(this.loop)
  }
  reset(settings={},world=new World(settings),view) {
    this.world=world
    this.selected=new Set()
    this.groups=new Map()
    this.groupLabel=''
    this.node=-1
    this.building=-1
    this.mode=null
    this.buildType=null
    this.buildRotation=0
    this.wallPreviewCount=0
    this.paused=false
    this.speed=1
    this.finished=false
    this.keys.clear()
    this.drag=null
    this.accumulator=0
    this.view.reset(world,view)
    this.ui.setMap(world)
    this.ui.setTab('orders')
    $('selection-box').hidden=true
    $('notices').replaceChildren()
    $('difficulty').value=world.settings.difficulty
    $('personality').value=world.settings.persona
    $('battle-size').value=world.settings.battleSize
    $('seed').value=world.map.seed
    if(!world.settings.sandbox) {
      for(let i=0;i<world.u.length;i++) if(world.u.alive[i]&&world.u.side[i]===0&&world.u.type[i]) this.selected.add(world.u.handle(i))
    }
    this.ui.update()
  }
  selectedIDs() {
    const ids=[]
    for(const handle of this.selected) {
      const id=this.world.u.resolve(handle)
      if(id>=0) ids.push(id)
      else this.selected.delete(handle)
    }
    return ids
  }
  idleWorkerIDs() {
    const u=this.world.u, ids=[]
    for(let i=0;i<u.length;i++) if(u.alive[i]&&u.side[i]===0&&u.type[i]===0&&u.order[i]===O.idle) ids.push(i)
    return ids
  }
  selectIdleWorker() {
    const idle=this.idleWorkerIDs()
    if(!idle.length) {this.ui.notice('No idle villagers');return}
    const id=idle[this.idleCursor++%idle.length], u=this.world.u
    this.selected.clear()
    this.selected.add(u.handle(id))
    this.building=-1;this.node=-1;this.groupLabel=''
    this.view.setFocus(u.x[id],u.z[id])
    this.ui.update()
  }
  cycleSpeed(step=1) {
    const idx=(speeds.indexOf(this.speed)+step+speeds.length)%speeds.length
    this.speed=speeds[idx]
    this.ui.update()
  }
  home() {
    const {x,z}=this.world.map.bases[0]
    this.view.setFocus(x+19,z+5)
  }
  loop(now) {
    requestAnimationFrame(this.loop)
    const dt=Math.min(.15,(now-this.last)/1000)
    this.last=now
    if(!$('menu').open) this.cameraKeys(dt)
    if(!this.paused&&!$('menu').open&&this.world.winner<0) {
      this.accumulator+=dt*this.speed
      let steps=0
      const cap=Math.ceil(4*this.speed)
      while(this.accumulator>=STEP&&steps++<cap) {this.world.step();this.accumulator-=STEP}
    }
    for(const event of this.world.events) {
      const w=this.world
      this.view.event(event)
      if(event.kind==='victory') this.audio.play(event.side===0?'victory':'defeat',1)
      else if(event.kind==='research'&&event.side===0) this.audio.play('research',1)
      else if(event.kind==='alert'&&event.side===0) this.audio.play('alert',1)
      else if(w.visible(0,event.x,event.z)) this.audio.play(event.kind,event.side?.65:1)
      if(event.side===0) {
        if(event.kind==='complete') this.ui.notice('{name} completed',{name:event.detail})
        if(event.kind==='research') this.ui.notice('{name} researched',{name:event.detail})
        if(event.kind==='capture') this.ui.notice('Strategic resource secured')
        if(event.kind==='collapse') this.ui.notice('{name} was destroyed',{name:event.detail})
        if(event.kind==='alert') {
          this.ui.ping(event.x,event.z)
          const s=this.view.project(event.x,w.map.height(event.x,event.z),event.z)
          const offscreen=s.x<40||s.x>this.view.width-40||s.y<75||s.y>this.view.height-205
          if(offscreen||event.detail) {
            this.ui.notice(event.detail?'{name} is under attack!':'Our forces are under attack!',
              {name:event.detail,x:event.x,z:event.z})
          }
        }
      }
    }
    this.world.events.length=0
    this.view.draw(dt,this.paused||$('menu').open?1:Math.min(1,this.accumulator/STEP),this.selected,this.building)
    if(now-this.lastUI>160) {this.ui.update();this.lastUI=now}
    if(this.world.winner>=0&&!this.finished) {this.finished=true;this.menu(true)}
  }
  togglePause() {
    if(this.world.winner>=0) return
    this.paused=!this.paused
    this.ui.notice(this.paused?'Simulation paused':'Simulation resumed')
    this.ui.update()
  }
  menu(result=false) {
    this.keys.clear()
    const ended=this.world.winner>=0
    this.ui.updateMenu()
    $('save').disabled=ended
    $('load').disabled=!localStorage.getItem(SAVE)
    if(!$('menu').open) $('menu').showModal()
    if(result) $('new-game').focus()
  }
  save() {
    try {
      const v=this.view, camera={x:v.focus.x,z:v.focus.z,angle:v.angle,span:v.span}
      localStorage.setItem(SAVE,JSON.stringify({world:this.world.serialise(),camera,groups:[...this.groups],selected:[...this.selected],building:this.building}))
      this.ui.status('Match saved on this device.')
      $('load').disabled=false
      return true
    } catch { this.ui.status('Could not save the match in this browser.');return false }
  }
  load() {
    try {
      const data=JSON.parse(localStorage.getItem(SAVE))
      const w=World.load(data.world)
      this.reset(w.settings,w,data.camera)
      this.groups=new Map(data.groups)
      this.selected=new Set(data.selected)
      this.building=data.building
      $('menu').close()
      this.ui.notice('Saved match loaded')
      return true
    } catch { this.ui.status('The saved match could not be loaded.');return false }
  }
  cancelPlacement() {
    this.buildType=null;this.wallPreviewCount=0;this.view.placement(null)
  }
  armBuild(type) {
    this.mode=null
    this.buildType=this.buildType===type?null:type
    if(!this.buildType) this.cancelPlacement()
    else if(this.lastPointer) this.refreshPlacement(this.lastPointer)
    this.ui.update()
  }
  refreshPlacement(p) {
    if(!this.buildType||!p) return
    const w=this.world, type=this.buildType, def=BUILDINGS[type]
    const point=this.view.pick(p.x,p.y)
    const pulled=this.drag?.button===0&&type==='wall'&&distance2(p.x,p.y,this.drag.start.x,this.drag.start.y)>36
    const {points,rot}=this.buildPoints(point,pulled?this.view.pick(this.drag.start.x,this.drag.start.y):null)
    const affordable=w.canPay(0,def.cost.map(v=>v*points.length))
    const mapped=points.map(({x,z},i)=>({
      x,z,
      allowed:affordable&&w.canPlace(0,type,x,z)&&points.slice(0,i).every(prev=>Math.abs(prev.x-x)>=def.size-.25||Math.abs(prev.z-z)>=def.size-.25)
    }))
    const range=type==='tower'?33+(w.hasTech(0,4)?3:0):type==='outpost'?22:def.resource!==undefined&&type!=='farm'?37:0
    this.view.placement({type,points:mapped,rot,range})
    if(this.wallPreviewCount!==points.length) {this.wallPreviewCount=points.length;this.ui.update()}
  }
  command(mode) {
    if(mode==='build') {this.mode=null;this.ui.setTab('construction');return}
    if(!this.selectedIDs().length) {this.ui.notice('Select units to issue an order');return}
    this.cancelPlacement()
    if(mode==='hold') {
      this.world.issue(0,this.selectedIDs(),O.hold,0,0)
      this.mode=null;this.ui.notice('Hold position');this.audio.play('order')
    } else this.mode=this.mode===mode?null:mode
    this.ui.update()
  }
  trainer(type) {
    const w=this.world, kind=UNITS[type].building, selected=w.buildings.get(this.building)
    if(selected?.type===kind&&selected.progress===1&&selected.side===0) return selected
    let best=null
    for(const b of w.buildings.values()) if(b.type===kind&&b.progress===1&&b.side===0&&(!best||b.queue.length<best.queue.length)) best=b
    return best
  }
  train(type) {
    const b=this.trainer(type)
    if(!b||!this.world.queue(0,b.id,type)) {this.ui.notice('Training is unavailable');return}
    this.building=b.id;this.node=-1;this.selected.clear();this.groupLabel=''
    this.audio.play('order');this.ui.update()
  }
  cancelTraining(index) {
    if(this.world.cancel(0,this.building,index)) {this.ui.notice('Training cancelled');this.ui.update()}
  }
  research(id) {
    if(this.world.factions[0].research?.id===id) {this.cancelResearch();return}
    if(!this.world.research(0,id)) {this.ui.notice('Upgrade is unavailable');return}
    this.audio.play('order')
    this.ui.notice('Researching {name}',{name:UPGRADES[id].name})
    this.ui.update()
  }
  cancelResearch() {
    if(this.world.cancelResearch(0)) {this.ui.notice('Research cancelled');this.ui.update()}
  }
  repairBuilding(id=this.building) {
    const ids=this.selectedIDs()
    const ok=ids.length?this.world.repair(0,ids,id):this.world.sendNearestRepair(0,id)
    if(ok) {this.audio.play('order');this.ui.notice('Villager dispatched to repair');this.ui.update()}
  }
  demolishBuilding(id=this.building) {
    if(!this.world.demolish(0,id)) return
    if(this.building===id) this.building=-1
    this.audio.play('collapse',.7)
    this.ui.update()
  }
  ungarrisonWall(id=this.building) {
    if(this.world.ungarrison(0,id)) {this.audio.play('order');this.ui.update()}
  }
  filterSelection(type,exclude=false) {
    const u=this.world.u
    for(const handle of [...this.selected]) {
      const id=u.resolve(handle)
      if(id<0||(exclude?u.type[id]===type:u.type[id]!==type)) this.selected.delete(handle)
    }
    this.groupLabel=''
    this.ui.update()
  }
  position(e) {
    const rect=this.view.gl.domElement.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  hit(p,point) {
    const v=this.view,w=this.world,u=w.u
    const tolerance=Math.max(7,Math.min(16,v.height/v.span*2.2))
    let unit=-1,best=tolerance**2
    for(let i=0;i<u.length;i++) {
      if(!u.alive[i]||u.side[i]&&!w.visible(0,u.x[i],u.z[i])) continue
      const s=v.project(u.x[i],w.map.height(u.x[i],u.z[i])+(u.mounted[i]?4:0)+1.34,u.z[i])
      const d=distance2(s.x,s.y,p.x,p.y)
      if(d<best) {best=d;unit=i}
    }
    if(unit>=0) return {unit}
    let building=null,bestBuilding=Infinity
    for(const b of w.buildings.values()) {
      if(b.side&&!w.visible(0,b.x,b.z)) continue
      let distance=distance2(b.x,b.z,point.x,point.z)
      if(distance>(b.size*.8)**2) {
        const y=w.map.height(b.x,b.z), height=b.type==='keep'?17:b.type==='tower'?11:5
        const floor=v.project(b.x,y,b.z), ceil=v.project(b.x,y+height,b.z)
        const r=v.height/v.span*b.size*.47
        if(Math.abs(p.x-floor.x)>r||p.y<ceil.y-3||p.y>floor.y+r*.48) continue
        distance=(b.size*.73)**2
      }
      if(distance<bestBuilding) {building=b;bestBuilding=distance}
    }
    if(building) return {building}
    const node=w.map.nodes.find(n=>w.explored(0,n.x,n.z)&&distance2(point.x,point.z,n.x,n.z)<93)
    return {node}
  }
  selectPoint(e,p) {
    const w=this.world, hit=this.hit(p,this.view.pick(p.x,p.y)), u=w.u, now=performance.now()
    if(!e.shiftKey) this.selected.clear()
    this.building=-1;this.node=-1;this.groupLabel=''
    if(hit.unit!==undefined&&u.side[hit.unit]===0) {
      const unitType=u.type[hit.unit]
      if(this.lastUnitClick&&now-this.lastUnitClick.time<340&&this.lastUnitClick.type===unitType&&
        distance2(p.x,p.y,this.lastUnitClick.x,this.lastUnitClick.y)<400) {
        for(let id=0;id<u.length;id++) {
          if(!u.alive[id]||u.side[id]!==0||u.type[id]!==unitType) continue
          const s=this.view.project(u.x[id],w.map.height(u.x[id],u.z[id])+(u.mounted[id]?4:0)+1.25,u.z[id])
          if(s.x>=0&&s.x<=this.view.width&&s.y>=0&&s.y<=this.view.height) this.selected.add(u.handle(id))
        }
        this.lastUnitClick=null
      } else {
        const handle=u.handle(hit.unit)
        if(e.shiftKey&&this.selected.has(handle)) this.selected.delete(handle)
        else this.selected.add(handle)
        this.lastUnitClick={time:now,type:unitType,x:p.x,y:p.y}
      }
    } else if(hit.building) {
      this.lastUnitClick=null
      this.building=hit.building.id
      if(hit.building.side===0&&UNITS.some(d=>d.building===hit.building.type)) this.ui.setTab('training')
    } else if(hit.node) {
      this.lastUnitClick=null
      this.node=hit.node.id
    } else this.lastUnitClick=null
    this.ui.update()
  }
  selectBox(a,b,append,includeAll=false) {
    const w=this.world,u=w.u
    const existingIds=append?this.selectedIDs():[]
    const existingWorkersOnly=existingIds.length>0&&existingIds.every(id=>u.type[id]===0)
    if(!append) this.selected.clear()
    this.building=-1;this.node=-1;this.groupLabel=''
    const minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minY=Math.min(a.y,b.y),maxY=Math.max(a.y,b.y)
    const military=[],workers=[]
    for(let id=0;id<u.length;id++) {
      if(!u.alive[id]||u.side[id]) continue
      const p=this.view.project(u.x[id],w.map.height(u.x[id],u.z[id])+(u.mounted[id]?4:0)+1.25,u.z[id])
      if(p.x>=minX&&p.x<=maxX&&p.y>=minY&&p.y<=maxY) (u.type[id]?military:workers).push(id)
    }
    const chosen=!includeAll&&military.length&&(!append||!existingWorkersOnly)?military:[...military,...workers]
    for(const id of chosen) this.selected.add(u.handle(id))
    this.ui.update()
  }
  identifyGroup(n,save) {
    if(save) {
      if(!this.selected.size) return
      this.groups.set(n,[...this.selected]);this.ui.notice('Control group {count} assigned',{count:n})
    } else {
      const group=this.groups.get(n)
      if(!group) return
      this.selected=new Set(group)
      const ids=this.selectedIDs()
      this.building=-1;this.node=-1
      const now=performance.now()
      if(ids.length&&this.lastGroupTap?.key===n&&now-this.lastGroupTap.time<350) {
        let sx=0,sz=0
        for(const id of ids) {sx+=this.world.u.x[id];sz+=this.world.u.z[id]}
        this.view.setFocus(sx/ids.length,sz/ids.length)
      }
      this.lastGroupTap={key:n,time:now}
    }
    this.groupLabel=n;this.ui.update()
  }
  issueAt(p,mode=null) {
    const w=this.world,u=w.u,ids=this.selectedIDs(), point=this.view.pick(p.x,p.y)
    const hit=this.hit(p,point)
    let acted=false
    if(ids.length) {
      const options={style:$('formation').value}
      if(!mode&&hit.node) acted=w.gather(0,ids,hit.node.id)
      if(!mode&&!acted&&hit.building?.side===0&&(hit.building.progress<1||hit.building.hp<hit.building.max)) acted=w.repair(0,ids,hit.building.id)
      if(!mode&&!acted&&hit.building?.type==='wall'&&hit.building.side===0) acted=w.deploy(0,ids,hit.building.id)
      if(!acted&&!mode&&hit.unit!==undefined&&u.side[hit.unit]===1) {
        acted=!!w.issue(0,ids,O.attack,u.x[hit.unit],u.z[hit.unit],{...options,target:u.handle(hit.unit)})
      } else if(!acted&&!mode&&hit.building?.side===1) {
        acted=!!w.issue(0,ids,O.attack,hit.building.x,hit.building.z,{...options,building:hit.building.id})
      }
      if(!acted) acted=!!w.issue(0,ids,mode?O[mode]:O.move,point.x,point.z,options)
    } else {
      const b=w.buildings.get(this.building)
      if(b?.side===0&&UNITS.some(d=>d.building===b.type)) {
        b.rally=point;acted=true;this.ui.notice('Rally point set')
      }
    }
    if(acted) {
      this.audio.play('order')
      const marker=$('target-marker')
      marker.hidden=false
      marker.style.left=p.x+'px';marker.style.top=p.y+'px'
      marker.style.animation='none';marker.getBoundingClientRect();marker.style.animation=''
    }
    this.mode=null
    this.ui.update()
  }
  buildPoints(point,start) {
    const x=Math.round(point.x),z=Math.round(point.z)
    if(!start||this.buildType!=='wall') return {points:[{x,z}],rot:this.buildRotation}
    const ax=Math.round(start.x),az=Math.round(start.z),alongX=Math.abs(x-ax)>=Math.abs(z-az)
    const delta=alongX?x-ax:z-az
    const count=Math.min(60,1+Math.floor(Math.abs(delta)/5))
    return {points:Array.from({length:count},(_,i)=>({x:ax+(alongX?5*i*Math.sign(delta):0),z:az+(alongX?0:5*i*Math.sign(delta))})),rot:alongX?0:1}
  }
  buildAt(p,start) {
    const point=this.view.pick(p.x,p.y),type=this.buildType
    const {points,rot}=this.buildPoints(point,start?this.view.pick(start.x,start.y):null)
    if(this.world.build(0,type,points,rot)) {
      this.audio.play('build')
      if(points.length>1) this.ui.notice('{count} wall segments ordered',{count:points.length})
      else this.ui.notice('{name} ordered',{name:BUILDINGS[type].name})
    } else this.ui.notice('Placement blocked or resources too low')
    this.wallPreviewCount=1
    this.refreshPlacement(p)
    this.ui.update()
  }
  cameraKeys(dt) {
    const k=this.keys,v=this.view
    const x=Number(k.has('d')||k.has('ArrowRight'))-Number(k.has('a')||k.has('ArrowLeft'))
    const z=Number(k.has('s')||k.has('ArrowDown'))-Number(k.has('w')||k.has('ArrowUp'))
    if(x||z) v.pan(x*dt*v.span*.65,z*dt*v.span*.65)
    const turn=Number(k.has('e'))-Number(k.has('q'))
    if(turn) v.rotate(turn*dt*1.2)
  }
  input() {
    const canvas=this.view.gl.domElement
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
    canvas.addEventListener('wheel',e=>{e.preventDefault();this.view.zoom(Math.sign(e.deltaY)*.12)},{passive:false})
    canvas.addEventListener('pointerdown',e=>{
      const p=this.position(e)
      this.lastPointer=p
      if(e.button===2) {
        if(this.buildType||this.mode) {this.cancelPlacement();this.mode=null;this.ui.update()}
        else this.issueAt(p)
      }
      if(e.button===0||e.button===1) {canvas.setPointerCapture(e.pointerId);this.drag={start:p,last:p,button:e.button,shift:e.shiftKey,alt:e.altKey}}
    })
    canvas.addEventListener('pointermove',e=>{
      const p=this.position(e), drag=this.drag
      this.lastPointer=p
      if(this.buildType) this.refreshPlacement(p)
      if(!drag) return
      if(drag.button===1) {
        this.view.pan((drag.last.x-p.x)*this.view.span/this.view.height,(drag.last.y-p.y)*this.view.span/this.view.height)
      } else if(!this.mode&&!this.buildType&&distance2(p.x,p.y,drag.start.x,drag.start.y)>36) {
        const box=$('selection-box')
        box.hidden=false
        Object.assign(box.style,{left:Math.min(p.x,drag.start.x)+'px',top:Math.min(p.y,drag.start.y)+'px',
          width:Math.abs(p.x-drag.start.x)+'px',height:Math.abs(p.y-drag.start.y)+'px'})
      }
      drag.last=p
    })
    canvas.addEventListener('pointerup',e=>{
      const drag=this.drag,p=this.position(e)
      this.lastPointer=p
      this.drag=null;$('selection-box').hidden=true
      if(!drag||drag.button!==0) return
      const pulled=distance2(p.x,p.y,drag.start.x,drag.start.y)>36
      if(this.buildType) this.buildAt(p,pulled?drag.start:null)
      else if(this.mode) this.issueAt(p,this.mode)
      else if(pulled) this.selectBox(drag.start,p,drag.shift,drag.alt)
      else this.selectPoint(e,p)
    })
    canvas.addEventListener('pointercancel',()=>{this.drag=null;$('selection-box').hidden=true})
    window.addEventListener('blur',()=>this.keys.clear())
    window.addEventListener('keydown',e=>{
      if($('menu').open||keySensitive.has(e.target.tagName)) return
      const key=e.key.length===1?e.key.toLowerCase():e.key
      if(arrowKeys.includes(key)||key===' ') e.preventDefault()
      if(arrowKeys.includes(key)||'wasdqe'.includes(key)&&key.length===1) this.keys.add(key)
      if(e.repeat) return
      if(key==='a') this.aTime=performance.now()
      if(key==='Escape') {
        if(this.mode||this.buildType) {this.mode=null;this.cancelPlacement();this.ui.update()}
        else this.menu()
      }
      if(key==='p') this.togglePause()
      if(key===' ') this.home()
      if(key==='.') this.selectIdleWorker()
      if(key===']') this.cycleSpeed(1)
      if(key==='[') this.cycleSpeed(-1)
      if(key==='h') this.command('hold')
      if(key==='m') this.command('move')
      if(key==='r') {
        if(this.buildType) {this.buildRotation=1-this.buildRotation;this.refreshPlacement(this.lastPointer)}
        else this.command('retreat')
      }
      if(key==='b') this.command('build')
      if(key==='t') this.ui.setTab('training')
      if(key==='u') this.ui.setTab('upgrades')
      if(/^[1-9]$/.test(key)) {e.preventDefault();this.identifyGroup(key,e.ctrlKey||e.metaKey)}
    })
    window.addEventListener('keyup',e=>{
      const key=e.key.length===1?e.key.toLowerCase():e.key
      this.keys.delete(key)
      if(key==='a'&&!$('menu').open&&!keySensitive.has(e.target.tagName)&&performance.now()-this.aTime<185) this.command('march')
    })
  }
}

let game
let startupError
function showStartupError() {
  $('fatal').hidden=false
  $('fatal').textContent=t('The battlefield needs a browser with working WebGL 2.')
}

translateDocument()
for(const button of document.querySelectorAll('[data-language-toggle]')) {
  button.addEventListener('click',()=>{
    toggleLanguage()
    game?.ui.refreshLanguage()
    if(startupError) showStartupError()
  })
}

try {
  game=new Game()
  if(new URLSearchParams(location.search).has('verify')) {
    import('./verification.js').then(({attachVerification})=>attachVerification(game))
  }
} catch(error) {
  startupError=error
  showStartupError()
  console.error(error)
}
