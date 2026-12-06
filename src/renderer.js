import * as T from 'three'
import { BUILDINGS, COLORS, HALF, MAX_UNITS, SIZE, UNITS, clamp } from './config.js'
import { rng } from './map.js'
import { box, cone, cylinder, distantBodies, rock, structure, unitKits } from './models.js'

const CHUNK=64, GRID=SIZE/CHUNK
const color=new T.Color(), matrix=new T.Matrix4()
const object=new T.Object3D()
const up=new T.Vector3(0,1,0), vector=new T.Vector3()
const clampMap=value=>clamp(value,-HALF+10,HALF-10)
const cell=(x,z)=>clamp((x+HALF)/CHUNK|0,0,GRID-1)+GRID*clamp((z+HALF)/CHUNK|0,0,GRID-1)
const standard=new T.MeshStandardMaterial({roughness:.9,flatShading:true})
const stoneMaterial=new T.MeshStandardMaterial({color:0x96917a,roughness:.95})
const woodMaterial=new T.MeshStandardMaterial({color:0x806346,roughness:.95})
const pointOn=(u,id,alpha)=>[u.px[id]+(u.x[id]-u.px[id])*alpha,u.pz[id]+(u.z[id]-u.pz[id])*alpha]
const ringGeometry=new T.RingGeometry(.89,1,32).rotateX(-Math.PI/2)
const thinRingGeometry=new T.RingGeometry(.988,1,64).rotateX(-Math.PI/2)
const barGeometry=new T.PlaneGeometry(1,1)
const ringMaterial=new T.MeshBasicMaterial({color:0xf3d384,transparent:true,opacity:.87,depthWrite:false})
const shadeGeometry=new T.CircleGeometry(.73,8).rotateX(-Math.PI/2)
const shadeMaterial=new T.MeshBasicMaterial({color:0x1d281a,transparent:true,opacity:.21,depthWrite:false})
const ghostGeometries=new Map()
function ghostGeometryFor(type) {
  if(!ghostGeometries.has(type)) {
    const group=structure(type,COLORS[0])
    const shell=group.children.find(c=>c.userData.disposeGeometry)||group.children[0]
    ghostGeometries.set(type,shell.geometry)
  }
  return ghostGeometries.get(type)
}
const fogCount=128
const grassColors=[0x6f7b49,0x76814b,0x73814a,0x77814d,0x6f7e4a,0x78834c,0x728049,0x76824f,0x6c7c4b]
const growColors=[0x4d6537,0x526d40,0x647c46,0x74804a,0x3e5835]

