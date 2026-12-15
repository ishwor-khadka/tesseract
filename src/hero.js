// Hyperlane hero: an endless wireframe highway rendered at low resolution
// and passed through a 2-tone ordered dither for a retro print/terminal look.
import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Mesh,
  PlaneGeometry, ShaderMaterial, WebGLRenderTarget, NearestFilter,
  Color, Vector2, CircleGeometry, BoxGeometry, InstancedMesh, Object3D,
  MeshBasicMaterial, LinearSRGBColorSpace, DoubleSide,
} from 'three';

const canvas = document.getElementById('hero-canvas');
const host = canvas?.parentElement;

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

if (canvas && host && webglAvailable()) init();

function init() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PIXEL = 3; // size of one "retro pixel" in CSS pixels

  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);

  // ---------- scene ----------
  const scene = new Scene();
  scene.background = new Color(0x000000);
  const camera = new PerspectiveCamera(62, 1, 0.1, 400);
  camera.position.set(0, 3.2, 6);
  camera.lookAt(0, 2.2, -40);

  const uniforms = { uTime: { value: 0 } };

  // Terrain: flat lane in the middle, rolling hills on both sides, scrolling grid.
  const terrain = new Mesh(
    new PlaneGeometry(160, 260, 160, 260),
    new ShaderMaterial({
      uniforms,
      side: DoubleSide, // swizzling the plane onto XZ flips its winding
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vGrid;
        varying float vDepth;
        varying float vH;
        float hills(vec2 p){
          return sin(p.x*0.21 + p.y*0.13) * cos(p.y*0.17 - p.x*0.09)
               + 0.5*sin(p.x*0.47 - p.y*0.31);
        }
        void main(){
          vec3 p = position.xzy;           // plane lies on XZ
          p.z -= 100.0;                    // push it ahead of the camera
          float z = p.z - uTime*9.0;       // world-scrolling coordinate
          float side = smoothstep(4.0, 14.0, abs(p.x));
          float h = (hills(vec2(p.x, z)) + 1.2) * 2.6 * side + side*side*abs(p.x)*0.12;
          p.y = h;
          vH = h;
          vGrid = vec2(p.x, z);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vGrid;
        varying float vDepth;
        varying float vH;
        float line(float c, float w){
          float f = abs(fract(c - 0.5) - 0.5) / fwidth(c);
          return 1.0 - clamp(f - w, 0.0, 1.0);
        }
        void main(){
          float g = max(line(vGrid.x/2.0, 0.6), line(vGrid.y/2.0, 0.6));
          // lane markings: dashed centre line + solid edges
          float lane = 0.0;
          if (abs(vGrid.x) < 0.18 && fract(vGrid.y/6.0) > 0.5) lane = 1.0;
          if (abs(abs(vGrid.x) - 4.0) < 0.12) lane = 1.0;
          float fog = clamp(1.0 - vDepth/170.0, 0.0, 1.0);
          float base = 0.05 + vH*0.025;
          float lum = (base + g*0.75 + lane) * fog;
          gl_FragColor = vec4(vec3(lum), 1.0);
        }`,
    })
  );
  terrain.material.extensions = { derivatives: true };
  scene.add(terrain);

  // Retro sun: striped disc on the horizon (encoded red -> accent colour in dither pass).
  const sun = new Mesh(
    new CircleGeometry(34, 64),
    new ShaderMaterial({
      uniforms,
      transparent: true,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        void main(){
          float y = vUv.y;
          // horizontal cuts that grow toward the bottom and drift downwards
          float bands = fract(y*14.0 + uTime*0.25);
          float cut = smoothstep(0.55, 0.0, y) ;
          if (bands < cut*0.9) discard;
          float shade = mix(0.55, 1.0, y);
          gl_FragColor = vec4(shade, 0.0, 0.0, 1.0);
        }`,
    })
  );
  sun.position.set(0, 16, -190);
  scene.add(sun);

  // Light packets travelling down the lanes (the "hyper" in hyperlane).
  const COUNT = 26;
  const packets = new InstancedMesh(new BoxGeometry(0.16, 0.06, 1.8), new MeshBasicMaterial({ color: 0xffffff }), COUNT);
  const dummy = new Object3D();
  const data = Array.from({ length: COUNT }, (_, i) => ({
    x: [-2.6, -1.2, 1.2, 2.6][i % 4],
    z: -Math.random() * 180,
    v: 18 + Math.random() * 26,
  }));
  scene.add(packets);

  // ---------- low-res target + dither pass ----------
  const target = new WebGLRenderTarget(1, 1, { minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true });
  // Raw sRGB values: the post shader writes straight to the screen.
  const raw = (hex) => new Color().setHex(hex, LinearSRGBColorSpace);
  const ink = raw(0x15130f);
  const paper = raw(0xefe7d6);
  const accent = raw(0xff5a1f);

  const post = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: {
        tScene: { value: target.texture },
        uRes: { value: new Vector2(1, 1) },
        uInk: { value: ink }, uPaper: { value: paper }, uAccent: { value: accent },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0);} `,
      fragmentShader: /* glsl */`
        uniform sampler2D tScene;
        uniform vec2 uRes;
        uniform vec3 uInk, uPaper, uAccent;
        varying vec2 vUv;
        float bayer4(vec2 p){
          int x = int(mod(p.x, 4.0)); int y = int(mod(p.y, 4.0));
          int i = x + y*4;
          float m[16];
          m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;
          m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
          for (int k=0;k<16;k++){ if (k==i) return (m[k]+0.5)/16.0; }
          return 0.5;
        }
        void main(){
          vec3 c = texture2D(tScene, vUv).rgb;
          vec2 px = floor(vUv * uRes);
          float t = bayer4(px);
          bool isSun = c.r > 0.2 && c.g < 0.05 && c.b < 0.05;
          float lum = isSun ? c.r : dot(c, vec3(0.299, 0.587, 0.114));
          vec3 hi = isSun ? uAccent : uPaper;
          vec3 col = lum > t ? hi : uInk;
          gl_FragColor = vec4(col, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    })
  );
  const postScene = new Scene();
  postScene.add(post);
  const postCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // ---------- sizing ----------
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    const lw = Math.max(1, Math.floor(w / PIXEL)), lh = Math.max(1, Math.floor(h / PIXEL));
    target.setSize(lw, lh);
    post.material.uniforms.uRes.value.set(lw, lh);
    camera.aspect = w / h;
    camera.fov = w < 700 ? 75 : 62;
    // On wide screens move the vanishing point right, leaving the left side calm for the headline.
    if (w > 900) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  // ---------- interaction ----------
  const pointer = { x: 0, y: 0 };
  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);

  // ---------- loop ----------
  let last = performance.now();
  let time = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (visible) {
      if (!reduceMotion) time += dt;
      uniforms.uTime.value = time;

      for (let i = 0; i < COUNT; i++) {
        const d = data[i];
        if (!reduceMotion) d.z += d.v * dt;
        if (d.z > 8) { d.z = -180 - Math.random() * 40; d.v = 18 + Math.random() * 26; }
        dummy.position.set(d.x, 0.08, d.z);
        dummy.updateMatrix();
        packets.setMatrixAt(i, dummy.matrix);
      }
      packets.instanceMatrix.needsUpdate = true;

      camera.position.x += (pointer.x * 1.6 - camera.position.x) * 0.04;
      camera.position.y += ((3.2 - pointer.y * 0.8) - camera.position.y) * 0.04;
      camera.lookAt(camera.position.x * 0.3, 2.2, -40);

      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  host.classList.add('is-live');
}
