// What a shot stands on. Light and cloth and haze in the product's own colours, worked out
// from the time like everything else on the stage. One drawing context is shared by every
// shot; each keeps its own picture.
;(() => {
  'use strict'
  const KINDS = ['silk', 'mesh', 'beam', 'studio', 'dots', 'aura', 'waves', 'paper', 'ruled', 'planes', 'stripes', 'halftone', 'contour', 'sky', 'mosaic']
  // lit ones fall away at the edges as a set would; printed ones are flat to the corner
  const HEAD = `#version 300 es
precision highp float; out vec4 o; uniform vec2 R; uniform float T, seed, grain, dim; uniform int kind; uniform vec3 C[4]; uniform vec2 at;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<4;i++){ s+=a*vn(p); p=m*p*2.03; a*=.5; } return s; }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec3 ramp(float t){ t=clamp(t,0.,1.)*3.; vec3 a=lin(C[0]),b=lin(C[1]),c=lin(C[2]),d=lin(C[3]); return t<1.?mix(a,b,smoothstep(0.,1.,t)):t<2.?mix(b,c,smoothstep(0.,1.,t-1.)):mix(c,d,smoothstep(0.,1.,t-2.)); }
// folds of cloth: a height, and the light that falls across it
float cloth(vec2 p){ p=mat2(.82,.57,-.57,.82)*p*.92+seed*3.1; float u=p.x+.62*sin(p.y*.9+T*.24)+.3*sin(p.y*1.7-p.x*.6-T*.17); float v=u*2.5+.8*sin(p.y*.7-T*.12); return sin(v)*.62+.24*sin(v*2.+p.y*1.1+T*.2)+.07*sin(v*4.-p.y*2.); }
`
  const FRAG = HEAD + `void main(){
  vec2 uv=gl_FragCoord.xy/R, p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y)*2., f=(at*2.-1.)*R/min(R.x,R.y); vec3 c;
  if(kind==0){ float e=.004,h=cloth(p); vec2 g=vec2(cloth(p+vec2(e,0))-h,cloth(p+vec2(0,e))-h)/e; vec3 n=normalize(vec3(-g*.42,1.)); vec3 l=normalize(vec3(-.55,.6,.58)); float d=max(dot(n,l),0.),r=max(dot(reflect(-l,n),vec3(0,0,1)),0.);
    c=ramp(.02+d*.74+h*.1)*(.16+d*1.02)+lin(C[3])*(pow(r,9.)*.2+pow(r,40.)*.3)+lin(C[1])*pow(1.-n.z,2.)*.35; }
  else if(kind==1){ vec3 a=vec3(0); float w=0.; for(int i=0;i<7;i++){ float k=float(i)+seed; vec2 b=vec2(sin(k*2.4+T*.21+k)*1.5,cos(k*1.7-T*.17)*.95); float d=length(p-b+.5*vec2(fbm(p*.7+k),fbm(p*.7-k))); float g=exp(-d*d*1.9); a+=ramp(fract(k*.29))*g; w+=g; } c=mix(lin(C[0]),a/max(w,1e-3),clamp(w*1.25,0.,1.)); }
  else if(kind==2){ vec2 o0=vec2(f.x*1.5,1.75*(f.y<0.?-1.:1.)),q=p-o0; float r=length(q),a=q.x/max(abs(q.y),.05); float sh=.5+.5*fbm(vec2(a*2.6+seed,T*.1))+.35*(fbm(vec2(a*7.+3.,T*.07+seed))-.5); float cone=exp(-pow(a*.95,2.)); float v=cone*pow(sh,1.6)*exp(-r*.34)*2.1; v+=.1*fbm(p*1.6+vec2(T*.12,-T*.05))*cone; c=mix(lin(C[0])*.75,ramp(.2+v*.8),clamp(v*1.1,0.,1.)); }
  else if(kind==3){ vec2 q=(p-vec2(f.x*.5,.3))*vec2(.6,.8); float spot=exp(-dot(q,q)*1.1); float fl=smoothstep(-.28,-1.05,p.y); c=mix(lin(C[0]),lin(C[2]),spot*.85); c=mix(c,lin(C[3]),pow(spot,3.5)*.42); c*=mix(1.,.62,smoothstep(-.05,-.42,p.y)); vec2 k=(p-vec2(0.,-.92))*vec2(.62,1.9); c=mix(c,mix(lin(C[1]),lin(C[3]),.4),exp(-dot(k,k)*1.5)*.62*fl); }
  else if(kind==4){ float s=26.; vec2 g=p*s*.5; vec2 i=floor(g)+.5; float w=sin(length(i/s*2.-f)*7.-T*2.6)*.5+.5; w*=exp(-length(i/s*2.-f)*.55); float d=length(fract(g)-.5); float m=smoothstep(.09+w*.27+.05,.09+w*.27-.03,d); vec3 b=mix(lin(C[0]),lin(C[1]),fbm(p*.6+T*.06+seed)*.75); c=mix(b,ramp(.55+w*.45),m*(.16+w*.84)); }
  else if(kind==5){ float r=length((p-f)*vec2(.8,1.)); float n=fbm(p*1.1+vec2(T*.1,seed))*.5; float a=exp(-pow(max(r-.15,0.)*1.12+n*.5,2.)*1.7); float rim=exp(-pow((r-1.05-n*.45)*3.2,2.)); c=mix(lin(C[0]),ramp(.3+a*.7),a)+lin(C[2])*rim*.38; }
  else if(kind==6){ c=mix(lin(C[0])*.6,lin(C[0]),uv.y); for(int i=0;i<6;i++){ float k=float(i),x=p.x*(.62+k*.06); float l=.78-k*.34+.3*sin(x*1.5+T*(.26+k*.03)+k*1.3+seed)+.12*sin(x*3.1-T*.2+k*2.7); float d=l-p.y; float m=smoothstep(-.004,.006,d); vec3 q=ramp(.95-k*.15)*(.42+.85*exp(-max(d,0.)*2.3)); q+=lin(C[3])*exp(-max(d,0.)*46.)*.16; c*=1.-.45*exp(-max(-d,0.)*5.)*(1.-m); c=mix(c,q,m); } }
  else if(kind==7){ vec2 q=p*vec2(1.,1.); float f1=fbm(q*vec2(3.,46.)+seed)*.5+fbm(q*vec2(52.,4.)-seed)*.5; float lump=fbm(q*1.1+seed*2.); float e=.01; float h=fbm(q*8.+seed),hx=fbm((q+vec2(e,-e))*8.+seed); c=lin(C[2])*(.93+.09*f1+.05*(lump-.5)+ (h-hx)*.55); float sun=exp(-dot(p-f,p-f)*.35); c*=mix(.86,1.05,sun); }
  else if(kind==8){ vec2 q=p*9.+vec2(T*.22,-T*.1); vec2 a=abs(fract(q)-.5),b=abs(fract(q/5.)-.5); float px=9./min(R.x,R.y)*2.; float m1=1.-smoothstep(px*.6,px*1.6,.5-max(a.x,a.y)); float m2=1.-smoothstep(px*.24,px*.6,.5-max(b.x,b.y)); c=mix(lin(C[0]),lin(C[1]),m1*.55); c=mix(c,lin(C[2]),m2*.7); }
  else if(kind==9){ c=lin(C[0]); for(int i=0;i<4;i++){ float k=float(i),an=seed*1.7+k*1.93+.14*sin(T*.32+k); vec2 n=vec2(cos(an),sin(an)); float d=dot(p-vec2(sin(k*2.1+seed)*.7,cos(k*1.3+seed)*.35)-n*.16*sin(T*.4+k*1.7),n)-.25-k*.17; float aa=2.4/min(R.x,R.y); c=mix(c,lin(i==0?C[1]:i==1?C[2]:i==2?C[3]:C[0]),smoothstep(-aa,aa,d)); } }
  else if(kind==10){ float an=.62+seed*.7; float d=dot(p,vec2(cos(an),sin(an)))*2.6+T*.22; float k=fract(d*.5),aa=5.2/min(R.x,R.y); float m=smoothstep(0.,aa,k)-smoothstep(.5,.5+aa,k); c=mix(lin(C[1]),lin(C[2]),m); }
  else if(kind==11){ mat2 m=mat2(.7071,.7071,-.7071,.7071); vec2 q=m*p*21.; vec2 i=(floor(q)+.5)/21.; vec2 w=i*m; float g=clamp(.5+.55*sin(w.x*1.15+T*.35+seed)*cos(w.y*1.4-T*.22)+.25*(w.y-f.y*.4),0.,1.); float rad=.08+.62*g,d=length(fract(q)-.5),aa=21./min(R.x,R.y)*2.2; c=mix(lin(C[1]),lin(C[2]),1.-smoothstep(rad-aa,rad+aa,d)); }
  else if(kind==12){ float h=fbm(p*.85+seed+vec2(T*.03,-T*.02))*13.; float w=fwidth(h); float l=abs(fract(h)-.5),b=abs(fract(h/5.)-.5); float m1=1.-smoothstep(w*.7,w*1.7,.5-l),m2=1.-smoothstep(w*.26,w*.5,.5-b); c=mix(lin(C[0]),lin(C[1]),.35*fract(floor(h)*.17)); c=mix(c,lin(C[2]),m1*.55); c=mix(c,lin(C[3]),m2*.8); }
  else if(kind==13){ float v=uv.y; c=mix(lin(C[2]),lin(C[1]),smoothstep(0.,1.,v)); vec2 q=p*vec2(.62,1.25)+vec2(T*.05+seed,0.); float n=fbm(q+fbm(q*1.8+T*.03)*.9); float n2=fbm(q+vec2(.09,.13)+fbm(q*1.8+T*.03)*.9); float m=smoothstep(.44,.74,n); c=mix(c,mix(lin(C[2]),lin(C[3]),clamp(.6+(n-n2)*5.,0.,1.)),m*.9); }
  else { float z=floor(mix(26.,64.,clamp(fract(seed*.37),0.,1.))); vec2 q=floor(p*z*.5)/z*2.; float v=fbm(q*1.25+vec2(T*.12,seed))+.22*sin(q.y*2.4-T*.5+q.x*.8); v+=(h1(q*31.)-.5)*.1; float lv=floor(clamp(v*1.35-.12,0.,.999)*5.); c=lv<1.?lin(C[0]):lv<2.?mix(lin(C[0]),lin(C[1]),.6):lv<3.?lin(C[1]):lv<4.?lin(C[2]):lin(C[3]); }
  if(kind<7) c*=1.-.3*pow(length((uv-.5)*vec2(1.,.92))*1.25,2.6); c*=dim;
  c=pow(max(c,0.),vec3(1./2.2)); float g=(h1(gl_FragCoord.xy+fract(floor(T*24.)*.137)*91.)+h1(gl_FragCoord.yx+fract(floor(T*24.)*.071)*57.)-1.); c+=g*grain*(.5+.5*(1.-abs(dot(c,vec3(.333))*2.-1.)));
  o=vec4(clamp(c,0.,1.),1.); }`
  // One written for this film alone. It says one thing, the colour at a point: p runs about
  // -1 to 1 up the frame, uv 0 to 1, t is seconds; C[0..3] are the colours given, as light.
  const OWN = body => HEAD + `
${body}
void main(){ vec2 uv=gl_FragCoord.xy/R, p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y)*2.; vec3 c=shade(p,uv,T)*dim; c=pow(max(c,0.),vec3(1./2.2)); float g=h1(gl_FragCoord.xy+fract(floor(T*24.)*.137)*91.)-.5; c+=g*grain; o=vec4(clamp(c,0.,1.),1.); }`
  const made = new Map()
  let gl = null, cv = null, U = {}, link = null, begin = null, soon = null
  function boot(W, H) {
    if (!cv) { cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return false
      const names = ['R', 'T', 'seed', 'grain', 'dim', 'kind', 'C', 'at']
      soon = gl.getExtension('KHR_parallel_shader_compile')
      const start = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); return x }
      const vert = start(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,0,1); }'); gl.bindVertexArray(gl.createVertexArray())
      // Asking whether one compiled waits for it, so that is left until it is needed
      begin = src => { if (made.has(src)) return made.get(src); const pr = gl.createProgram(), frag = start(gl.FRAGMENT_SHADER, src); gl.attachShader(pr, vert); gl.attachShader(pr, frag); gl.linkProgram(pr); const it = { pr, frag, u: null }; made.set(src, it); return it }
      link = src => { const it = begin(src); if (it.u) return it
        if (!gl.getProgramParameter(it.pr, gl.LINK_STATUS)) { made.delete(src); throw new Error(gl.getShaderInfoLog(it.frag) || gl.getProgramInfoLog(it.pr)) }
        it.u = {}; for (const n of names) it.u[n] = gl.getUniformLocation(it.pr, n); return it } }
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; gl.viewport(0, 0, W, H) }
    return !!gl
  }
  const probe = document.createElement('canvas'); probe.width = probe.height = 1; const px = probe.getContext('2d', { willReadFrequently: true })
  const rgb = c => { px.clearRect(0, 0, 1, 1); px.fillStyle = '#000'; px.fillStyle = c; px.fillRect(0, 0, 1, 1); return [...px.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255) }
  const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')
  /** Four colours, dark to light, from however many were given. */
  function four(list) {
    const l = list.map(rgb); if (l.length === 1) { const c = l[0]; return [c.map(v => v * 0.45), c.map(v => v * 0.8), c, c.map(v => v + (1 - v) * 0.35)] }
    const out = []; for (let i = 0; i < 4; i++) { const x = i * (l.length - 1) / 3, a = Math.floor(x), f = x - a, b = l[Math.min(l.length - 1, a + 1)]; out.push(l[a].map((v, j) => v + (b[j] - v) * f)) }
    return out
  }
  const source = g => (g.kind === 'own' ? OWN(g.shade) : FRAG)
  window.Grounds = { KINDS, hex, rgb, four,
    /** Every effect a film uses, compiled side by side while the page stays free, instead of one after another in the way. */
    async prepare(list) {
      if (!list.length || !boot(2, 2)) return
      const its = [...new Set(list.map(source))].map(begin); if (!soon) return
      for (const end = performance.now() + 8000; performance.now() < end && its.some(i => !i.u && !gl.getProgramParameter(i.pr, soon.COMPLETION_STATUS_KHR));) await new Promise(r => setTimeout(r, 8))
    },
    make(host, g, W, H) {
      if (!boot(W, H)) { host.style.background = g.colours[0]; return () => {} }
      const c = document.createElement('canvas'); c.width = W; c.height = H; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; host.append(c)
      const x = c.getContext('2d', { alpha: false }), pal = four(g.colours), kind = Math.max(0, KINDS.indexOf(g.kind)), at = g.at || [0.5, 0.5]
      const { pr, u } = link(source(g)); U = u
      return t => { gl.useProgram(pr); U = u; gl.uniform2f(U.R, W, H); gl.uniform1f(U.T, t * (g.speed ?? 1) + (g.start || 0)); gl.uniform1f(U.seed, g.seed || 0); gl.uniform1f(U.grain, g.grain ?? 0.03); gl.uniform1f(U.dim, g.dim ?? 1); gl.uniform1i(U.kind, kind); gl.uniform3fv(U.C, pal.flat()); gl.uniform2f(U.at, at[0], 1 - at[1])
        gl.drawArrays(gl.TRIANGLES, 0, 3); x.drawImage(cv, 0, 0) }
    } }
})()
