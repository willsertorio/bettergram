// Céu animado do popup: um único retângulo em WebGL puro, com nuvens de ruído fractal.
// As cores acompanham a hora local, com transição suave entre os momentos do dia.
(() => {
  'use strict';

  const pop = document.getElementById('pop');
  const canvas = document.getElementById('sky');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const P = {
    noite: { top: [.02, .04, .13], bot: [.09, .13, .30], cloud: [.42, .47, .62], shade: [.09, .11, .22], stars: 1 },
    amanhecer: { top: [.33, .42, .74], bot: [1, .76, .66], cloud: [1, .94, .9], shade: [.79, .6, .66], stars: 0 },
    dia: { top: [.18, .48, .89], bot: [.71, .85, .97], cloud: [1, 1, 1], shade: [.68, .76, .88], stars: 0 },
    tarde: { top: [.30, .34, .70], bot: [1, .62, .45], cloud: [1, .9, .8], shade: [.78, .5, .55], stars: 0 },
    crepusculo: { top: [.08, .09, .25], bot: [.48, .32, .48], cloud: [.62, .52, .62], shade: [.22, .18, .32], stars: .5 },
  };
  const KEYS = [
    [0, 'noite'], [5, 'noite'], [6.5, 'amanhecer'], [8.5, 'dia'], [16.5, 'dia'],
    [18, 'tarde'], [19.3, 'crepusculo'], [20.5, 'noite'], [24, 'noite'],
  ];
  const COLORS = ['top', 'bot', 'cloud', 'shade'];
  const COVER = 0.5;

  const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);

  function skyAt(h) {
    let i = 0;
    while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
    const [h0, a] = KEYS[i];
    const [h1, b] = KEYS[i + 1];
    let k = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
    k = k * k * (3 - 2 * k);
    const A = P[a];
    const B = P[b];
    const out = { stars: A.stars + (B.stars - A.stars) * k };
    for (const f of COLORS) out[f] = mix(A[f], B[f], k);
    return out;
  }

  const nowHour = () => {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  };

  const VERT = 'attribute vec2 pos;void main(){gl_Position=vec4(pos,0.,1.);}';
  const FRAG = `
precision highp float;
uniform float t,cover,stars;uniform vec2 res;uniform vec3 top,bot,cloud,shade;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){v+=a*n(p);p=m*p;a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/res;
  vec2 p=vec2(uv.x*res.x/res.y,uv.y*1.25)*2.4;
  vec2 drift=vec2(t*.045,t*.006);
  vec2 q=vec2(fbm(p+drift*.6),fbm(p+vec2(5.2,1.3)-drift*.4));
  float d=fbm(p*.9+q*1.3+drift);
  float sh=fbm(p*.9+q*1.3+drift+vec2(-.06,.09));
  float th=1.-cover;
  float c=smoothstep(th-.02,th+.28,d);
  float lit=clamp(.55+(d-sh)*5.,0.,1.);
  vec3 sky=mix(bot,top,smoothstep(0.,1.,uv.y));
  vec3 col=mix(shade,cloud,lit);
  col=mix(col,cloud,smoothstep(th+.15,th+.45,d)*.5);
  float st=step(.9965,h(floor(gl_FragCoord.xy/2.)))*stars*(1.-c)*smoothstep(.2,.9,uv.y);
  st*=.6+.4*sin(t*2.+h(floor(gl_FragCoord.xy/2.)+3.)*40.);
  gl_FragColor=vec4(mix(sky,col,c*.96)+st,1.);
}`;

  let gl = null;
  let loc = {};
  let time = 0;
  let current = skyAt(nowHour());

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }

  function init() {
    gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return false;
    try {
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const pos = gl.getAttribLocation(prog, 'pos');
      gl.enableVertexAttribArray(pos);
      gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
      for (const name of ['t', 'cover', 'stars', 'res', ...COLORS]) loc[name] = gl.getUniformLocation(prog, name);
      return true;
    } catch (e) {
      console.warn('[Bettergram] Céu animado indisponível:', e.message);
      gl = null;
      return false;
    }
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (gl) gl.viewport(0, 0, w, h);
  }

  function draw() {
    if (!gl) return;
    gl.uniform1f(loc.t, time);
    gl.uniform1f(loc.cover, COVER);
    gl.uniform1f(loc.stars, current.stars);
    gl.uniform2f(loc.res, canvas.width, canvas.height);
    for (const f of COLORS) gl.uniform3fv(loc[f], current[f]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  const css = (c) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;

  function setHour(h) {
    current = skyAt(h);
    const lum = current.top[0] * .3 + current.top[1] * .59 + current.top[2] * .11;
    pop.classList.toggle('night', lum < .2);
    // Sem WebGL, fica um degradê parado com as cores da hora.
    canvas.style.background = `linear-gradient(${css(current.top)}, ${css(current.bot)})`;
    if (still) draw();
  }

  // ?hora=21.5 força um horário, para conferir cada fase do céu.
  const forced = Number.parseFloat(new URLSearchParams(location.search).get('hora'));
  const hour = () => (Number.isFinite(forced) ? ((forced % 24) + 24) % 24 : nowHour());

  init();
  resize();
  setHour(hour());
  draw();
  new ResizeObserver(() => {
    resize();
    draw();
  }).observe(canvas);
  setInterval(() => setHour(hour()), 30000);

  if (gl && !still) {
    let last = performance.now();
    const loop = (now) => {
      // Depois de uma pausa (popup em segundo plano), não dá um salto nas nuvens.
      time += Math.min(0.1, (now - last) / 1000);
      last = now;
      draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
})();
