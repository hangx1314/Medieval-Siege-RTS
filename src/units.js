import { HALF, MAX_UNITS, SIZE, UNITS, distance2 } from './config.js'

const floats = ['x','z','px','pz','hp','angle','cooldown','gx','gz','strike','walk']
const bytes = ['alive','side','type','order','mounted']
const ints = ['target','building','job','group','generation','repath']
export const unitFields = [...floats,...bytes,...ints]
export class Units {
  constructor() {
    for (const k of floats) this[k] = new Float32Array(MAX_UNITS)
    for (const k of bytes) this[k] = new Uint8Array(MAX_UNITS)
    for (const k of ints) this[k] = new Int32Array(MAX_UNITS)
    this.free = []
    this.length = 0
  }
  spawn(side,type,x,z) {
    const id = this.free.length ? this.free.pop() : this.length < MAX_UNITS ? this.length++ : -1
    if (id < 0) return id
    for (const k of unitFields) if (k !== 'generation') this[k][id] = 0
    this.generation[id]++
    this.x[id] = this.px[id] = this.gx[id] = x
    this.z[id] = this.pz[id] = this.gz[id] = z
    this.alive[id] = 1
    this.side[id] = side
    this.type[id] = type
    this.hp[id] = UNITS[type].hp
    this.target[id] = this.building[id] = this.job[id] = this.group[id] = -1
    return id
  }
  remove(id) {
    if (!this.alive[id]) return
    this.alive[id] = 0
    this.free.push(id)
  }
  handle(id) { return this.generation[id] * MAX_UNITS + id }
  resolve(handle) {
    const id = handle % MAX_UNITS
    return id >= 0 && this.alive[id] && this.handle(id) === handle ? id : -1
  }
}

const CELL = 8
const WIDTH = SIZE / CELL
export class SpatialHash {
  constructor() {
    this.head = new Int32Array(WIDTH*WIDTH).fill(-1)
    this.next = new Int32Array(MAX_UNITS)
  }
  rebuild(units) {
    this.head.fill(-1)
    for (let i=0;i<units.length;i++) {
      if (!units.alive[i]) continue
      const cell = this.cell(units.x[i]) + WIDTH*this.cell(units.z[i])
      this.next[i] = this.head[cell]
      this.head[cell] = i
    }
  }
  cell(x) { return Math.min(WIDTH-1,Math.max(0,Math.floor((x+HALF)/CELL))) }
  visit(x,z,radius,callback) {
    const endX=this.cell(x+radius), endZ=this.cell(z+radius)
    const startX=this.cell(x-radius)
    for (let cz=this.cell(z-radius);cz<=endZ;cz++) for (let cx=startX;cx<=endX;cx++) {
      for (let i=this.head[cx+cz*WIDTH];i>=0;i=this.next[i]) if (callback(i) === false) return
    }
  }
  enemy(u,side,x,z,radius) {
    let target=-1, best=radius*radius
    this.visit(x,z,radius,i=>{
      if (u.alive[i] && u.side[i]!==side) {
        const d=distance2(x,z,u.x[i],u.z[i])
        if (d<best) { best=d; target=i }
      }
    })
    return target
  }
}

export function formation(ids, units, x, z, style, spacing=3.6) {
  if (!ids.length) return []
  const center = ids.reduce((sum,id)=>[sum[0]+units.x[id],sum[1]+units.z[id]],[0,0])
  const angle = Math.atan2(z-center[1]/ids.length,x-center[0]/ids.length)
  const frontX=Math.cos(angle), frontZ=Math.sin(angle)
  const columns = style==='line' ? Math.min(ids.length,30) : Math.ceil(Math.sqrt(ids.length)*(style==='column'?.55:1.35))
  const rows=Math.ceil(ids.length/columns)
  const ordered=[...ids].sort((a,b)=>{
    const rank = [4,0,0,2,1,3]
    return rank[units.type[a]]-rank[units.type[b]] ||
      (-units.x[a]*frontZ+units.z[a]*frontX)-(-units.x[b]*frontZ+units.z[b]*frontX)
  })
  return ordered.map((id,i)=>{
    const row=Math.floor(i/columns), count=Math.min(columns,ids.length-row*columns)
    const across=(i%columns-(count-1)/2)*spacing
    const forward=((rows-1)/2-row)*spacing
    return [id,x+frontX*forward-frontZ*across,z+frontZ*forward+frontX*across]
  })
}

