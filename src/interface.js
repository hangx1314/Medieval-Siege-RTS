import { BUILDINGS, HALF, ORDERS as O, RESOURCES, SIZE, UNITS, UPGRADES } from './config.js'
import { controlsMarkup, language, t } from './i18n.js'
import { releases } from './releases.js'

export const $=id=>document.getElementById(id)
export const icon=key=>'<svg aria-hidden="true"><use href="#icon-'+key+'"/></svg>'
const timeLabel=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
const pluralNames=['Villagers','Swordsmen','Spearmen','Archers','Cavalry','Catapults']
const mapNames=['Kingsford Valley','Alder Crossing','Greywater Reach','Harthfell','Brambleford','Ironwood March']
const emblems=['⚒','⚔','↟','➶','♞','⚙']
const countsLabel=cost=>cost.map((amount,i)=>amount?amount+' '+t(['W','S','F','G'][i]):'').filter(Boolean).join(' · ')
const fullCost=cost=>cost.map((amount,i)=>amount?amount+' '+t(RESOURCES[i]):'').filter(Boolean).join(language==='zh'?'、':', ')
const seconds=count=>t('{count}s',{count:Math.ceil(count)})
const healthLabel=(hp,max)=>t('{current} / {max} HP',{current:Math.ceil(hp),max})