export class Battlefield {
  constructor(host) {
    this.gl=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
    this.gl.setPixelRatio(Math.min(devicePixelRatio,1.45))
    this.gl.shadowMap.enabled=true
    this.gl.shadowMap.type=T.PCFShadowMap
    this.gl.toneMapping=T.ACESFilmicToneMapping
    this.gl.toneMappingExposure=1.17
    host.append(this.gl.domElement)
    this.gl.domElement.setAttribute('aria-label','Interactive 3D battlefield')
    this.host=host
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,760)
    this.focus=new T.Vector3(-74,0,47)
    this.angle=.28
    this.span=129
    this.ray=new T.Raycaster()
    this.frustum=new T.Frustum()
    this.tmp=new T.Matrix4()
    this.marker=new T.Vector3()
    this.resize()
    new ResizeObserver(()=>this.resize()).observe(host)
  }
  reset(world,view) {
    if(this.scene) this.disposeScene()
    this.world=world
    this.scene=new T.Scene()
    this.scene.background=new T.Color(0x8d997a)
    this.scene.add(new T.HemisphereLight(0xffefd2,0x536045,2.08))
    this.sun=new T.DirectionalLight(0xffe1a8,2.5)
    const shadow=this.sun.shadow
    this.sun.castShadow=true
    shadow.mapSize.set(1536,1536)
    shadow.camera.left=shadow.camera.bottom=-111
    shadow.camera.right=shadow.camera.top=111
    shadow.camera.near=5;shadow.camera.far=340
    shadow.bias=-.00036;shadow.normalBias=.36
    this.scene.add(this.sun,this.sun.target)
    this.focus.set(view?.x??-63,0,view?.z??50)
    this.angle=view?.angle??.34;this.span=view?.span??116
    this.buildings=new Map()
    this.chunks=Array.from({length:GRID*GRID},(_,i)=>{
      const x=i%GRID*CHUNK-HALF,z=(i/GRID|0)*CHUNK-HALF
      return {x,z,bounds:new T.Box3(new T.Vector3(x-5,-4,z-5),new T.Vector3(x+CHUNK+5,37,z+CHUNK+5)),
        scenery:new T.Group(),units:new T.Group(),ids:[],near:null,far:null}
    })
    for(const chunk of this.chunks) this.scene.add(chunk.scenery,chunk.units)
    this.ground()
    this.river()
    this.scenery()
    this.fog()
    this.pointsOfInterest=this.world.map.nodes.filter(n=>n.strategic).map(n=>{
      const group=new T.Group()
      const pole=new T.Mesh(cylinder,woodMaterial)
      pole.position.y=2.25;pole.scale.set(.19,4.5,.19)
      const surface=new T.MeshBasicMaterial({color:0xd0b479,side:T.DoubleSide})
      const flag=new T.Mesh(box,surface)
      flag.userData.disposeMaterial=true
      flag.position.set(.83,3.67,0);flag.scale.set(1.66,1.15,.07)
      const ring=new T.Mesh(ringGeometry,ringMaterial.clone())
      ring.userData.disposeMaterial=true
      ring.position.y=.13;ring.scale.setScalar(2.5)
      group.position.set(n.x,world.map.height(n.x,n.z),n.z)
      group.add(pole,flag,ring);this.scene.add(group)
      return {node:n,group,flag,ring}
    })
    this.markers=new T.InstancedMesh(ringGeometry,ringMaterial,MAX_UNITS)
    this.markers.frustumCulled=false;this.scene.add(this.markers)
    this.markers.count=0
    this.contact=new T.InstancedMesh(shadeGeometry,shadeMaterial,MAX_UNITS)
    this.contact.count=0;this.contact.frustumCulled=false;this.scene.add(this.contact)
    this.ghostValidMat=new T.MeshBasicMaterial({color:0x9bd67d,transparent:true,opacity:.48,depthWrite:false})
    this.ghostInvalidMat=new T.MeshBasicMaterial({color:0xe26b53,transparent:true,opacity:.48,depthWrite:false})
    this.placementGroup=new T.Group()
    this.placementGroup.visible=false;this.scene.add(this.placementGroup)
    this.rangeRing=new T.Mesh(thinRingGeometry,new T.MeshBasicMaterial({color:0xf1cf79,transparent:true,opacity:.55,depthWrite:false}))
    this.rangeRing.visible=false;this.scene.add(this.rangeRing)
    this.selectedRangeRing=new T.Mesh(thinRingGeometry,new T.MeshBasicMaterial({color:0x8ec4e8,transparent:true,opacity:.45,depthWrite:false}))
    this.selectedRangeRing.visible=false;this.scene.add(this.selectedRangeRing)
    this.rallyGroup=new T.Group();this.rallyGroup.visible=false
    const rallyPole=new T.Mesh(cylinder,woodMaterial);rallyPole.position.y=1.9;rallyPole.scale.set(.15,3.8,.15)
    this.rallyFlagMat=new T.MeshBasicMaterial({color:0xf3d384,side:T.DoubleSide})
    const rallyFlag=new T.Mesh(box,this.rallyFlagMat);rallyFlag.position.set(.68,3.15,0);rallyFlag.scale.set(1.35,.95,.07)
    const rallyBase=new T.Mesh(ringGeometry,ringMaterial);rallyBase.position.y=.12;rallyBase.scale.setScalar(1.45)
    this.rallyGroup.add(rallyPole,rallyFlag,rallyBase);this.scene.add(this.rallyGroup)
    this.rallyDots=new T.InstancedMesh(shadeGeometry,new T.MeshBasicMaterial({color:0xf3d384,transparent:true,opacity:.65,depthWrite:false}),12)
    this.rallyDots.count=0;this.rallyDots.frustumCulled=false;this.scene.add(this.rallyDots)
    this.hpBgMat=new T.MeshBasicMaterial({color:0x17160f,transparent:true,opacity:.78,depthTest:false,depthWrite:false})
    this.hpFillMat=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.94,depthTest:false,depthWrite:false})
    this.hpBg=new T.InstancedMesh(barGeometry,this.hpBgMat,512)
    this.hpFill=new T.InstancedMesh(barGeometry,this.hpFillMat,512)
    this.hpBg.frustumCulled=this.hpFill.frustumCulled=false
    this.hpBg.renderOrder=8;this.hpFill.renderOrder=9
    this.hpBg.count=this.hpFill.count=0
    this.scene.add(this.hpBg,this.hpFill)
    this.smokeTimer=0
    this.shotMeshes=[box,rock].map(geo=>{
      const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:geo===box?0xf2d39b:0x898477}),2048)
      mesh.count=0;mesh.frustumCulled=false;this.scene.add(mesh)
      return mesh
    })
    this.particles=new Float32Array(900*10)
    this.particlePos=new Float32Array(900*3)
    this.particleCol=new Float32Array(900*3)
    this.particleCursor=0
    this.particleGeo=new T.BufferGeometry()
    this.particleGeo.setAttribute('position',new T.BufferAttribute(this.particlePos,3))
    this.particleGeo.setAttribute('color',new T.BufferAttribute(this.particleCol,3))
    this.dust=new T.Points(this.particleGeo,new T.PointsMaterial({vertexColors:true,size:3.3,transparent:true,opacity:.68,depthWrite:false}))
    this.dust.frustumCulled=false;this.scene.add(this.dust)
    this.updateCamera()
  }
  disposeScene() {
    this.sun.shadow.dispose()
    this.scene.traverse(o=>{
      if(o.userData.disposeGeometry) o.geometry.dispose()
      if(o.userData.disposeMaterial) o.material.dispose()
      if(o.isInstancedMesh) o.dispose()
    })
    this.fogTexture.dispose();this.fogMaterial.dispose()
    this.waterMaterial.dispose();this.groundMaterial.dispose();this.particleGeo.dispose();this.dust.material.dispose()
    this.ghostValidMat.dispose();this.ghostInvalidMat.dispose()
    this.rangeRing.material.dispose();this.selectedRangeRing.material.dispose()
    this.rallyFlagMat.dispose();this.rallyDots.material.dispose()
    this.hpBgMat.dispose();this.hpFillMat.dispose()
    for(const mesh of this.shotMeshes) mesh.material.dispose()
  }
  resize() {
    this.width=this.host.clientWidth||innerWidth
    this.height=this.host.clientHeight||innerHeight
    this.gl.setSize(this.width,this.height)
    this.updateCamera()
  }
  updateCamera() {
    const width=this.span*this.width/this.height
    this.camera.left=-width/2;this.camera.right=width/2
    this.camera.top=this.span/2;this.camera.bottom=-this.span/2
    this.camera.position.set(this.focus.x+Math.sin(this.angle)*151,132,this.focus.z+Math.cos(this.angle)*151)
    this.camera.lookAt(this.focus.x,2,this.focus.z)
    this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld()
    if(this.sun) {
      this.sun.position.set(this.focus.x-89,150,this.focus.z+55)
      this.sun.target.position.set(this.focus.x,0,this.focus.z)
    }
  }
  pan(x,z) {
    const a=this.angle
    this.setFocus(this.focus.x+x*Math.cos(a)+z*Math.sin(a),this.focus.z+z*Math.cos(a)-x*Math.sin(a))
  }
  setFocus(x,z) {
    this.focus.x=clampMap(x);this.focus.z=clampMap(z);this.updateCamera()
  }
  zoom(amount) { this.span=clamp(this.span*Math.exp(amount),44,395);this.updateCamera() }
  rotate(amount) { this.angle+=amount;this.updateCamera() }
  project(x,y,z) {
    this.marker.set(x,y,z).project(this.camera)
    return {x:(this.marker.x+1)*this.width/2,y:(1-this.marker.y)*this.height/2,depth:this.marker.z}
  }
  pick(x,y) {
    this.ray.setFromCamera({x:x/this.width*2-1,y:1-y/this.height*2},this.camera)
    const {origin,direction}=this.ray.ray
    let low=0,high=500
    for(let i=0;i<19;i++) {
      const d=(low+high)*.5, px=origin.x+direction.x*d,pz=origin.z+direction.z*d
      if(origin.y+direction.y*d>this.world.map.height(px,pz)) low=d
      else high=d
    }
    return {x:clampMap(origin.x+direction.x*high),z:clampMap(origin.z+direction.z*high)}
  }
  ground() {
    const map=this.world.map, random=rng(map.seed^1986)
    this.groundMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true})
    const grey=new T.Color(0x9b916d), sand=new T.Color(0xa3936e), alpine=new T.Color(0x7a8066)
    const grassShadow=new T.Color(0x536741), grassSun=new T.Color(0x8c8c51)
    for(const chunk of this.chunks) {
      const positions=[], colors=[]
      const vertex=(x,z)=>[x,map.terrain(x,z),z]
      function triangle(a,b,c) {
        const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3
        color.setHex(grassColors[Math.floor(random()*grassColors.length)])
        const meadow=Math.sin((x+z*.4)/24)*Math.cos(z/18)+.31*Math.sin(x/11+z/8)
        color.lerp(meadow<0?grassShadow:grassSun,Math.abs(meadow)*.31)
        const riverDistance=Math.abs(x-map.river(z))
        if(riverDistance<25) color.lerp(sand,clamp((25-riverDistance)/14,0,1))
        if(Math.max(Math.abs(x),Math.abs(z))>179) color.lerp(alpine,.67)
        for(const base of map.bases) {
          const track=42+Math.sin(x/12)*1.8
          if(Math.abs(z-track)<3.2&&Math.abs(x)<145) color.lerp(grey,.64)
          const clearing=Math.hypot((x-base.x)*.8,z-base.z)
          if(clearing<16.6) color.lerp(grey,(1-clearing/19)*.64)
        }
        const variation=.97+random()*.055
        color.multiplyScalar(variation)
        positions.push(...a,...b,...c)
        for(let i=0;i<3;i++) colors.push(color.r,color.g,color.b)
      }
      for(let z=chunk.z;z<chunk.z+CHUNK;z+=4) for(let x=chunk.x;x<chunk.x+CHUNK;x+=4) {
        const a=vertex(x,z), b=vertex(x+4,z), c=vertex(x,z+4), d=vertex(x+4,z+4)
        triangle(a,c,b);triangle(b,c,d)
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
      const mesh=new T.Mesh(geo,this.groundMaterial)
      mesh.userData.disposeGeometry=true;mesh.receiveShadow=true;chunk.scenery.add(mesh)
    }
  }
  river() {
    const map=this.world.map, positions=[]
    for(let z=-HALF;z<HALF;z+=2) {
      const a=map.river(z), b=map.river(z+2)
      positions.push(a-13,-.41,z,b-13,-.41,z+2,a+13,-.41,z,a+13,-.41,z,b-13,-.41,z+2,b+13,-.41,z+2)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    this.waterMaterial=new T.ShaderMaterial({
      uniforms:{time:{value:0}},
      vertexShader:'varying vec3 world; void main(){ world=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader:`varying vec3 world; uniform float time;
      void main(){
        float a=sin(world.x*.61+world.z*.24+time*1.35);
        float b=sin(world.z*1.7+world.x*.27+time*.9+cos(world.x*.51));
        float streak=pow(max(.0,a*.53+b*.47),12.0);
        vec3 col=mix(vec3(.245,.43,.43),vec3(.31,.54,.52),a*.32+.4);
        gl_FragColor=vec4(col+vec3(.20,.24,.20)*streak,1.);
      }`
    })
    const water=new T.Mesh(geo,this.waterMaterial);water.userData.disposeGeometry=true;this.scene.add(water)
    for(const z of map.bridges) {
      const river=map.river(z), center=cell(river,z)
      const group=this.chunks[center].scenery
      const put=(geo,material,x,y,pz,sx,sy,sz)=>{
        const m=new T.Mesh(geo,material)
        m.position.set(x,y,pz);m.scale.set(sx,sy,sz);m.castShadow=m.receiveShadow=true;group.add(m)
      }
      for(let x=-19;x<19;x+=.95) put(box,woodMaterial,river+x,2.18,z,.91,.38,10.8)
      for(const x of [-15,-9,0,9,15]) for(const side of [-1,1]) {
        put(box,stoneMaterial,river+x,.46,z+side*3.69,1.1,3.46,1.21)
        put(box,woodMaterial,river+x,2.81,z+side*5.18,.29,1.12,.29)
      }
      for(const side of [-1,1]) put(box,woodMaterial,river,3.16,z+side*5.18,38,.18,.2)
    }
  }
  scenery() {
    const random=rng(this.world.map.seed^7239)
    const pieces=this.chunks.map(()=>[[],[],[],[]])
    const put=(type,x,y,z,sx,sy,sz,shade,turn=0)=>pieces[cell(x,z)][type].push([x,y,z,sx,sy,sz,shade,turn])
    const map=this.world.map
    for(const t of map.trees) {
      const y=map.height(t.x,t.z), h=t.height
      if(Math.abs(t.z-42)<4&&Math.abs(t.x)<150) continue
      put(0,t.x,y+h*.225,t.z,.38,h*.47,.35,0x674d31,t.turn)
      const evergreen=t.shade>.24
      const shade=growColors[Math.floor(t.shade*growColors.length)]
      if(evergreen) for(let i=0;i<3;i++) put(1,t.x,y+h*(.55+i*.21),t.z,h*(.73-i*.18),h*(.83-i*.15),h*(.69-i*.15),shade,t.turn+i)
      else {
        put(2,t.x,y+h*.66,t.z,h*.69,h*.84,h*.69,shade,t.turn)
        put(2,t.x+.85,y+h*.81,t.z+.38,h*.54,h*.69,h*.63,0x687745,t.turn+1)
      }
    }
    for(let i=0;i<1700;i++) {
      const x=(random()-.5)*SIZE,z=(random()-.5)*SIZE
      if(map.flooded(x,z)||Math.abs(z-42)<4&&Math.abs(x)<145) continue
      const size=.3+random()*1.1,y=map.height(x,z)
      put(i%4===0?2:3,x,y+size*.22,z,size,size*(i%4===0?.51:1.16),size,i%4===0?0x929278:growColors[i%5],random()*6.3)
    }
    for(const n of map.nodes) {
      for(let i=0;i<(n.type===2?25:13);i++) {
        const x=n.x+(random()-.5)*15,z=n.z+(random()-.5)*14,y=map.height(x,z), s=.65+random()*2.3
        if(n.type===2) put(3,x,y+.22,z,.81,.86,.74,0xc3a44f,random()*7)
        else if(!n.type) put(1,x,y+s*1.53,z,s*1.7,s*3.8,s*1.51,growColors[i%5],random()*7)
        else put(2,x,y+s*.23,z,s,s*.78,s,n.type===3&&i%3!==0?0xb39b51:0xa29c86,random()*7)
      }
    }
    for(let c=0;c<this.chunks.length;c++) for(let kind=0;kind<4;kind++) {
      const list=pieces[c][kind]
      if(!list.length) continue
      const mesh=new T.InstancedMesh([cylinder,cone,rock,cone][kind],standard,list.length)
      mesh.castShadow=kind!==3;mesh.receiveShadow=true
      for(let i=0;i<list.length;i++) {
        const [x,y,z,sx,sy,sz,shade,turn]=list[i]
        object.position.set(x,y,z);object.scale.set(sx,sy,sz);object.rotation.set(0,turn,0);object.updateMatrix()
        mesh.setMatrixAt(i,object.matrix);mesh.setColorAt(i,color.setHex(shade))
      }
      mesh.computeBoundingSphere();this.chunks[c].scenery.add(mesh)
    }
  }
  fog() {
    const bytes=new Uint8Array(fogCount*fogCount)
    this.fogTexture=new T.DataTexture(bytes,fogCount,fogCount,T.RedFormat)
    this.fogTexture.magFilter=this.fogTexture.minFilter=T.LinearFilter
    this.fogMaterial=new T.ShaderMaterial({
      uniforms:{visibility:{value:this.fogTexture}},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
      vertexShader:`varying vec2 ground; void main(){ground=(position.xz+256.)/512.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform sampler2D visibility; varying vec2 ground;
        void main(){gl_FragColor=vec4(.085,.107,.091,texture2D(visibility,ground).r);}`
    })
    this.fogMeshes=[]
    for(const chunk of this.chunks) {
      const geo=chunk.scenery.children[0].geometry.clone(), pos=geo.getAttribute('position')
      for(let i=0;i<pos.count;i++) pos.setY(i,Math.max(pos.getY(i)+.11,-.34))
      const mesh=new T.Mesh(geo,this.fogMaterial);mesh.userData.disposeGeometry=true;mesh.renderOrder=5
      chunk.scenery.add(mesh);this.fogMeshes.push(mesh)
    }
    this.fogVersion=-1
  }
  updateBuildings(selected) {
    const world=this.world, map=world.map
    for(const [id,mesh] of this.buildings) if(!world.buildings.has(id)) {
      this.scene.remove(mesh)
      mesh.traverse(o=>{if(o.userData.disposeGeometry)o.geometry.dispose()})
      this.buildings.delete(id)
    }
    for(const b of world.buildings.values()) {
      let mesh=this.buildings.get(b.id)
      if(!mesh) {
        mesh=structure(b.type,COLORS[b.side])
        const ring=new T.Mesh(ringGeometry,ringMaterial)
        ring.scale.setScalar(b.size*.73)
        ring.position.y=.1;ring.visible=false;mesh.add(ring)
        mesh.userData.ring=ring
        this.buildings.set(b.id,mesh);this.scene.add(mesh)
      }
      mesh.visible=b.side===0||world.visible(0,b.x,b.z)
      mesh.userData.ring.visible=selected===b.id
      mesh.rotation.y=b.rot*Math.PI/2
      mesh.position.set(b.x,map.height(b.x,b.z)-.28,b.z)
      mesh.scale.y=.2+.8*b.progress
      if(mesh.visible&&mesh.userData.door) {
        let allied=false
        world.hash.visit(b.x,b.z,5.5,id=>{
          if(world.u.alive[id]&&world.u.side[id]===b.side&&Math.hypot(world.u.x[id]-b.x,world.u.z[id]-b.z)<5.5) {
            allied=true;return false
          }
        })
        mesh.userData.door.position.y=allied?4.68:1.6
      }
    }
  }
  meshFor(chunk,near,type,capacity) {
    const sets=near?'near':'far'
    if(!chunk[sets]) chunk[sets]=[]
    let entry=chunk[sets][type]
    if(entry?.capacity>=capacity) return entry.meshes
    const old=entry?.meshes??[]
    for(const mesh of old) { chunk.units.remove(mesh);mesh.dispose() }
    const next=Math.max(16,2**Math.ceil(Math.log2(capacity)))
    const rig=near?unitKits[type]:[{geo:distantBodies[type]}]
    const meshes=rig.map(({geo})=>{
      const mesh=new T.InstancedMesh(geo,standard,next)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false;mesh.castShadow=near;mesh.receiveShadow=near;mesh.count=0
      chunk.units.add(mesh);return mesh
    })
    entry={capacity:next,meshes};chunk[sets][type]=entry
    return meshes
  }
  updateUnits(alpha,selection) {
    const world=this.world,u=world.u
    const near=this.span<186&&world.stats.units<1450
    this.frustum.setFromProjectionMatrix(this.tmp.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse))
    for(const c of this.chunks) {
      c.scenery.visible=c.units.visible=this.frustum.intersectsBox(c.bounds)
      c.ids.length=0
      for(const set of [c.near,c.far]) if(set) for(const entry of set) if(entry) for(const mesh of entry.meshes) mesh.count=0
    }
    for(let i=0;i<u.length;i++) {
      if(!u.alive[i]) continue
      const chunk=this.chunks[cell(u.x[i],u.z[i])]
      if(chunk.units.visible&&(u.side[i]===0||world.visible(0,u.x[i],u.z[i]))) chunk.ids.push(i)
    }
    let markers=0, shadows=0
    const root=new T.Object3D()
    for(const chunk of this.chunks) {
      if(!chunk.ids.length) continue
      const counts=new Uint16Array(6)
      for(const i of chunk.ids) counts[u.type[i]]++
      const meshes=Array.from(counts,(count,type)=>count?this.meshFor(chunk,near,type,count):null)
      counts.fill(0)
      for(const i of chunk.ids) {
        const type=u.type[i], index=counts[type]++, team=COLORS[u.side[i]]
        const [x,z]=pointOn(u,i,alpha)
        const y=world.map.height(x,z)+(u.mounted[i]?3.75:0)
        const list=meshes[type], swing=Math.sin(u.walk[i]*1.57+i)*.56
        const attack=u.strike[i]>0?Math.sin(u.strike[i]/.34*Math.PI):0
        root.position.set(x,y,z);root.rotation.set(0,u.angle[i],0);root.updateMatrix()
        if(near) {
          for(let part=0;part<list.length;part++) {
            const p=unitKits[type][part]
            const kick=p.anim==='right'?-attack*1.22+swing*.43:p.anim==='left'?-swing*.4:p.anim==='legL'?swing:p.anim==='legR'?-swing:0
            object.position.set(...p.pos)
            object.rotation.set((p.rx??0)+kick,0,p.rz??0);object.scale.set(...p.size);object.updateMatrix()
            list[part].setMatrixAt(index,matrix.multiplyMatrices(root.matrix,object.matrix))
            list[part].setColorAt(index,color.setHex(p.color==='team'?team:p.color))
          }
        } else {
          object.position.set(x,y,z)
          object.rotation.set(swing*.1,u.angle[i],attack*.15)
          object.scale.set(1,1,1)
          object.updateMatrix();list[0].setMatrixAt(index,object.matrix);list[0].setColorAt(index,color.setHex(team))
          object.position.y+=.07;object.rotation.set(0,u.angle[i],0)
          object.scale.set(type>=4?1.35:.86,1,type>=4?1.93:1.05)
          object.updateMatrix();this.contact.setMatrixAt(shadows++,object.matrix)
        }
        if(selection.has(u.handle(i))) {
          object.position.set(x,y+.16,z);object.rotation.set(0,0,0);object.scale.setScalar(type>=4?1.9:1.12);object.updateMatrix()
          this.markers.setMatrixAt(markers++,object.matrix)
        }
      }
      for(let type=0;type<6;type++) if(meshes[type]) for(const mesh of meshes[type]) {
        mesh.count=counts[type];mesh.instanceMatrix.needsUpdate=true
        mesh.instanceColor.needsUpdate=true
      }
    }
    this.markers.count=markers;this.markers.instanceMatrix.needsUpdate=true
    this.contact.count=shadows;this.contact.instanceMatrix.needsUpdate=true
  }
  spawnParticle(x,y,z,vx,vy,vz,life,hex) {
    const i=(this.particleCursor++%900)*10
    color.setHex(hex)
    this.particles.set([x,y,z,vx,vy,vz,life,color.r,color.g,color.b],i)
  }
  effects(dt) {
    const w=this.world,s=w.shots, counts=[0,0]
    for(let i=0;i<w.shotSlots.length;i++) {
      if(!w.shotSlots[i]) continue
      const t=s.age[i]/s.duration[i],k=s.kind[i]-1
      const x=T.MathUtils.lerp(s.x[i],s.tx[i],t),z=T.MathUtils.lerp(s.z[i],s.tz[i],t)
      if(!w.visible(0,x,z)) continue
      const arc=k?13:4, dy=(s.aimHeight[i]-s.height[i]+4*arc*(1-2*t))
      vector.set(s.tx[i]-s.x[i],dy,s.tz[i]-s.z[i]).normalize()
      object.quaternion.setFromUnitVectors(up,vector)
      object.position.set(x,T.MathUtils.lerp(s.height[i],s.aimHeight[i],t)+4*arc*t*(1-t),z)
      object.scale.set(k?.84:.11,k?.84:1.95,k?.84:.11);object.updateMatrix()
      this.shotMeshes[k].setMatrixAt(counts[k]++,object.matrix)
    }
    for(let i=0;i<2;i++) {
      this.shotMeshes[i].count=counts[i];this.shotMeshes[i].instanceMatrix.needsUpdate=true
    }
    this.smokeTimer+=dt
    if(this.smokeTimer>.18) {
      this.smokeTimer=0
      for(const b of w.buildings.values()) {
        if(b.progress<1||b.hp>=b.max*.55||b.side&&!w.visible(0,b.x,b.z)) continue
        const spread=b.size*.35, y=w.map.height(b.x,b.z)+(b.type==='keep'?8:b.type==='tower'?6:3)
        this.spawnParticle(b.x+(Math.random()-.5)*spread,y,b.z+(Math.random()-.5)*spread,
          (Math.random()-.5)*1.2,2.6+Math.random()*2.2,(Math.random()-.5)*1.2,.85+Math.random()*.7,
          Math.random()<.28?0xe08244:0x4b4740)
      }
    }
    let count=0,p=this.particles
    for(let i=0;i<p.length;i+=10) {
      if(p[i+6]<=0) continue
      p[i]+=p[i+3]*dt;p[i+1]+=p[i+4]*dt;p[i+2]+=p[i+5]*dt
      if(p[i+7]<.35) p[i+4]+=.5*dt
      else p[i+4]-=5*dt
      p[i+6]-=dt
      this.particlePos[count]=p[i];this.particlePos[count+1]=p[i+1];this.particlePos[count+2]=p[i+2]
      this.particleCol[count]=p[i+7];this.particleCol[count+1]=p[i+8];this.particleCol[count+2]=p[i+9]
      count+=3
    }
    this.particleGeo.setDrawRange(0,count/3)
    this.particleGeo.attributes.position.needsUpdate=true
    this.particleGeo.attributes.color.needsUpdate=true
  }
  event(e) {
    if(!['fall','impact','collapse','complete','research','strike'].includes(e.kind)||!this.world.visible(0,e.x,e.z)) return
    if(e.kind==='strike'&&this.span>165) return
    const count=e.kind==='collapse'?34:e.kind==='impact'?20:e.kind==='research'?24:e.kind==='complete'?14:e.kind==='strike'?3:7
    const palette=e.kind==='complete'||e.kind==='research'?[0xf5dc93,0xe6be63]:
      e.kind==='impact'||e.kind==='collapse'?[0xd9cbb0,0xdf8848,0x8a8272]:
      e.kind==='strike'?[0xf2e4bc,0xd4c5a1]:[0xd6bb90,0xb89d74]
    for(let j=0;j<count;j++) {
      const spread=count>16?3.8:e.kind==='strike'?.9:1.75
      const hex=palette[j%palette.length]
      this.spawnParticle(e.x+(Math.random()-.5)*spread,this.world.map.height(e.x,e.z)+.8,e.z+(Math.random()-.5)*spread,
        (Math.random()-.5)*spread*2.1,1.1+Math.random()*4.2,(Math.random()-.5)*spread*2.1,.24+Math.random()*.74,hex)
    }
  }
  placement(preview) {
    this.placementGroup.visible=!!preview
    this.rangeRing.visible=false
    if(!preview) return
    const {type,points,rot=0,range=0}=preview
    const geo=ghostGeometryFor(type), size=BUILDINGS[type].size
    while(this.placementGroup.children.length<points.length*2) {
      const ghost=new T.Mesh(geo,this.ghostValidMat)
      const base=new T.Mesh(ringGeometry,this.ghostValidMat)
      this.placementGroup.add(ghost,base)
    }
    for(let i=0;i<this.placementGroup.children.length;i+=2) {
      const idx=i>>1, ghost=this.placementGroup.children[i], base=this.placementGroup.children[i+1]
      if(idx>=points.length) { ghost.visible=base.visible=false; continue }
      const pt=points[idx], mat=pt.allowed?this.ghostValidMat:this.ghostInvalidMat
      const y=this.world.map.height(pt.x,pt.z)
      ghost.visible=base.visible=true
      ghost.geometry=geo;ghost.material=mat
      ghost.position.set(pt.x,y-.24,pt.z);ghost.rotation.set(0,rot*Math.PI/2,0);ghost.scale.set(1,1,1)
      base.material=mat;base.position.set(pt.x,y+.16,pt.z);base.rotation.set(0,0,0);base.scale.setScalar(size*.68)
    }
    if(range>0&&points.length===1) {
      const pt=points[0]
      this.rangeRing.visible=true
      this.rangeRing.position.set(pt.x,this.world.map.height(pt.x,pt.z)+.22,pt.z)
      this.rangeRing.scale.setScalar(range)
      this.rangeRing.material.color.setHex(pt.allowed?0xf1cf79:0xe26b53)
    }
  }
  updateOverlays(alpha,selection,selectedBuilding,nowSec) {
    const w=this.world, u=w.u, map=w.map
    let bars=0
    const rightX=Math.cos(this.angle), rightZ=-Math.sin(this.angle)
    const addBar=(x,y,z,width,height,ratio,hex)=>{
      if(bars>=512) return
      const clamped=clamp(ratio,0,1)
      object.position.set(x,y,z);object.quaternion.copy(this.camera.quaternion)
      object.scale.set(width,height,1);object.updateMatrix()
      this.hpBg.setMatrixAt(bars,object.matrix)
      const offset=-(1-clamped)*width*.5
      object.position.set(x+rightX*offset,y,z+rightZ*offset)
      object.scale.set(Math.max(.02,width*clamped),height*.68,1);object.updateMatrix()
      this.hpFill.setMatrixAt(bars,object.matrix)
      this.hpFill.setColorAt(bars,color.setHex(hex))
      bars++
    }
    for(const b of w.buildings.values()) {
      if(b.side&&!w.visible(0,b.x,b.z)) continue
      const y=map.height(b.x,b.z)+(b.type==='keep'?16.5:b.type==='tower'?11.2:b.type==='gate'?6.4:5.6)
      if(b.progress<1) addBar(b.x,y,b.z,Math.max(3.4,b.size*.55),.42,b.progress,0xe2c170)
      else if(b.hp<b.max||selectedBuilding===b.id) {
        const r=b.hp/b.max
        addBar(b.x,y,b.z,Math.max(3.4,b.size*.55),.42,r,r>.55?0x88b969:r>.28?0xdfa64e:0xd9604c)
      }
    }
    if(this.span<215) {
      for(let i=0;i<u.length&&bars<512;i++) {
        if(!u.alive[i]) continue
        const max=UNITS[u.type[i]].hp, damaged=u.hp[i]<max, chosen=selection.has(u.handle(i))
        if(!damaged&&(!chosen||selection.size>24)) continue
        if(u.side[i]&&!w.visible(0,u.x[i],u.z[i])) continue
        const [x,z]=pointOn(u,i,alpha)
        const y=map.height(x,z)+(u.mounted[i]?3.75:0)+(u.type[i]===4?4.45:2.95)
        const r=u.hp[i]/max
        addBar(x,y,z,u.type[i]>=4?2.35:1.65,.25,r,u.side[i]?0xe2725b:r>.55?0x88b969:r>.28?0xdfa64e:0xd9604c)
      }
    }
    this.hpBg.count=this.hpFill.count=bars
    this.hpBg.instanceMatrix.needsUpdate=this.hpFill.instanceMatrix.needsUpdate=true
    if(this.hpFill.instanceColor) this.hpFill.instanceColor.needsUpdate=true

    const selB=w.buildings.get(selectedBuilding)
    this.selectedRangeRing.visible=false
    this.rallyGroup.visible=false
    this.rallyDots.count=0
    if(selB&&(selB.side===0||w.visible(0,selB.x,selB.z))) {
      const bodkin=w.hasTech(selB.side,4)
      const radius=selB.type==='tower'?33+(bodkin?3:0):selB.type==='keep'?24+(bodkin?3:0):
        selB.type==='outpost'?22:BUILDINGS[selB.type].resource!==undefined&&selB.type!=='farm'?37:0
      if(radius>0) {
        this.selectedRangeRing.visible=true
        this.selectedRangeRing.position.set(selB.x,map.height(selB.x,selB.z)+.2,selB.z)
        this.selectedRangeRing.scale.setScalar(radius)
      }
      if(selB.side===0&&selB.rally) {
        const rx=selB.rally.x, rz=selB.rally.z, ry=map.height(rx,rz)
        this.rallyGroup.visible=true
        this.rallyGroup.position.set(rx,ry,rz)
        this.rallyGroup.children[1].rotation.y=Math.sin(nowSec*3.2)*.15
        const steps=10, phase=(nowSec*.65)%1
        for(let i=0;i<steps;i++) {
          const t=(i+phase)/steps
          const px=T.MathUtils.lerp(selB.x,rx,t), pz=T.MathUtils.lerp(selB.z,rz,t)
          object.position.set(px,map.height(px,pz)+.2,pz)
          object.rotation.set(0,0,0);object.scale.setScalar(.36);object.updateMatrix()
          this.rallyDots.setMatrixAt(i,object.matrix)
        }
        this.rallyDots.count=steps;this.rallyDots.instanceMatrix.needsUpdate=true
      }
    }
  }
  draw(dt,alpha,selection,selectedBuilding) {
    const nowSec=performance.now()*.001
    this.waterMaterial.uniforms.time.value=nowSec
    if(this.fogVersion!==this.world.visionTurn) {
      this.fogVersion=this.world.visionTurn
      const bytes=this.fogTexture.image.data
      const grid=this.world.fog[0]
      for(let i=0;i<grid.length;i++) bytes[i]=grid[i]===2?0:grid[i]===1?95:165
      this.fogTexture.needsUpdate=true
      for(const mesh of this.fogMeshes) mesh.visible=!this.world.settings.sandbox
    }
    this.updateBuildings(selectedBuilding)
    for(const {node,group,flag,ring} of this.pointsOfInterest) {
      group.visible=this.world.explored(0,node.x,node.z)
      if(!group.visible) continue
      const baseHex=node.owner<0?0xd0b479:COLORS[node.owner]
      flag.material.color.setHex(baseHex)
      if(node.capture>0&&node.contender>=0) {
        flag.material.color.lerp(color.setHex(COLORS[node.contender]),clamp(node.capture/11,0,1))
        ring.scale.setScalar(2.5+Math.sin(nowSec*6)*.22)
        ring.material.color.setHex(COLORS[node.contender])
      } else {
        ring.scale.setScalar(2.5)
        ring.material.color.setHex(0xf3d384)
      }
      flag.rotation.y=Math.sin(nowSec*2.6+node.id)*.14
    }
    this.updateUnits(alpha,selection)
    this.updateOverlays(alpha,selection,selectedBuilding,nowSec)
    this.effects(dt)
    this.gl.render(this.scene,this.camera)
  }
}

