import * as T from 'three'

export const box = new T.BoxGeometry(1,1,1)
export const cylinder = new T.CylinderGeometry(.5,.5,1,8)
export const cone = new T.ConeGeometry(.5,1,7)
export const rock = new T.IcosahedronGeometry(.58,0)
export const sphere = new T.IcosahedronGeometry(.5,1)
const roof = new T.CylinderGeometry(0,.71,1,4,1).rotateY(Math.PI/4)
const gableProfile = new T.Shape()
gableProfile.moveTo(-.5,-.5);gableProfile.lineTo(.5,-.5);gableProfile.lineTo(0,.5);gableProfile.closePath()
const gable = new T.ExtrudeGeometry(gableProfile,{depth:1,bevelEnabled:false}).translate(0,0,-.5)
const materials = new Map()
const materialsFor = color => {
  if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.91,flatShading:true}))
  return materials.get(color)
}
const stone=0xa69f89, trim=0xd1c2a1, dark=0x4b4438, wood=0x694d34, iron=0x333836

export function structure(type,team) {
  const group=new T.Group()
  function part(geo,color,x,y,z,sx,sy,sz,ry=0,rx=0) {
    const m=new T.Mesh(geo,materialsFor(color))
    m.position.set(x,y,z)
    m.scale.set(sx,sy,sz)
    m.rotation.set(rx,ry,0)
    m.castShadow=m.receiveShadow=true
    group.add(m)
    return m
  }
  const b=(color,x,y,z,sx,sy,sz)=>part(box,color,x,y,z,sx,sy,sz)
  const pole=(x,y,z,h)=>part(cylinder,wood,x,y+h/2,z,.16,h,.16)
  const flag=(x,y,z,scale=1)=>{
    pole(x,y,z,3.4*scale)
    b(team,x+.75*scale,y+2.5*scale,z,1.5*scale,1.25*scale,.09)
    b(trim,x+.75*scale,y+2.5*scale,z+.055,.18*scale,.64*scale,.035)
  }
  function battlements(x,y,z,w,d) {
    for(const side of [-1,1]) {
      for(let vx=-w/2+.5;vx<w/2;vx+=1.4) b(trim,x+vx,y,z+side*d/2,.69,.77,.6)
      for(let vz=-d/2+1;vz<d/2-.7;vz+=1.4) b(trim,x+side*w/2,y,z+vz,.6,.77,.71)
    }
  }
  function masonry(x,z,w,d,h) {
    b(stone,x,h*.5,z,w,h,d)
    b(trim,x,.51,z,w+.5,.7,d+.5)
    b(trim,x,h-.22,z,w+.45,.43,d+.45)
    for(let y=1.4;y<h-1;y+=1.15) b(y%2>1?0x9b9482:0xb1a793,x-w*.28+(y%2)*.4,y,z+d/2+.035,1.5,.26,.07)
  }
  function tower(x,z,w,h,capped) {
    masonry(x,z,w,w,h)
    for(const face of [-1,1]) {
      b(dark,x,h*.67,z+face*(w/2+.04),.29,1.19,.10)
      b(dark,x+face*(w/2+.04),h*.67,z,.10,1.19,.29)
    }
    if(capped) part(roof,team,x,h+w*.47,z,w*1.2,w*.94,w*1.2,0)
    else battlements(x,h+.23,z,w,w)
  }
  function cottage(x,z,w,d,h,color=team) {
    b(stone,x,.48,z,w+.45,.9,d+.35)
    b(0xccb18a,x,h/2+.35,z,w,h,d)
    for (const side of [-1,1]) {
      for (const beam of [-1,0,1]) b(wood,x+beam*w*.46,h/2+.35,z+side*d*.503,.22,h,.15)
      b(wood,x,h+.25,z+side*d*.505,w,.23,.17)
      b(wood,x+side*w*.502,h+.25,z,.17,.23,d)
    }
    part(gable,color,x,h+1.42,z,w+.9,2.7,d+1.3)
    b(wood,x,.96,z+d*.506,.94,1.55,.2)
    for(const side of [-1,1]) b(dark,x+side*w*.31,h*.64,z+d*.519,.61,.68,.09)
    b(stone,x+w*.28,h+2.05,z-d*.16,.56,1.9,.65)
  }
  switch(type) {
    case 'keep':
      masonry(0,0,11,10,7)
      battlements(0,7.18,0,11,10)
      masonry(0,-.6,6.8,6.4,11.7)
      part(roof,team,0,14.25,-.6,7.4,5.25,7.2)
      for(const x of [-5.55,5.55]) for(const z of [-4.7,4.7]) tower(x,z,3.45,z<0?9.5:8.15,z<0)
      b(dark,0,1.59,5.07,2.65,3.15,.16)
      part(cylinder,wood,0,2.9,5.2,2.65,.16,2.65,0,Math.PI/2)
      b(wood,0,1.35,5.23,2.21,2.65,.17)
      b(iron,0,1.75,5.33,2.24,.13,.09)
      b(trim,0,.16,6.12,3,.31,2.2)
      flag(0,16.75,-.62,1.24)
      for(const x of [-3.3,3.3]) {
        b(team,x,5.1,5.12,1.14,2.85,.12)
        b(trim,x,5.45,5.2,.19,1.31,.05)
      }
      break
    case 'wall':
      masonry(0,0,5,2.65,3.65)
      battlements(0,3.88,0,5,2.65)
      break
    case 'gate':
      for(const x of [-1.87,1.87]) tower(x,0,1.72,5.28,false)
      b(wood,0,4.12,0,3.87,1.55,2.16)
      group.userData.door=b(wood,0,1.6,-.24,2.02,3.18,.38)
      flag(-1.8,5.6,0,.57)
      break
    case 'tower':
      tower(0,0,4.6,8,false)
      part(roof,team,0,10,0,5.4,3.3,5.4)
      flag(0,11.55,0,.65)
      break
    case 'farm':
      b(0x7f5732,0,.13,0,8.5,.23,8)
      for(let i=-3;i<=3;i++) {
        b(i%2===0?0xc5a051:0xb99043,i*1.12,.33,0,.63,.31,6.9)
        for(let j=-3;j<=3;j++) part(cone,0xd1b45f,i*1.12,.63,j*.95,.55,.79,.55)
      }
      for(const x of [-4.1,4.1]) for(let z=-3.8;z<=4;z+=1.55) b(wood,x,.5,z,.2,.95,.2)
      break
    case 'lumber':
      cottage(-1.3,-.7,4.5,4.4,2.7,0x846348)
      for(let i=0;i<6;i++) part(cylinder,0x996944,1+i%3*.61,.46+(i/3|0)*.48,2.4,.6,3,.6,0,Math.PI/2)
      break
    case 'quarry':
    case 'mine':
      cottage(-1.35,-.7,4.6,4.5,2.5,0x6c6854)
      for(let i=0;i<5;i++) part(rock,type==='mine'?0xb79a4c:0x94968c,1.7+Math.sin(i*3)*1.5,.56,2+Math.cos(i*3)*1.1,1.8,1.2,1.38,i)
      break
    case 'outpost':
      for(const x of [-1.48,1.48]) for(const z of [-1.48,1.48]) pole(x,0,z,4.9)
      b(wood,0,3.82,0,3.9,.55,3.9)
      part(roof,team,0,5.55,0,4.5,2.55,4.5)
      flag(0,6.8,0,.65)
      break
    default: {
      const w=type==='house'?5.6:8.2
      cottage(0,0,w,type==='house'?5.7:7.2,type==='house'?3.35:3.65)
      if(type!=='house') flag(-w*.42,0,w*.55,.88)
      if(type==='barracks') {
        b(wood,-3,1.05,3.9,1.75,1.7,.43)
        for(let i=0;i<4;i++) pole(-3.69+i*.42,0,4.15,3.2)
      }
      if(type==='range') for(const x of [-3.1,3.1]) {
        pole(x,0,4.26,1.6)
        part(cylinder,trim,x,1.38,4.38,.95,.21,.95,0,Math.PI/2)
        part(cylinder,team,x,1.38,4.51,.46,.10,.46,0,Math.PI/2)
      }
      if(type==='stable') b(wood,2.63,.4,4.42,2.3,.76,1.65)
      if(type==='workshop') part(cylinder,wood,2.9,.88,4,.25,.36,1.74,0,Math.PI/2).scale.x=1.74
    }
  }
  const door=group.userData.door
  const parts=group.children.filter(mesh=>mesh!==door)
  const geometry=merge(parts.map(mesh=>{
    mesh.updateMatrix()
    return {geometry:mesh.geometry,matrix:mesh.matrix,color:mesh.material.color}
  }))
  const shell=new T.Mesh(geometry,bakedMaterial)
  shell.castShadow=shell.receiveShadow=true
  shell.userData.disposeGeometry=true
  group.remove(...parts);group.add(shell)
  return group
}