export class Interface {
  constructor(game) {
    this.game=game
    this.tab='orders'
    this.lastActions=''
    this.lastSelection=''
    this.pings=[]
    this.minimap=$('minimap')
    this.ctx=this.minimap.getContext('2d')
    this.mapBackground=document.createElement('canvas')
    this.mapBackground.width=this.minimap.width;this.mapBackground.height=this.minimap.height
    this.bind()
    this.refreshLanguage()
  }
  bind() {
    const g=this.game
    for(const name of ['orders','construction','training','upgrades']) $('tab-'+name).onclick=()=>this.setTab(name)
    $('speed').onclick=()=>g.cycleSpeed(1)
    $('pause').onclick=()=>g.togglePause()
    $('idle-workers').onclick=()=>g.selectIdleWorker()
    $('sound').onclick=()=>{
      const enabled=g.audio.toggle()
      $('sound').ariaPressed=String(enabled)
      $('sound').innerHTML=icon(enabled?'sound':'mute')
    }
    $('open-menu').onclick=()=>g.menu()
    $('resume').onclick=()=>$('menu').close()
    $('menu').addEventListener('close',()=>{g.keys.clear();this.status();this.showMenuPanel()})
    $('new-game').onclick=()=>{
      g.reset({seed:Number($('seed').value)>>>0,difficulty:$('difficulty').value,persona:$('personality').value,battleSize:Number($('battle-size').value)})
      $('menu').close()
    }
    $('random-seed').onclick=()=>{$('seed').value=Math.floor(Math.random()*4294967296)}
    $('save').onclick=()=>g.save()
    $('load').onclick=()=>g.load()
    $('help').onclick=()=>this.showMenuPanel($('controls-help').hidden?'controls':'')
    $('update-log').onclick=()=>this.showMenuPanel($('release-notes').hidden?'updates':'')
    $('fullscreen').onclick=async()=>{
      try {
        if(document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      } catch { this.status('Fullscreen is unavailable in this window.') }
    }
    $('zoom-in').onclick=()=>g.view.zoom(-.18)
    $('zoom-out').onclick=()=>g.view.zoom(.18)
    $('rotate').onclick=()=>g.view.rotate(Math.PI/4)
    $('home').onclick=()=>g.home()
    $('actions').onclick=e=>{
      const button=e.target.closest('button')
      if(!button) return
      if(button.dataset.order) g.command(button.dataset.order)
      if(button.dataset.build) g.armBuild(button.dataset.build)
      if(button.dataset.train!==undefined) g.train(Number(button.dataset.train))
      if(button.dataset.upgrade!==undefined) g.research(Number(button.dataset.upgrade))
      if(button.dataset.cancel!==undefined) g.cancelTraining(Number(button.dataset.cancel))
    }
    $('selection-info').onclick=e=>{
      const button=e.target.closest('button')
      if(!button) return
      if(button.classList.contains('cancel-training')) {
        const b=g.world.buildings.get(g.building)
        if(b?.queue.length) g.cancelTraining(b.queue.length-1)
      } else if(button.dataset.filterType!==undefined) {
        g.filterSelection(Number(button.dataset.filterType),e.shiftKey)
      } else if(button.dataset.selAction==='repair') g.repairBuilding()
      else if(button.dataset.selAction==='demolish') g.demolishBuilding()
      else if(button.dataset.selAction==='ungarrison') g.ungarrisonWall()
      else if(button.dataset.selAction==='cancelResearch') g.cancelResearch()
    }
    const centerMap=e=>{
      const rect=this.minimap.getBoundingClientRect()
      g.view.setFocus((e.clientX-rect.left)/rect.width*SIZE-HALF,(e.clientY-rect.top)/rect.height*SIZE-HALF)
    }
    this.minimap.addEventListener('pointerdown',e=>{this.minimap.setPointerCapture(e.pointerId);centerMap(e)})
    this.minimap.addEventListener('pointermove',e=>{if(e.buttons===1)centerMap(e)})
  }
  refreshLanguage() {
    this.game.view.gl.domElement.setAttribute('aria-label',t('Interactive 3D battlefield'))
    $('controls-help').innerHTML=controlsMarkup()
    this.renderReleases()
    $('menu-status').textContent=this.statusMessage?t(this.statusMessage):''
    for(const notice of $('notices').children) {
      notice.textContent=this.noticeText(notice.message,notice.values)
    }
    this.lastActions=this.lastSelection=''
    if(this.game.world) {
      this.updateMapName()
      this.updateMenu()
      this.update()
    }
  }
  renderReleases() {
    $('release-list').replaceChildren(...releases.map(release=>{
      const entry=release[language], article=document.createElement('article')
      const heading=document.createElement('h4'), list=document.createElement('ul')
      heading.textContent='v'+release.version+' · '+entry.title
      for(const change of entry.changes) {
        const bullet=document.createElement('li')
        bullet.textContent=change
        list.append(bullet)
      }
      article.append(heading,list)
      return article
    }))
  }
  showMenuPanel(panel='') {
    $('controls-help').hidden=panel!=='controls'
    $('release-notes').hidden=panel!=='updates'
    $('help').ariaExpanded=String(panel==='controls')
    $('update-log').ariaExpanded=String(panel==='updates')
    if(panel==='updates') $('release-heading').scrollIntoView({block:'nearest'})
  }
  updateMenu() {
    const {world}=this.game
    const ended=world.winner>=0
    const time=t('{minutes}m {seconds}s',{minutes:Math.floor(world.time/60),seconds:Math.floor(world.time%60)})
    $('menu-caption').textContent=ended
      ? [t(world.winner===0?'Victory':'Defeat'),time,t('{count} enemy units defeated',{count:world.stats.kills[0]})].join(' · ')
      : t('Skirmish command')
    $('resume').textContent=t(ended?'View battlefield':'Resume battle')
    const summary=$('match-summary')
    summary.hidden=!ended
    if(ended) {
      const s=world.stats
      const rows=[
        ['',t('The Crown'),t('Iron Pact')],
        [t('Units trained'),s.trained[0],s.trained[1]],
        [t('Units defeated'),s.kills[0],s.kills[1]],
        [t('Buildings built'),s.built[0],s.built[1]],
        [t('Strategic sites'),s.captured[0],s.captured[1]],
        [t('Upgrades'),s.researched?.[0]??0,s.researched?.[1]??0]
      ]
      summary.innerHTML=rows.map(([label,a,b],i)=>i===0
        ? '<b>'+label+'</b><b class="crown-col">'+a+'</b><b class="pact-col">'+b+'</b>'
        : '<span>'+label+'</span><span class="crown-col">'+a+'</span><span class="pact-col">'+b+'</span>').join('')
    }
  }
  status(message='') {
    this.statusMessage=message
    $('menu-status').textContent=message?t(message):''
  }
  setTab(tab) {
    this.tab=tab
    for(const name of ['orders','construction','training','upgrades']) $('tab-'+name).ariaPressed=String(name===tab)
    if(tab!=='construction') this.game.cancelPlacement()
    this.update()
  }
  setMap(world) {
    this.updateMapName()
    this.pings.length=0
    const bg=this.mapBackground.getContext('2d'), {width,height}=this.mapBackground
    bg.fillStyle='#65744b';bg.fillRect(0,0,width,height)
    for(let y=0;y<height;y+=3) for(let x=0;x<width;x+=3) {
      const wx=(x/width-.5)*SIZE,wz=(y/height-.5)*SIZE,h=world.map.height(wx,wz)
      bg.fillStyle=h>12?'#818269':h>4?'#737d51':'#68734a'
      bg.fillRect(x,y,3,3)
    }
    for(const t of world.map.trees) {
      bg.fillStyle=t.shade>.5?'#445b3b':'#526747'
      bg.fillRect((t.x+HALF)/SIZE*width,(t.z+HALF)/SIZE*height,2,2)
    }
    bg.beginPath()
    for(let z=-HALF;z<=HALF;z+=2) {
      const x=(world.map.river(z)+HALF)/SIZE*width,y=(z+HALF)/SIZE*height
      if(z===-HALF) bg.moveTo(x,y);else bg.lineTo(x,y)
    }
    bg.strokeStyle='#567f82';bg.lineWidth=width/512*19;bg.stroke()
    for(const b of world.map.bridges) {
      const x=(world.map.river(b)+HALF)/SIZE*width,y=(b+HALF)/SIZE*height
      bg.fillStyle='#a38d63';bg.fillRect(x-7,y-1,14,2)
    }
    this.lastActions=this.lastSelection=''
  }
  updateMapName() {
    const {seed}=this.game.world.map
    $('map-name').textContent=t(seed===481516?mapNames[0]:mapNames[1+seed%(mapNames.length-1)])
  }
  ping(x,z) {
    this.pings.push({x,z,born:performance.now()})
    if(this.pings.length>6) this.pings.shift()
  }
  update() {
    const g=this.game,w=g.world,u=w.u,f=w.factions[0],b=w.buildings.get(g.building),ids=g.selectedIDs()
    for(let i=0;i<4;i++) {
      $(RESOURCES[i]).textContent=Math.floor(f.resources[i])
      const rate=f.income?.[i]??0
      $(RESOURCES[i]+'-rate').textContent=rate>0?'+'+rate.toFixed(1)+'/s':''
    }
    $('population').textContent=f.pop+' / '+Math.min(f.capacity,w.limit)
    $('population').title=t('{count} queued',{count:f.queued})
    $('clock').textContent=timeLabel(w.time)
    const speedBtn=$('speed')
    speedBtn.textContent=g.speed+'×'
    speedBtn.classList.toggle('boosted',g.speed>1)
    $('pause').innerHTML=icon(g.paused?'play':'pause')
    const pauseLabel=t(g.paused?'Resume simulation':'Pause simulation')
    $('pause').ariaLabel=pauseLabel
    $('pause').title=pauseLabel+' (P)'

    const idleCount=w.settings.sandbox?0:g.idleWorkerIDs().length
    const idleBtn=$('idle-workers')
    idleBtn.hidden=idleCount===0
    if(idleCount>0) {
      idleBtn.textContent='⚒ '+t(idleCount===1?'{count} idle villager':'{count} idle villagers',{count:idleCount})
      idleBtn.title=t('Select idle villager (.)')
    }

    const context=[]
    if(g.mode) context.push('<b>'+t({march:'Attack Move',move:'Move',retreat:'Retreat'}[g.mode])+'</b> · '+t('Click a destination.')+' '+t('Right-click to cancel.'))
    if(g.buildType) {
      const def=BUILDINGS[g.buildType]
      const hint=g.buildType==='wall'?'Drag to build a wall.':g.buildType==='gate'?'Click to place. R rotates the gate.':'Click to place.'
      const wallSummary=g.buildType==='wall'&&g.wallPreviewCount>1?' · '+g.wallPreviewCount+'× ('+countsLabel(def.cost.map(v=>v*g.wallPreviewCount))+')':''
      context.push('<b>'+t(def.name)+'</b>'+wallSummary+' · '+t(hint)+' '+t('Right-click to cancel.'))
    }
    const shortcuts=[[['LMB'],'Select / drag'],[['RMB'],'Issue order'],[['WASD'],'Pan'],[['Q','E'],'Rotate']]
    const help=context.join('')||shortcuts.map(([keys,label])=>{
      const markup=keys.map(key=>'<kbd>'+t(key)+'</kbd>').join(' ')
      return '<span>'+markup+' '+t(label)+'</span>'
    }).join('')
    if($('command-help').innerHTML!==help) $('command-help').innerHTML=help

    let actions=''
    if(this.tab==='orders') {
      const options=[['move','move','Move','M'],['march','swords','Attack Move','A'],['hold','hold','Hold','H'],
        ['retreat','retreat','Retreat','R'],['build','build','Build','B']]
      actions=options.map(([key,symbol,label,short])=>'<button class="action'+(g.mode===key?' active':'')+
        '" data-order="'+key+'" title="'+t(label)+' ('+short+')"><kbd>'+short+'</kbd>'+icon(symbol)+'<span>'+t(label)+'</span></button>').join('')
    } else if(this.tab==='construction') {
      actions=Object.entries(BUILDINGS).filter(([key])=>key!=='keep').map(([key,d])=>
        '<button class="action'+(g.buildType===key?' active':'')+'" data-build="'+key+'" title="'+t(d.name)+' · '+fullCost(d.cost)+
        ' · '+seconds(d.time)+'"'+(!w.canPay(0,d.cost)||f.workers===0?' disabled':'')+'><span class="glyph">'+d.key+
        '</span><span>'+t(d.name)+'</span><small>'+countsLabel(d.cost)+'</small></button>').join('')
    } else if(this.tab==='training') {
      actions=UNITS.map((d,i)=>{
        const trainer=g.trainer(i)
        const blocked=!trainer||!w.canPay(0,d.cost)||f.pop+f.queued>=Math.min(f.capacity,w.limit)||trainer.queue.length>=8
        const caption=trainer?countsLabel(d.cost):t(BUILDINGS[d.building].name)
        return '<button class="action" data-train="'+i+'" title="'+t(d.name)+' · '+fullCost(d.cost)+' · '+seconds(d.time)+'"'+(blocked?' disabled':'')+
          '><span class="glyph">'+emblems[i]+'</span><span>'+t(d.name)+'</span><small>'+caption+'</small></button>'
      }).join('')
    } else {
      actions=UPGRADES.map((tech,i)=>{
        const done=w.hasTech(0,i), active=f.research?.id===i
        const hasReq=w.hasBuilding(0,tech.building)
        const blocked=done||(!active&&(!!f.research||!hasReq||!w.canPay(0,tech.cost)))
        const caption=done?t('Researched'):active?seconds(f.research.left):hasReq?countsLabel(tech.cost):t(BUILDINGS[tech.building].name)
        const cls=done?' researched':active?' researching active':''
        const tip=t(tech.name)+' · '+t(tech.desc)+(done?'':' · '+fullCost(tech.cost)+' · '+seconds(tech.time))+(active?' · '+t('Click to cancel'):'')
        return '<button class="action'+cls+'" data-upgrade="'+i+'" title="'+tip+'"'+(blocked&&!active?' disabled':'')+'>'+
          (done?'<span class="badge">✓</span>':'')+'<span class="glyph">'+tech.glyph+'</span><span>'+t(tech.name)+'</span><small>'+caption+'</small></button>'
      }).join('')
    }
    if(this.lastActions!==actions) {
      this.lastActions=actions;$('actions').innerHTML=actions
      $('actions').className='actions '+this.tab
    }

    let details='',title=t('No selection'),glyph=icon('crest'),hp=0,buttons=''
    if(b) {
      title=t(BUILDINGS[b.type].name);glyph='<span class="glyph">'+BUILDINGS[b.type].key+'</span>'
      hp=b.hp/b.max
      details=b.progress<1?t('Construction · {percent}%',{percent:Math.floor(b.progress*100)}):healthLabel(b.hp,b.max)
      if(b.queue.length) {
        const q=b.queue[0]
        details+='<br>'+t('{count} queued',{count:b.queue.length})+' · '+t(UNITS[q.type].name)+' '+seconds(q.left)
      }
      if(b.side===0&&f.research&&UPGRADES[f.research.id].building===b.type) {
        details+='<br>'+t('Researching {name}',{name:t(UPGRADES[f.research.id].name)})+' · '+seconds(f.research.left)
      }
      if(b.rally) details+='<br>'+t('Rally point set')
      let garrisoned=0
      if(b.type==='wall') {
        for(let i=0;i<u.length;i++) if(u.alive[i]&&u.job[i]===b.id&&(u.mounted[i]||u.order[i]===O.deploy)) garrisoned++
        if(garrisoned) details+='<br>'+t('{count}/3 archers garrisoned',{count:garrisoned})
      }
      if(b.side===0) {
        const btnList=[]
        if(b.queue.length) btnList.push('<button class="cancel-training" type="button" title="'+t('Cancel the last queued unit')+'">'+t('Cancel last')+'</button>')
        if(f.research&&UPGRADES[f.research.id].building===b.type) btnList.push('<button class="sel-btn" type="button" data-sel-action="cancelResearch">'+t('Cancel research')+'</button>')
        if(b.progress<1||b.hp<b.max) btnList.push('<button class="sel-btn" type="button" data-sel-action="repair" title="'+t('Send villager to build or repair')+'">'+t('Repair')+'</button>')
        if(garrisoned) btnList.push('<button class="sel-btn" type="button" data-sel-action="ungarrison">'+t('Ungarrison')+'</button>')
        if(b.type!=='keep') btnList.push('<button class="sel-btn danger" type="button" data-sel-action="demolish" title="'+t('Demolish structure')+'">'+t('Demolish')+'</button>')
        if(btnList.length) buttons='<div class="sel-actions">'+btnList.join('')+'</div>'
      }
    } else if(ids.length) {
      const tally=Array.from({length:6},()=>0)
      let health=0
      for(const id of ids) {tally[u.type[id]]++;health+=u.hp[id]/UNITS[u.type[id]].hp}
      const different=tally.filter(Boolean).length
      const singleType=tally.indexOf(ids.length)
      title=different===1?t(UNITS[singleType].name)+(ids.length>1?' ×'+ids.length:''):t('{count} units selected',{count:ids.length})
      glyph=different===1?'<span class="glyph">'+emblems[singleType]+'</span>':icon('swords')
      hp=health/ids.length
      if(different===1) {
        const st=w.unitStats(0,singleType)
        const statLine=t('ATK {damage} · ARM {armor} · RNG {range}',{damage:st.damage,armor:st.armor,range:st.range})
        details=(ids.length===1?healthLabel(u.hp[ids[0]],UNITS[singleType].hp)+'<br>':'')+statLine
      } else {
        details='<span class="unit-chips">'+tally.map((count,i)=>count
          ? '<button type="button" class="unit-chip" data-filter-type="'+i+'" title="'+t('Click to filter · Shift+click to remove')+'">'+
            count+' '+t(count===1?UNITS[i].name:pluralNames[i])+'</button>'
          : '').filter(Boolean).join('')+'</span>'
      }
    } else if(g.node>=0) {
      const n=w.map.nodes[g.node]
      title=t(['Timber Grove','Stone Deposit','Food Patch','Gold Deposit'][n.type])
      glyph=icon(RESOURCES[n.type])
      const capText=n.strategic&&n.capture>0?' · '+Math.round(n.capture/11*100)+'%':''
      details=t(n.strategic?(n.owner===0?'Held by the Crown':n.owner===1?'Held by the Iron Pact':'Move troops nearby to capture'):'Right-click with villagers to gather')+capText
    } else details=t('Click or drag on the battlefield to select units.')

    const contents='<span class="selection-emblem">'+glyph+'</span><div style="flex:1;min-width:0"><h3>'+title+'</h3><p>'+details+
      '</p>'+(hp?'<div class="hpbar"><i style="width:'+Math.round(100*hp)+'%"></i></div>':'')+buttons+'</div>'
    if(contents!==this.lastSelection) {
      this.lastSelection=contents;$('selection-info').innerHTML=contents
    }
    $('group-tag').textContent=g.groupLabel?t('GROUP {count}',{count:g.groupLabel}):ids.length?t('{count} SELECTED',{count:ids.length}):'—'
    $('field-label').innerHTML='<span>◆</span> '+t(w.settings.sandbox?'PERFORMANCE FIELD':g.view.focus.x<-44?'CROWN TERRITORY':g.view.focus.x>55?'IRON PACT TERRITORY':'THE RIVER MARCH')
    this.drawMap()
  }
  drawMap() {
    const {ctx,game:g}=this,w=g.world,u=w.u, {width,height}=this.minimap
    const xPos=x=>(x+HALF)/SIZE*width,yPos=z=>(z+HALF)/SIZE*height
    ctx.drawImage(this.mapBackground,0,0)
    if(!w.settings.sandbox) {
      const grid=w.fog[0]
      for(let y=0;y<128;y++) {
        for(let x=0;x<128;) {
          const state=grid[x+y*128], start=x
          while(x<128&&grid[x+y*128]===state) x++
          if(state===2) continue
          ctx.fillStyle=state===1?'#171c1866':'#171c18ae'
          ctx.fillRect(start/128*width,y/128*height,(x-start)/128*width,height/128+.2)
        }
      }
    }
    for(const n of w.map.nodes) {
      if(!w.settings.sandbox&&!w.explored(0,n.x,n.z)) continue
      ctx.fillStyle=n.owner===0?'#8eb9dc':n.owner===1?'#e6896c':'#d7b474'
      ctx.fillRect(xPos(n.x)-1.5,yPos(n.z)-1.5,n.strategic?4:3,n.strategic?4:3)
    }
    for(const b of w.buildings.values()) {
      if(b.side&&!w.visible(0,b.x,b.z)) continue
      const size=b.type==='keep'?6:2
      ctx.fillStyle=b.side?'#ca725c':'#8cb9da'
      ctx.fillRect(xPos(b.x)-size*.5,yPos(b.z)-size*.5,size,size)
    }
    for(let i=0;i<u.length;i++) {
      if(!u.alive[i]||u.side[i]&&!w.visible(0,u.x[i],u.z[i])) continue
      ctx.fillStyle=u.side[i]?'#f1886d':g.selected.has(u.handle(i))?'#f4df9a':'#9acae9'
      ctx.fillRect(xPos(u.x[i]),yPos(u.z[i]),1.4,1.4)
    }
    const now=performance.now()
    this.pings=this.pings.filter(p=>now-p.born<4000)
    for(const p of this.pings) {
      const age=(now-p.born)/4000, radius=3+((age*3)%1)*11
      ctx.beginPath()
      ctx.arc(xPos(p.x),yPos(p.z),radius,0,Math.PI*2)
      ctx.strokeStyle='rgba(238,112,86,'+(1-(age*3)%1).toFixed(2)+')'
      ctx.lineWidth=1.5;ctx.stroke()
    }
    const view=g.view
    ctx.beginPath()
    for(const [i,uv] of [[0,[0,0]],[1,[view.width,0]],[2,[view.width,view.height]],[3,[0,view.height]]]) {
      const p=view.pick(...uv)
      if(i===0)ctx.moveTo(xPos(p.x),yPos(p.z))
      else ctx.lineTo(xPos(p.x),yPos(p.z))
    }
    ctx.closePath();ctx.strokeStyle='#e7d5a0';ctx.lineWidth=1;ctx.stroke()
  }
  noticeText(message,values) {
    const translated={...values}
    if(translated.name) translated.name=t(translated.name)
    return t(message,translated)
  }
  notice(message,values={}) {
    const list=$('notices'),div=document.createElement('div')
    div.message=message;div.values=values
    const isAlert=values.x!==undefined&&values.z!==undefined
    div.className=isAlert?'notice alert':'notice'
    div.textContent=this.noticeText(message,values)
    if(isAlert) div.onclick=()=>this.game.view.setFocus(values.x,values.z)
    list.append(div)
    while(list.children.length>3) list.firstChild.remove()
    setTimeout(()=>div.remove(),4200)
  }
}
