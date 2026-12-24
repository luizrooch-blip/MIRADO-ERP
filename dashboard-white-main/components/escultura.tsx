"use client";
import { clsx } from "clsx";
import { useEffect, useRef, useState } from "react";

const VERTICE = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

// A peça é uma conta, não um modelo 3D: cada ponto da tela lança um raio, acha a superfície ondulada,
// atravessa o vidro e busca a luz de um estúdio imaginário (céu cinza, janelas e arcos brancos).
const PINTURA = `#version 300 es
precision highp float;
uniform vec2 uTela, uPonteiro;
uniform float uTempo, uEscuro;
out vec4 cor;

mat2 giro(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}

float junta(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*h*k*(1./6.);}
// Um miolo e quatro bolhas que dançam em volta, colados uns nos outros.
float forma(vec3 p){
  float t=uTempo*.5;
  vec3 a=normalize(vec3(.94+.3*sin(t),.35*cos(t*.8),-.33+.4*sin(t*.7)))*(.60+.08*sin(t*1.1)),
       b=normalize(vec3(-.47+.3*cos(t*.9),.35+.3*sin(t*.6),.82))*(.58+.08*cos(t*.9)),
       c=normalize(vec3(-.47,.35+.35*cos(t*.75+1.),-.82+.3*sin(t)))*(.60+.08*sin(t*.8+2.)),
       e=normalize(vec3(.3*sin(t*.65),-1.,.3*cos(t*.85)))*(.62+.08*cos(t*1.05+1.));
  float d=length(p)-.56;
  d=junta(d,length(p-a)-.38,1.15);
  d=junta(d,length(p-b)-.38,1.15);
  d=junta(d,length(p-c)-.38,1.15);
  d=junta(d,length(p-e)-.38,1.15);
  return d*.92;
}
vec3 face(vec3 p){
  vec2 e=vec2(.0025,-.0025);
  return normalize(e.xyy*forma(p+e.xyy)+e.yyx*forma(p+e.yyx)+e.yxy*forma(p+e.yxy)+e.xxx*forma(p+e.xxx));
}
float faixa(float v,float meio,float larg,float suave){return 1.-smoothstep(larg,larg+suave,abs(v-meio));}

float caixa(vec3 d,vec3 j,vec2 lado,float suave){
  j=normalize(j);vec3 u=normalize(cross(vec3(0,1,0),j)),v=cross(j,u);
  vec2 q=abs(vec2(dot(d,u),dot(d,v)))-lado;
  return step(0.,dot(d,j))*(1.-smoothstep(0.,suave,length(max(q,0.))));
}
// O estúdio: parede cinza, um arco e janelas brancas.
float luz(vec3 d){
  float s=mix(.82,.62,smoothstep(-.5,.5,d.y));
  s=mix(s,mix(.26,.12,smoothstep(-.5,.5,d.y)),uEscuro);
  vec3 c=normalize(vec3(.12,.10,-1.));
  float a=acos(clamp(dot(d,c),-1.,1.)),g=mix(1.,1.15,uEscuro);
  s+=g*mix(.52,.70,uEscuro)*exp(-pow((a-.50)/.060,2.));
  s+=g*mix(.12,.26,uEscuro)*exp(-pow((a-.52)/.19,2.));
  s+=g*mix(.34,.80,uEscuro)*caixa(d,vec3(.75,.35,-.35),vec2(.10,.26),.30);
  s+=g*mix(.26,.60,uEscuro)*caixa(d,vec3(-.85,-.10,-.10),vec2(.05,.28),.34);
  s-=.22*caixa(d,vec3(-.35,.75,-.40),vec2(.22,.10),.40)*(1.-uEscuro);
  return s;
}

void main(){
  vec2 uv=(gl_FragCoord.xy*2.-uTela)/min(uTela.x,uTela.y);
  vec3 ro=vec3(0,0,4.2),rd=normalize(vec3(uv*.345,-1.));
  // Gira a câmera e a luz fica parada: é o que faz o brilho correr pela peça.
  float gy=uTempo*.28+uPonteiro.x*.5, gx=.35*sin(uTempo*.21)+uPonteiro.y*.4;
  vec3 o=ro,r=rd;
  o.yz*=giro(gx);r.yz*=giro(gx);o.xz*=giro(gy);r.xz*=giro(gy);

  float b=dot(o,r),h=b*b-dot(o,o)+1.75;
  if(h<0.){cor=vec4(0.);return;}
  float t=-b-sqrt(h),fim=-b+sqrt(h),perto=1e3;
  bool bateu=false;vec3 p,q=o+r*t;
  for(int i=0;i<84;i++){p=o+r*t;float d=forma(p);if(d/t<perto){perto=d/t;q=p;}if(d<.0009){bateu=true;break;}t+=d;if(t>fim)break;}
  float pix=.345*2./min(uTela.x,uTela.y);
  float alfa=bateu?1.:1.-smoothstep(0.,pix*.9,perto);
  if(alfa<=0.){cor=vec4(0.);return;}

  if(!bateu)p=q;
  vec3 n=face(p);
  float fres=pow(1.-clamp(-dot(n,r),0.,1.),3.2);
  vec3 w=refract(r,n,1./1.28),x=p-n*.03;
  for(int i=0;i<34;i++){float d=-forma(x);if(d<.0015&&i>2)break;x+=w*max(d,.006);}
  vec3 m=-face(x),s=refract(w,m,1.28);
  // Onde a luz não sai, ela volta para dentro; a passagem é suave, para não riscar a peça.
  float cw=dot(w,m),k=1.-1.28*1.28*(1.-cw*cw);
  s=normalize(mix(reflect(w,m),s,smoothstep(0.,.40,k)));
  vec3 f=reflect(r,n);
  // De volta ao estúdio.
  s.xz*=giro(-gy);s.yz*=giro(-gx);f.xz*=giro(-gy);f.yz*=giro(-gx);
  vec3 nm=n;nm.xz*=giro(-gy);nm.yz*=giro(-gx);

  float frente=clamp(nm.z,0.,1.);

  float v=luz(s);
  // Sombra no alto e luz na base, como uma peça iluminada por baixo.
  float alto=smoothstep(-.05,.95,nm.y+.12*nm.x);
  v-=mix(.62,.20,uEscuro)*alto*(1.-.50*frente);
  v-=.14*smoothstep(.2,1.,-nm.x)*(1.-frente)*(1.-uEscuro);
  // Reflexos na face da frente.
  v+=.40*caixa(f,vec3(.52,.44,.73),vec2(.10,.06),.42);
  v+=.26*caixa(f,vec3(.85,-.40,.30),vec2(.05,.22),.50);
  // Borda.
  v+=fres*mix(.34,.16,uEscuro)*smoothstep(.2,-.7,nm.y);
  v-=fres*.20*smoothstep(-.1,.7,nm.y)*(1.-uEscuro);
  v=clamp(v,0.,1.04);
  float opaco=mix(.93,.88,uEscuro);
  cor=vec4(vec3(v),1.)*alfa*opaco;
}`;