const bakedMaterial=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.91})
function merge(parts) {
  const positions=[],normals=[],colors=[]
  const point=new T.Vector3(),normal=new T.Vector3(),normalMatrix=new T.Matrix3()
  for(const part of parts) {
    const {position,normal:attr}=part.geometry.attributes, index=part.geometry.index
    const count=index?.count??position.count
    normalMatrix.getNormalMatrix(part.matrix)
    for(let i=0;i<count;i++) {
      const id=index?index.getX(i):i
      point.fromBufferAttribute(position,id).applyMatrix4(part.matrix)
      normal.fromBufferAttribute(attr,id).applyNormalMatrix(normalMatrix)
      positions.push(point.x,point.y,point.z)
      normals.push(normal.x,normal.y,normal.z)
      colors.push(part.color.r,part.color.g,part.color.b)
    }
  }
  const result=new T.BufferGeometry()
  result.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  result.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  result.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return result
}

const kit=[
  {color:0x393633,geo:box,pos:[-.24,.47,0],size:[.32,.93,.35],anim:'legL'},
  {color:0x393633,geo:box,pos:[.24,.47,0],size:[.32,.93,.35],anim:'legR'},
  {color:'team',geo:box,pos:[0,1.24,0],size:[.87,.91,.51]},
  {color:0xbbb8a8,geo:sphere,pos:[0,2.02,0],size:[.61,.65,.62]},
  {color:0xd8ad83,geo:box,pos:[0,1.9,.24],size:[.37,.27,.17]},
  {color:0x785a3e,geo:box,pos:[-.56,1.27,.05],size:[.25,.69,.28],anim:'left'},
  {color:0x785a3e,geo:box,pos:[.56,1.27,.05],size:[.25,.69,.28],anim:'right'}
]
const weapon=(geo,color,pos,size,anim='right')=>({geo,color,pos,size,anim})
export const unitKits=[
  [...kit,weapon(box,0x715539,[.62,1.5,.41],[.1,1.08,.1]),weapon(box,0xaaa99b,[.62,2.05,.41],[.51,.16,.2])],
  [...kit,weapon(box,0xd8dacf,[.63,1.55,.5],[.14,1.48,.13]),weapon(box,'team',[-.52,1.23,.34],[.52,.77,.15],'left')],
  [...kit,weapon(box,0x775334,[.61,1.8,.55],[.09,3.3,.09]),weapon(cone,0xdadbd4,[.61,3.57,.55],[.26,.48,.26])],
  [...kit,
    weapon(box,0xb78e53,[-.63,1.54,.57],[.12,.66,.15],'left'),
    {...weapon(box,0xb78e53,[-.63,2,.45],[.12,.47,.15],'left'),rx:-.49},
    {...weapon(box,0xb78e53,[-.63,1.08,.45],[.12,.47,.15],'left'),rx:.49},
    weapon(box,0xd5b47e,[-.63,1.54,.3],[.031,1.28,.035],'left'),
    weapon(box,0xeee2b9,[.55,1.54,.57],[.09,.07,1.42])],
  [...kit.map(p=>({...p,pos:[p.pos[0],p.pos[1]+1.55,p.pos[2]-.25]})),
    weapon(sphere,0x775542,[0,1.21,.03],[1.28,1.55,2.65],''),
    weapon(box,0x775542,[0,1.56,1.12],[.58,1.43,.53],''),
    weapon(box,0x775542,[0,2.29,1.38],[.52,.59,.94],''),
    weapon(cone,0x665039,[.16,2.67,1.22],[.19,.39,.23],''),
    weapon(cone,0x665039,[-.16,2.67,1.22],[.19,.39,.23],''),
    {...weapon(box,0x594333,[0,1.15,-1.37],[.22,.8,.22],''),rx:.49},
    ...[-1,1].flatMap(x=>[-1,1].map(z=>weapon(box,0x594333,[x*.37,.48,z*.66],[.24,1,.28],x*z<0?'legL':'legR'))),
    weapon(box,0xe0dccc,[.63,3.45,.45],[.14,1.6,.12])],
  [weapon(box,0x916840,[0,.68,0],[2.5,.48,3.42],''),weapon(box,'team',[0,1.13,-.95],[2.11,.82,.45],''),
    ...[-1,1].flatMap(x=>[-1,1].map(z=>({geo:cylinder,color:0x594430,pos:[x*1.27,.59,z*1.16],size:[1.07,.33,1.07],rz:Math.PI/2}))),
    {geo:box,color:0xa87c48,pos:[0,1.58,.24],size:[.25,.3,2.87],rx:-.43,anim:'right'},
    weapon(rock,0xbcb4a0,[0,2.15,-.88],[.73,.73,.73],'right')]
]
const lowHead=new T.IcosahedronGeometry(.53,0)
const transform=new T.Object3D()
const lowShade=new T.Color(0xffffff)
export const distantBodies=unitKits.map((kit,type)=>{
  const subset=type===5?kit.filter((part,i)=>i!==7):
    type===4?kit.filter((part,i)=>i===2||i===3||i===7||i===9||i>=13):
    kit.filter((part,i)=>[0,1,2,3,7].includes(i))
  return merge(subset.map(p=>{
    transform.position.set(...p.pos);transform.scale.set(...p.size)
    transform.rotation.set(p.rx??0,0,p.rz??0);transform.updateMatrix()
    return {geometry:p.geo===sphere?lowHead:p.geo,matrix:transform.matrix,color:lowShade}
  }))
})

