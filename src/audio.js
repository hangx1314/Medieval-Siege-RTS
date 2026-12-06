const patterns={
  build:[175,108,.15,'triangle',900],
  train:[330,440,.21,'triangle',1300],
  strike:[148,86,.11,'triangle',1600],
  arrow:[520,162,.085,'sine',1900],
  stone:[112,48,.19,'triangle',700],
  impact:[82,32,.28,'sine',520],
  collapse:[92,34,.46,'sawtooth',640],
  order:[320,255,.095,'sine',1250]
}
const chords={
  complete:[[293.7,.14],[440,.26]],
  capture:[[392,.14],[587.3,.3]],
  research:[[293.7,.11],[370,.11],[440,.12],[587.3,.32]],
  alert:[[220,.16],[293.7,.24]],
  victory:[[293.7,.16],[370,.16],[440,.18],[587.3,.55]],
  defeat:[[293.7,.22],[261.6,.22],[220,.5]]
}

export class Audio {
  enabled=false
  last=0
  lastAlert=0
  toggle() {
    this.enabled=!this.enabled
    if(this.enabled) {
      if(!this.context) {
        this.context=new AudioContext()
        const ctx=this.context, len=ctx.sampleRate*2
        this.noise=ctx.createBuffer(1,len,ctx.sampleRate)
        const data=this.noise.getChannelData(0)
        for(let i=0;i<len;i++) data[i]=Math.random()*2-1
      }
      this.context.resume().catch(()=>{})
      this.syncAmbience()
      this.play('order')
    } else this.syncAmbience()
    return this.enabled
  }
  syncAmbience() {
    const ctx=this.context
    if(!ctx) return
    if(this.enabled&&!this.ambience&&this.noise) {
      const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain()
      src.buffer=this.noise;src.loop=true
      filter.type='bandpass';filter.frequency.value=340;filter.Q.value=.7
      gain.gain.value=.009
      src.connect(filter).connect(gain).connect(ctx.destination)
      src.start()
      this.ambience={src,gain}
    } else if(!this.enabled&&this.ambience) {
      try { this.ambience.src.stop() } catch {}
      this.ambience.src.disconnect()
      this.ambience=null
    }
  }
  burst(duration,freq,q,vol,now) {
    const ctx=this.context
    if(!this.noise) return
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain()
    src.buffer=this.noise
    filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=q
    gain.gain.setValueAtTime(.001,now)
    gain.gain.exponentialRampToValueAtTime(vol,now+.008)
    gain.gain.exponentialRampToValueAtTime(.001,now+duration)
    src.connect(filter).connect(gain).connect(ctx.destination)
    src.start(now);src.stop(now+duration+.02)
  }
  play(kind,volume=1) {
    const ctx=this.context
    if(!this.enabled||!ctx||ctx.state!=='running') return
    const now=ctx.currentTime
    if(kind==='alert') {
      if(now-this.lastAlert<3.5) return
      this.lastAlert=now
    }
    const important=kind==='victory'||kind==='defeat'||kind==='research'||kind==='alert'||kind==='complete'||kind==='capture'
    if(!important&&now-this.last<.058) return
    this.last=now
    const notes=chords[kind]
    if(notes) {
      let offset=0
      for(const [freq,len] of notes) {
        const osc=ctx.createOscillator(), gain=ctx.createGain(), filter=ctx.createBiquadFilter()
        osc.type=kind==='alert'||kind==='defeat'?'sawtooth':'triangle'
        osc.frequency.setValueAtTime(freq,now+offset)
        filter.type='lowpass';filter.frequency.value=kind==='alert'?950:1550
        gain.gain.setValueAtTime(.001,now+offset)
        gain.gain.exponentialRampToValueAtTime(.058*volume,now+offset+.018)
        gain.gain.exponentialRampToValueAtTime(.001,now+offset+len)
        osc.connect(filter).connect(gain).connect(ctx.destination)
        osc.start(now+offset);osc.stop(now+offset+len+.015)
        offset+=len*.72
      }
      return
    }
    const p=patterns[kind]
    if(!p) return
    const [a,b,duration,wave,cutoff]=p
    const osc=ctx.createOscillator(), gain=ctx.createGain(), filter=ctx.createBiquadFilter()
    osc.type=wave;osc.frequency.setValueAtTime(a,now)
    osc.frequency.exponentialRampToValueAtTime(b,now+duration)
    filter.type='lowpass';filter.frequency.value=cutoff
    gain.gain.setValueAtTime(.001,now)
    gain.gain.exponentialRampToValueAtTime(.062*volume,now+.01)
    gain.gain.exponentialRampToValueAtTime(.001,now+duration)
    osc.connect(filter).connect(gain).connect(ctx.destination)
    osc.start(now);osc.stop(now+duration+.015)
    if(kind==='strike') this.burst(.07,2400,3.2,.042*volume,now)
    else if(kind==='arrow') this.burst(.065,3200,1.8,.025*volume,now)
    else if(kind==='impact'||kind==='collapse') this.burst(duration*.9,280,.9,.055*volume,now)
  }
}