function montar(gl: WebGL2RenderingContext) {
  const prog = gl.createProgram();
  for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, PINTURA]] as const) {
    const s = gl.createShader(tipo);
    if (!s) return null;
    gl.shaderSource(s, fonte); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) { if (process.env.NODE_ENV !== "production") console.warn(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  return { tela: u("uTela"), tempo: u("uTempo"), escuro: u("uEscuro"), ponteiro: u("uPonteiro") };
}

/** Peça de vidro que gira e muda de forma. Sem placa de vídeo, fica um desenho parado no lugar. */
export function Escultura({ className }: { className?: string }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [viva, setViva] = useState(false);
  useEffect(() => {
    const c = tela.current!;
    const gl = c.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
    let u = gl && montar(gl);
    if (!gl || !u) return;
    const calma = matchMedia("(prefers-reduced-motion: reduce)");
    let quadro = 0, antes = 0, tempo = 11.4, visivel = true, px = 0, py = 0, ax = 0, ay = 0, escuro = -1;
    const pintar = () => {
      const l = Math.round(c.clientWidth * Math.min(devicePixelRatio * 1.25, 2)), a = Math.round(c.clientHeight * Math.min(devicePixelRatio * 1.25, 2));
      if (!l || !a || !u) return;
      if (c.width !== l || c.height !== a) { c.width = l; c.height = a; gl.viewport(0, 0, l, a); }
      const alvo = document.documentElement.dataset.theme === "dark" ? 1 : 0;
      escuro = escuro < 0 || calma.matches ? alvo : escuro + (alvo - escuro) * 0.12;
      gl.uniform2f(u.tela, l, a); gl.uniform1f(u.tempo, tempo); gl.uniform1f(u.escuro, escuro); gl.uniform2f(u.ponteiro, ax, ay);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const passo = (agora: number) => {
      quadro = 0;
      // Depois de uma pausa, segue de onde parou.
      tempo += Math.min(0.05, (agora - (antes || agora)) / 1000); antes = agora;
      ax += (px - ax) * 0.05; ay += (py - ay) * 0.05;
      pintar(); seguir();
    };
    const seguir = () => { if (!quadro && visivel && !document.hidden && !calma.matches && u) quadro = requestAnimationFrame(passo); };
    const parar = () => { cancelAnimationFrame(quadro); quadro = 0; antes = 0; };
    const rever = () => { parar(); if (calma.matches) pintar(); else seguir(); };
    const mover = (e: PointerEvent) => { const r = c.getBoundingClientRect(); px = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / innerWidth * 2)); py = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / innerHeight * 2)); };
    const vista = new IntersectionObserver(([e]) => { visivel = e.isIntersecting; rever(); });
    const tamanho = new ResizeObserver(() => { if (calma.matches) pintar(); });
    const tema = new MutationObserver(() => { if (calma.matches) pintar(); });
    const perdeu = (e: Event) => { e.preventDefault(); parar(); u = null; setViva(false); };
    const voltou = () => { u = montar(gl); if (u) { setViva(true); rever(); } };
    vista.observe(c); tamanho.observe(c); tema.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    addEventListener("pointermove", mover, { passive: true }); document.addEventListener("visibilitychange", rever); calma.addEventListener("change", rever);
    c.addEventListener("webglcontextlost", perdeu); c.addEventListener("webglcontextrestored", voltou);
    pintar(); setViva(true);
    return () => {
      parar(); vista.disconnect(); tamanho.disconnect(); tema.disconnect();
      removeEventListener("pointermove", mover); document.removeEventListener("visibilitychange", rever); calma.removeEventListener("change", rever);
      c.removeEventListener("webglcontextlost", perdeu); c.removeEventListener("webglcontextrestored", voltou);
    };
  }, []);
  return (
    <div aria-hidden className={clsx("pointer-events-none relative", className)}>
      <span className="escultura-sombra" />
      {!viva && <span className="escultura-parada" />}
      <canvas ref={tela} className={clsx("absolute inset-0 size-full transition-opacity duration-500", viva ? "opacity-100" : "opacity-0")} />
    </div>
  );
}
