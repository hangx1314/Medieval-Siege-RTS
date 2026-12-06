import { HALF, SIZE, clamp } from './config.js'

const CELL=4, W=SIZE/CELL, AREA=W*W
export class Navigation {
  constructor(map) {
    this.map=map
    this.water=new Uint8Array(AREA)
    this.blocks=[new Uint16Array(AREA),new Uint16Array(AREA)]
    this.dist=new Int32Array(AREA)
    this.parent=new Int32Array(AREA)
    this.open=new Int32Array(AREA)
    this.rank=new Int32Array(AREA)
    this.queue=new Int32Array(AREA)
    this.flows=new Map()
    this.version=0
    for(let i=0;i<AREA;i++) this.water[i]=map.flooded(this.x(i),this.z(i))
  }
  x(i) { return i%W*CELL-HALF+2 }
  z(i) { return (i/W|0)*CELL-HALF+2 }
  cell(x,z) {
    return clamp(Math.floor((x+HALF)/CELL),0,W-1)+W*clamp(Math.floor((z+HALF)/CELL),0,W-1)
  }
  pass(i,side) { return !this.water[i] && !this.blocks[side][i] }
  change(b,delta) {
    const r=b.size/2
    const first=this.cell(b.x-r+.01,b.z-r+.01), last=this.cell(b.x+r-.01,b.z+r-.01)
    for(let z=first/W|0;z<=(last/W|0);z++) for(let x=first%W;x<=last%W;x++) {
      for(let side=0;side<2;side++) if(b.type!=='gate'||side!==b.side) this.blocks[side][z*W+x]+=delta
    }
    this.version++
    this.flows.clear()
  }
  nearest(x,z,side) {
    const goal=this.cell(x,z)
    if(this.pass(goal,side)) return goal
    let best=-1, min=Infinity
    const cx=goal%W, cz=goal/W|0
    for(let dz=-6;dz<=6;dz++) for(let dx=-6;dx<=6;dx++) {
      const nx=cx+dx,nz=cz+dz, next=nx+nz*W
      if(nx<0||nx>=W||nz<0||nz>=W||!this.pass(next,side)) continue
      const d=(this.x(next)-x)**2+(this.z(next)-z)**2
      if(d<min) { min=d; best=next }
    }
    return best
  }
  neighbors(cell,side,visit,diagonal=false) {
    const x=cell%W, z=cell/W|0
    for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) {
      if(!(dx||dz)||(!diagonal&&dx&&dz)||x+dx<0||x+dx>=W||z+dz<0||z+dz>=W) continue
      const next=cell+dx+dz*W
      if(!this.pass(next,side)) continue
      if(dx&&dz&&(!this.pass(cell+dx,side)||!this.pass(cell+dz*W,side))) continue
      visit(next,dx&&dz?14:10)
    }
  }
  visible(x,z,gx,gz,side) {
    const steps=Math.ceil(Math.hypot(gx-x,gz-z)/1.6)
    let last=this.cell(x,z)
    for(let s=1;s<=steps;s++) {
      const cell=this.cell(x+(gx-x)*s/steps,z+(gz-z)*s/steps)
      if(!this.pass(cell,side)) return false
      if(cell%W!==last%W&&(cell/W|0)!==(last/W|0)
        &&(!this.pass(cell%W+W*(last/W|0),side)||!this.pass(last%W+W*(cell/W|0),side))) return false
      last=cell
    }
    return true
  }
  route(start,goal,side) {
    if(start===goal||goal<0) return []
    const {dist,parent,open,rank}=this
    dist.fill(2147483647); parent.fill(-1); rank.fill(-1)
    const gx=goal%W,gz=goal/W|0
    const heuristic=i=>{
      const dx=Math.abs((i%W)-gx), dz=Math.abs((i/W|0)-gz)
      return 10*(dx+dz)-6*Math.min(dx,dz)
    }
    const score=i=>dist[i]+heuristic(i)
    const set=(index,i)=>{open[index]=i;rank[i]=index}
    let count=1, closest=start
    dist[start]=0;set(0,start)
    while(count) {
      const current=open[0], last=open[--count]
      rank[current]=-1
      if(count) {
        let index=0
        for(let child=1;child<count;child=index*2+1) {
          if(child+1<count&&score(open[child+1])<score(open[child])) child++
          if(score(last)<=score(open[child])) break
          set(index,open[child]);index=child
        }
        set(index,last)
      }
      if(heuristic(current)<heuristic(closest)) closest=current
      if(current===goal) break
      this.neighbors(current,side,(next,cost)=>{
        if(dist[current]+cost>=dist[next]) return
        dist[next]=dist[current]+cost;parent[next]=current
        let index=rank[next]<0?count++:rank[next]
        for(let p=(index-1)>>1;index>0&&score(next)<score(open[p]);p=(index-1)>>1) {
          set(index,open[p]);index=p
        }
        set(index,next)
      },true)
    }
    const path=[]
    for(let at=closest;at!==start&&at>=0;at=parent[at]) path.push(at)
    return path.reverse()
  }
  flow(goal,side) {
    if(goal<0) return null
    const key=goal+side*AREA
    const cached=this.flows.get(key)
    if(cached) return cached
    const field=new Int16Array(AREA).fill(-1)
    let cursor=0,count=1
    this.queue[0]=goal; field[goal]=0
    while(cursor<count) {
      const cell=this.queue[cursor++]
      this.neighbors(cell,side,next=>{
        if(field[next]>=0) return
        field[next]=field[cell]+1
        this.queue[count++]=next
      })
    }
    if(this.flows.size>=16) this.flows.delete(this.flows.keys().next().value)
    this.flows.set(key,field)
    return field
  }
  down(cell,side,field) {
    let best=cell, score=field[cell]<0?Infinity:field[cell]
    this.neighbors(cell,side,(next,cost)=>{
      const value=field[next]+(cost===14?.13:0)
      if(field[next]>=0 && value<score) { best=next; score=value }
    },true)
    return best
  }
}

