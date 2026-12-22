// What a shot stands on. Light and cloth and haze in the product's own colours, worked out
// from the time like everything else on the stage. One drawing context is shared by every
// shot; each keeps its own picture.
;(() => {
  'use strict'
  const KINDS = ['silk', 'mesh', 'beam', 'studio', 'dots', 'aura', 'waves']
  const FRAG = `#version 300 es
precision highp float; out vec4 o; uniform vec2 R; uniform float T, seed, grain, dim; uniform int kind; uniform vec3 C[4]; uniform vec2 at;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<4;i++){ s+=a*vn(p); p=m*p*2.03; a*=.5; } return s; }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec3 ramp(float t){ t=clamp(t,0.,1.)*3.; vec3 a=lin(C[0]),b=lin(C[1]),c=lin(C[2]),d=lin(C[3]); return t<1.?mix(a,b,smoothstep(0.,1.,t)):t<2.?mix(b,c,smoothstep(0.,1.,t-1.)):mix(c,d,smoothstep(0.,1.,t-2.)); }
// folds of cloth: a height, and the light that falls across it
float cloth(vec2 p){ p=mat2(.82,.57,-.57,.82)*p*.92+seed*3.1; float u=p.x+.62*sin(p.y*.9+T*.24)+.3*sin(p.y*1.7-p.x*.6-T*.17); float v=u*2.5+.8*sin(p.y*.7-T*.12); return sin(v)*.62+.24*sin(v*2.+p.y*1.1+T*.2)+.07*sin(v*4.-p.y*2.); }
void main(){
  vec2 uv=gl_FragCoord.xy/R, p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y)*2., f=(at*2.-1.)*R/min(R.x,R.y); vec3 c;
  if(kind==0){ float e=.004,h=cloth(p); vec2 g=vec2(cloth(p+vec2(e,0))-h,cloth(p+vec2(0,e))-h)/e; vec3 n=normalize(vec3(-g*.42,1.)); vec3 l=normalize(vec3(-.55,.6,.58)); float d=max(dot(n,l),0.),r=max(dot(reflect(-l,n),vec3(0,0,1)),0.);
    c=ramp(.02+d*.74+h*.1)*(.16+d*1.02)+lin(C[3])*(pow(r,9.)*.2+pow(r,40.)*.3)+lin(C[1])*pow(1.-n.z,2.)*.35; }
  else if(kind==1){ vec3 a=vec3(0); float w=0.; for(int i=0;i<7;i++){ float k=float(i)+seed; vec2 b=vec2(sin(k*2.4+T*.21+k)*1.5,cos(k*1.7-T*.17)*.95); float d=length(p-b+.5*vec2(fbm(p*.7+k),fbm(p*.7-k))); float g=exp(-d*d*1.9); a+=ramp(fract(k*.29))*g; w+=g; } c=mix(lin(C[0]),a/max(w,1e-3),clamp(w*1.25,0.,1.)); }
  else if(kind==2){ vec2 o0=vec2(f.x*1.5,1.75*(f.y<0.?-1.:1.)),q=p-o0; float r=length(q),a=q.x/max(abs(q.y),.05); float sh=.5+.5*fbm(vec2(a*2.6+seed,T*.1))+.35*(fbm(vec2(a*7.+3.,T*.07+seed))-.5); float cone=exp(-pow(a*.95,2.)); float v=cone*pow(sh,1.6)*exp(-r*.34)*2.1; v+=.1*fbm(p*1.6+vec2(T*.12,-T*.05))*cone; c=mix(lin(C[0])*.75,ramp(.2+v*.8),clamp(v*1.1,0.,1.)); }
  else if(kind==3){ vec2 q=(p-vec2(f.x*.5,.3))*vec2(.6,.8); float spot=exp(-dot(q,q)*1.1); float fl=smoothstep(-.28,-1.05,p.y); c=mix(lin(C[0]),lin(C[2]),spot*.85); c=mix(c,lin(C[3]),pow(spot,3.5)*.42); c*=mix(1.,.62,smoothstep(-.05,-.42,p.y)); vec2 k=(p-vec2(0.,-.92))*vec2(.62,1.9); c=mix(c,mix(lin(C[1]),lin(C[3]),.4),exp(-dot(k,k)*1.5)*.62*fl); }
  else if(kind==4){ float s=26.; vec2 g=p*s*.5; vec2 i=floor(g)+.5; float w=sin(length(i/s*2.-f)*7.-T*2.6)*.5+.5; w*=exp(-length(i/s*2.-f)*.55); float d=length(fract(g)-.5); float m=smoothstep(.09+w*.27+.05,.09+w*.27-.03,d); vec3 b=mix(lin(C[0]),lin(C[1]),fbm(p*.6+T*.06+seed)*.75); c=mix(b,ramp(.55+w*.45),m*(.16+w*.84)); }
  else if(kind==5){ float r=length((p-f)*vec2(.8,1.)); float n=fbm(p*1.1+vec2(T*.1,seed))*.5; float a=exp(-pow(max(r-.15,0.)*1.12+n*.5,2.)*1.7); float rim=exp(-pow((r-1.05-n*.45)*3.2,2.)); c=mix(lin(C[0]),ramp(.3+a*.7),a)+lin(C[2])*rim*.38; }
  else { c=mix(lin(C[0])*.6,lin(C[0]),uv.y); for(int i=0;i<6;i++){ float k=float(i),x=p.x*(.62+k*.06); float l=.78-k*.34+.3*sin(x*1.5+T*(.26+k*.03)+k*1.3+seed)+.12*sin(x*3.1-T*.2+k*2.7); float d=l-p.y; float m=smoothstep(-.004,.006,d); vec3 q=ramp(.95-k*.15)*(.42+.85*exp(-max(d,0.)*2.3)); q+=lin(C[3])*exp(-max(d,0.)*46.)*.16; c*=1.-.45*exp(-max(-d,0.)*5.)*(1.-m); c=mix(c,q,m); } }
  c*=1.-.3*pow(length((uv-.5)*vec2(1.,.92))*1.25,2.6); c*=dim;
  c=pow(max(c,0.),vec3(1./2.2)); float g=(h1(gl_FragCoord.xy+fract(floor(T*24.)*.137)*91.)+h1(gl_FragCoord.yx+fract(floor(T*24.)*.071)*57.)-1.); c+=g*grain*(.5+.5*(1.-abs(dot(c,vec3(.333))*2.-1.)));
  o=vec4(clamp(c,0.,1.),1.); }`
  let gl = null, cv = null, U = {}
  function boot(W, H) {
    if (!cv) { cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return false
      const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x }
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,0,1); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr); gl.bindVertexArray(gl.createVertexArray())
      for (const n of ['R', 'T', 'seed', 'grain', 'dim', 'kind', 'C', 'at']) U[n] = gl.getUniformLocation(pr, n) }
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
  window.Grounds = { KINDS, hex, rgb, four,
    make(host, g, W, H) {
      if (!boot(W, H)) { host.style.background = g.colours[0]; return () => {} }
      const c = document.createElement('canvas'); c.width = W; c.height = H; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; host.append(c)
      const x = c.getContext('2d', { alpha: false }), pal = four(g.colours), kind = Math.max(0, KINDS.indexOf(g.kind)), at = g.at || [0.5, 0.5]
      return t => { gl.uniform2f(U.R, W, H); gl.uniform1f(U.T, t * (g.speed ?? 1) + (g.start || 0)); gl.uniform1f(U.seed, g.seed || 0); gl.uniform1f(U.grain, g.grain ?? 0.045); gl.uniform1f(U.dim, g.dim ?? 1); gl.uniform1i(U.kind, kind); gl.uniform3fv(U.C, pal.flat()); gl.uniform2f(U.at, at[0], 1 - at[1])
        gl.drawArrays(gl.TRIANGLES, 0, 3); x.drawImage(cv, 0, 0) }
    } }
})()
