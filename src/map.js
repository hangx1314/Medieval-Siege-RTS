import { SIZE, clamp } from './config.js'

export function rng(seed) {
  let state = seed >>> 0
  return () => {
    state += 0x6D2B79F5
    let value = Math.imul(state ^ state >>> 15, 1 | state)
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value)
    return ((value ^ value >>> 14) >>> 0) / 4294967296
  }
}

export function createMap(seed) {
  const random = rng(seed)
  const wave = random() * 6.28
  const river = z => 2 + Math.sin(z / 70 + wave) * 23 + Math.sin(z / 39) * 7
  const bridges = [-100, 42, 153]
  const bases = [{ x:-91, z:42 }, { x:101, z:42 }]
  const bridgeAt = z => bridges.some(crossing => Math.abs(z - crossing) < 6)
  const flooded = (x,z) => Math.abs(x - river(z)) < 12 && !bridgeAt(z)
  const terrain = (x,z) => {
    const ripples = 1.9 * Math.sin(x / 17 + z / 49) + 1.7 * Math.cos(z / 23) + .7 * Math.sin((z-x)/8)
    const bank = clamp((Math.abs(x-river(z))-8)/15, 0, 1)
    const edge = Math.max(0, Math.abs(x)-172, Math.abs(z)-172)
    return -2.4 * (1-bank) + (3.3 + ripples * .65 + edge*.19) * bank
  }
  const height = (x,z) => bridgeAt(z) && Math.abs(x-river(z)) < 17 ? 2.5 : terrain(x,z)
  const nodes = []
  function add(type,x,z,strategic=false) {
    nodes.push({ id:nodes.length, type, x,z, strategic, owner:-1, capture:0, contender:-1 })
  }
  for (const {x,z} of bases) {
    const direction = Math.sign(x)
    add(0,x + 30*direction,z-24)
    add(1,x + 21*direction,z+34)
    add(2,x - 20*direction,z+30)
    add(3,x - 20*direction,z-35)
  }
  for (const [type,z,side] of [[3,-68,-1],[1,-71,1],[3,111,1],[1,106,-1],[0,-155,-1],[2,-136,1],[0,173,1],[2,162,-1]]) {
    add(type, river(z) + side*(41+random()*18), z, true)
  }
  const trees = []
  for (let i=0;i<1500;i++) {
    const x = (random()-.5)*(SIZE-7)
    const z = (random()-.5)*(SIZE-7)
    const timber = nodes.some(n => n.type===0 && Math.hypot(n.x-x,n.z-z)<22)
    const woods = Math.sin(x/25+wave)*Math.cos(z/28)+.45*Math.cos(z/14+x/21)
    if (!flooded(x,z) && Math.abs(x-river(z))>20 && (timber || woods>.29)
      && !bases.some(b => Math.hypot(x-b.x,z-b.z)<28) && !nodes.some(n=>n.type!==0 && Math.hypot(x-n.x,z-n.z)<10)) {
      trees.push({x,z, height:2.9+random()*6, turn:random()*6.28, shade:random()})
    }
  }
  return { seed, river, bridges, bridgeAt, flooded, bases, terrain, height, nodes, trees }
}

