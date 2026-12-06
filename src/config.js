export const SIZE = 512
export const HALF = SIZE / 2
export const STEP = 0.05
export const MAX_UNITS = 5500
export const RESOURCES = ['wood', 'stone', 'food', 'gold']
export const FACTIONS = ['The Crown', 'Iron Pact']
export const COLORS = [0x467eb3, 0xba5344]
export const UNITS = [
  { name:'Villager', hp:55, armor:0, speed:8, range:2.8, damage:5, period:1.3, cost:[0,0,45,0], time:10, building:'keep' },
  { name:'Swordsman', hp:115, armor:3, speed:10, range:3.3, damage:19, period:1.05, cost:[0,0,55,15], time:12, building:'barracks' },
  { name:'Spearman', hp:95, armor:2, speed:9.5, range:4.3, damage:16, period:1.1, cost:[24,0,43,0], time:12, building:'barracks' },
  { name:'Archer', hp:72, armor:0, speed:9, range:26, damage:16, period:1.35, cost:[38,0,38,10], time:15, building:'range', shot:'arrow' },
  { name:'Cavalry', hp:185, armor:4, speed:16, range:4.1, damage:28, period:1.2, cost:[0,0,88,46], time:19, building:'stable' },
  { name:'Catapult', hp:155, armor:2, speed:6, range:39, damage:43, period:3.5, cost:[100,40,0,65], time:26, building:'workshop', shot:'stone' }
]
export const BUILDINGS = {
  keep:     { name:'Town Hall', size:15, hp:2850, pop:42, cost:[0,0,0,0], time:0, key:'♜' },
  house:    { name:'House', size:7, hp:320, pop:18, cost:[45,0,0,0], time:9, key:'⌂' },
  farm:     { name:'Farm', size:9, hp:260, resource:2, cost:[40,0,0,0], time:8, key:'❋' },
  lumber:   { name:'Lumber Camp', size:8, hp:360, resource:0, cost:[30,0,0,0], time:10, key:'♣' },
  quarry:   { name:'Quarry', size:8, hp:385, resource:1, cost:[45,0,0,0], time:11, key:'◆' },
  mine:     { name:'Gold Mine', size:8, hp:385, resource:3, cost:[55,0,0,0], time:11, key:'✦' },
  barracks: { name:'Barracks', size:10, hp:560, cost:[100,25,0,0], time:14, key:'⚔' },
  range:    { name:'Archery Range', size:10, hp:500, cost:[105,0,0,25], time:15, key:'➶' },
  stable:   { name:'Stable', size:11, hp:510, cost:[130,0,0,30], time:17, key:'♞' },
  workshop: { name:'Siege Workshop', size:11, hp:580, cost:[125,65,0,35], time:20, key:'⚙' },
  wall:     { name:'Wall', size:5, hp:650, cost:[0,12,0,0], time:5, key:'▥' },
  gate:     { name:'Gate', size:5, hp:870, cost:[25,25,0,0], time:9, key:'▣' },
  tower:    { name:'Watchtower', size:6, hp:730, cost:[60,60,0,0], time:13, key:'♜' },
  outpost:  { name:'Outpost', size:7, hp:450, cost:[65,35,0,0], time:12, key:'⚑' }
}
export const ORDERS = { idle:0, move:1, march:2, attack:3, hold:4, retreat:5, gather:6, deploy:7, repair:8 }
export const UPGRADES = [
  { key:'wheelbarrow', name:'Wheelbarrow', cost:[75,0,60,0], time:18, building:'keep', glyph:'☸', desc:'+25% gather rate, +15% villager speed' },
  { key:'masonry', name:'Masonry', cost:[110,110,0,0], time:20, building:'keep', glyph:'⚒', desc:'+20% building HP, +35% build & repair speed' },
  { key:'blades', name:'Forged Blades', cost:[0,0,100,85], time:22, building:'barracks', glyph:'⚔', desc:'+20% melee attack damage' },
  { key:'armor', name:'Scale Armor', cost:[0,90,0,80], time:22, building:'barracks', glyph:'◈', desc:'+2 infantry & cavalry armor' },
  { key:'arrows', name:'Bodkin Arrows', cost:[110,0,0,90], time:24, building:'range', glyph:'➶', desc:'+20% arrow damage, +3 range' },
  { key:'siege', name:'Siege Engineers', cost:[130,95,0,110], time:28, building:'workshop', glyph:'⚙', desc:'+25% catapult siege damage, +4 range' }
]
export const PERSONAS = {
  balanced: { label:'Balanced', raid:1, defend:1, grow:1, cavalry:1 },
  aggressive: { label:'Aggressive', raid:1.35, defend:.78, grow:.86, cavalry:1.35 },
  defensive: { label:'Defensive', raid:.8, defend:1.55, grow:1, cavalry:.7 },
  economic: { label:'Economic', raid:.85, defend:.95, grow:1.55, cavalry:.9 }
}
export const LIMITS = { easy:128, normal:340, hard:650 }
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
export const distance2 = (x,z,a,b) => (x-a)**2 + (z-b)**2

