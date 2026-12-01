import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import * as THREE from 'three';

type PaperVariant = 'today' | 'insights' | 'goals';

const VARIANTS: { id: PaperVariant; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'insights', label: 'Insights' },
  { id: 'goals', label: 'Goals' },
];

function drawPocketPalGlassTexture(variant: PaperVariant): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1360;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Translucent frosted glass base
  const bgGrad = ctx.createLinearGradient(0, 0, 1024, 1360);
  bgGrad.addColorStop(0, 'rgba(24, 32, 28, 0.78)');
  bgGrad.addColorStop(0.5, 'rgba(17, 22, 19, 0.70)');
  bgGrad.addColorStop(1, 'rgba(27, 77, 65, 0.74)');

  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.roundRect(24, 24, 976, 1312, 56);
  ctx.fill();

  // Crisp glass inner border
  ctx.strokeStyle = 'rgba(82, 183, 146, 0.42)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Subtle top highlight sheen
  const sheen = ctx.createLinearGradient(0, 24, 0, 340);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.roundRect(28, 28, 968, 320, 52);
  ctx.fill();

  // Top status bar
  ctx.fillStyle = '#52b792';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText('POCKETPAL · V1.6.12', 76, 104);

  ctx.fillStyle = 'rgba(238, 243, 238, 0.65)';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('OFFLINE SQLITE', 948, 104);
  ctx.textAlign = 'left';

  if (variant === 'today') {
    ctx.fillStyle = '#eef3ee';
    ctx.font = '700 46px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Hello, Student.', 76, 178);

    // Translucent Forest Hero Card
    ctx.fillStyle = 'rgba(27, 77, 65, 0.62)';
    ctx.strokeStyle = 'rgba(82, 183, 146, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(72, 224, 880, 340, 34);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#96a59c';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('AVAILABLE THIS CYCLE', 112, 284);

    ctx.fillStyle = '#52b792';
    ctx.textAlign = 'right';
    ctx.fillText('Resets Dec 1', 912, 284);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 84px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('₹19,500.00', 112, 386);

    // Progress track
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.roundRect(112, 424, 800, 16, 8);
    ctx.fill();

    ctx.fillStyle = '#52b792';
    ctx.beginPath();
    ctx.roundRect(112, 424, 560, 16, 8);
    ctx.fill();

    ctx.fillStyle = '#c9d7d0';
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Base ₹20,000.00 + Extra ₹5,000.00', 112, 514);

    // Two metric glass cards
    const drawMetric = (x: number, title: string, value: string, sub: string) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.roundRect(x, 600, 422, 210, 28);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#96a59c';
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(title, x + 32, 654);

      ctx.fillStyle = '#eef3ee';
      ctx.font = '700 48px "JetBrains Mono", monospace';
      ctx.fillText(value, x + 32, 726);

      ctx.fillStyle = '#52b792';
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(sub, x + 32, 774);
    };

    drawMetric(72, 'Adaptive Room', '₹745.00', 'with zero-spend rollover');
    drawMetric(530, 'Daily Average', '₹319.00', 'spent this cycle');

    // Mini Spending Trend bars
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(72, 846, 880, 340, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#eef3ee';
    ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Spending Trend', 112, 906);

    const bars = [0.35, 0.55, 0.85, 0.25, 0.9, 0.45, 0.72, 0.5, 0.82, 0.38, 0.68, 0.6];
    bars.forEach((h, i) => {
      const bx = 122 + i * 66;
      const bh = h * 170;
      ctx.fillStyle = i === 4 ? '#c9975b' : '#52b792';
      ctx.beginPath();
      ctx.roundRect(bx, 1136 - bh, 34, bh, 10);
      ctx.fill();
    });
  } else if (variant === 'insights') {
    ctx.fillStyle = '#eef3ee';
    ctx.font = '700 46px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Patterns & Habits', 76, 178);

    // Mindful vs Impulse Card
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.strokeStyle = 'rgba(82, 183, 146, 0.35)';
    ctx.beginPath();
    ctx.roundRect(72, 232, 880, 310, 32);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#eef3ee';
    ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Mindful vs. Impulse', 112, 296);

    ctx.fillStyle = '#96a59c';
    ctx.font = '400 25px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Noticing how purchases feel without guilt.', 112, 344);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(112, 392, 800, 26, 13);
    ctx.fill();

    ctx.fillStyle = '#52b792';
    ctx.beginPath();
    ctx.roundRect(112, 392, 496, 26, 13);
    ctx.fill();

    ctx.fillStyle = '#eef3ee';
    ctx.font = '600 26px "JetBrains Mono", monospace';
    ctx.fillText('MINDFUL 62% · IMPULSE 38%', 112, 482);

    // Reflections breakdown
    const items = [
      { label: 'Needed', pct: 0.5, count: '13 (50%)' },
      { label: 'Spontaneous', pct: 0.27, count: '7 (27%)' },
      { label: 'Planned', pct: 0.12, count: '3 (12%)' },
      { label: 'Just Wanted It', pct: 0.12, count: '3 (12%)' },
    ];
    let ry = 590;
    for (const item of items) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.roundRect(72, ry, 880, 128, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#eef3ee';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(item.label, 112, ry + 54);

      ctx.fillStyle = '#96a59c';
      ctx.textAlign = 'right';
      ctx.font = '600 24px "JetBrains Mono", monospace';
      ctx.fillText(item.count, 912, ry + 54);
      ctx.textAlign = 'left';

      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.roundRect(112, ry + 80, 800, 12, 6);
      ctx.fill();

      ctx.fillStyle = '#52b792';
      ctx.beginPath();
      ctx.roundRect(112, ry + 80, 800 * item.pct, 12, 6);
      ctx.fill();

      ry += 152;
    }
  } else {
    ctx.fillStyle = '#eef3ee';
    ctx.font = '700 46px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Savings Goals', 76, 178);

    ctx.fillStyle = 'rgba(27, 77, 65, 0.62)';
    ctx.strokeStyle = 'rgba(82, 183, 146, 0.42)';
    ctx.beginPath();
    ctx.roundRect(72, 232, 880, 220, 32);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#96a59c';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('SAVINGS PROGRESS', 112, 294);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 66px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('₹2,800.00 saved', 112, 378);

    const goals = [
      { name: 'Wireless headphones', sub: '₹800.00 of ₹1,500.00', pct: 0.53, pctText: '53%' },
      { name: 'Emergency cushion', sub: '₹2,000.00 of ₹5,000.00', pct: 0.4, pctText: '40%' },
    ];
    let gy = 496;
    for (const g of goals) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.roundRect(72, gy, 880, 280, 30);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#eef3ee';
      ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(g.name, 112, gy + 74);

      ctx.fillStyle = '#52b792';
      ctx.textAlign = 'right';
      ctx.font = '700 34px "JetBrains Mono", monospace';
      ctx.fillText(g.pctText, 912, gy + 74);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#96a59c';
      ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(g.sub, 112, gy + 126);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.roundRect(112, gy + 168, 800, 18, 9);
      ctx.fill();

      ctx.fillStyle = '#52b792';
      ctx.beginPath();
      ctx.roundRect(112, gy + 168, 800 * g.pct, 18, 9);
      ctx.fill();

      gy += 320;
    }
  }

  // Footer watermark inside glass sheet
  ctx.fillStyle = 'rgba(238, 243, 238, 0.52)';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText('100% ON-DEVICE · NO BANK CREDENTIALS · CSV & JSON', 76, 1280);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const PAPER_VERTEX_SHADER = /* glsl */ `
  uniform float uBend;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  // Arc-length-preserving cylindrical bend with reconstructed normal
  void main() {
    vUv = uv;
    vec3 pos = position;
    vec3 nrm = normal;

    float k = uBend;
    if (abs(k) > 0.0005) {
      float theta = pos.x * k;
      float r = 1.0 / k;
      pos.x = sin(theta) * r;
      pos.z += (1.0 - cos(theta)) * r;

      // Reconstruct rotated normal
      nrm = normalize(vec3(sin(theta), 0.0, cos(theta)));
    }

    // Subtle organic suspended-glass breathing wave
    float flutter = sin(uv.y * 3.14159 + uTime * 1.1) * 0.035;
    pos.z += flutter;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * nrm);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const PAPER_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTexture;
  uniform vec2 uHoverUv;
  uniform float uHover;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vec4 tex = texture2D(uTexture, vUv);
    if (tex.a < 0.02) discard;

    vec3 N = normalize(vNormalView);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(vViewPos);

    // Fresnel glass rim glow (mint & warm paper edge reflection)
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    vec3 rimColor = mix(vec3(0.32, 0.72, 0.57), vec3(0.96, 0.96, 0.94), 0.45);

    // Interactive hover illumination spotlight on the glass
    float dist = distance(vUv, uHoverUv);
    float spot = smoothstep(0.45, 0.0, dist) * uHover;
    vec3 hoverGlow = vec3(0.32, 0.72, 0.57) * spot * 0.28 + vec3(1.0) * spot * 0.12;

    // Specular sheen from top-right studio light
    vec3 L = normalize(vec3(0.5, 0.8, 1.0));
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * 0.25;

    vec3 finalColor = tex.rgb + rimColor * fresnel * 0.45 + hoverGlow + vec3(spec);
    float finalAlpha = clamp(tex.a * (0.86 + 0.14 * fresnel + 0.08 * spot), 0.0, 0.98);

    gl_FragColor = vec4(finalColor, finalAlpha);
  }
`;

export function ThreeDPaperHero() {
  const prefersReduced = useReducedMotion() ?? false;
  const hostRef = useRef<HTMLDivElement>(null);
  const [variant, setVariant] = useState<PaperVariant>('today');
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);

  useEffect(() => {
    const tex = drawPocketPalGlassTexture(variant);
    if (materialRef.current) {
      textureRef.current?.dispose();
      textureRef.current = tex;
      materialRef.current.uniforms.uTexture.value = tex;
    } else {
      textureRef.current = tex;
    }
  }, [variant]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      50
    );
    camera.position.set(0, 0, 5.4);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const geometry = new THREE.PlaneGeometry(2.55, 3.38, 48, 64);
    const initialTex = textureRef.current ?? drawPocketPalGlassTexture(variant);
    textureRef.current = initialTex;

    const material = new THREE.ShaderMaterial({
      vertexShader: PAPER_VERTEX_SHADER,
      fragmentShader: PAPER_FRAGMENT_SHADER,
      uniforms: {
        uTexture: { value: initialTex },
        uBend: { value: 0.14 },
        uTime: { value: 0 },
        uHoverUv: { value: new THREE.Vector2(0.5, 0.5) },
        uHover: { value: 0 },
      },
      transparent: true,
      side: THREE.DoubleSide,
    });
    materialRef.current = material;

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let rotY = -0.18;
    let rotX = 0.06;
    let velY = 0;
    let velX = 0;
    let parallaxX = 0;
    let parallaxY = 0;
    let hoverTarget = 0;
    const hoverUvTarget = new THREE.Vector2(0.5, 0.5);

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (!prefersReduced) {
        parallaxX = pointerNdc.x * 0.16;
        parallaxY = pointerNdc.y * 0.12;
      }

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(mesh);
      if (hits.length > 0 && hits[0].uv) {
        hoverTarget = 1;
        hoverUvTarget.copy(hits[0].uv);
        if (!isDragging) renderer.domElement.style.cursor = 'grab';
      } else {
        hoverTarget = 0;
        if (!isDragging) renderer.domElement.style.cursor = 'default';
      }

      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        velY = dx * 0.012;
        velX = dy * 0.008;
        rotY += velY;
        rotX = THREE.MathUtils.clamp(rotX + velX, -0.55, 0.55);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
      renderer.domElement.style.cursor = hoverTarget > 0 ? 'grab' : 'default';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = requestAnimationFrame(animate);
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!isDragging) {
        rotY += velY;
        rotX = THREE.MathUtils.clamp(rotX + velX, -0.55, 0.55);
        velY *= 0.92;
        velX *= 0.92;

        // Nearest-turn settling
        const nearestTurn = Math.round(rotY / Math.PI) * Math.PI;
        rotY = THREE.MathUtils.lerp(rotY, nearestTurn + parallaxX, dt * 2.8);
        rotX = THREE.MathUtils.lerp(rotX, 0.04 - parallaxY, dt * 2.8);
      }

      mesh.rotation.y = rotY;
      mesh.rotation.x = rotX;

      const targetBend = prefersReduced
        ? 0.06
        : 0.14 + Math.min(Math.abs(velY) * 3.8, 0.42) + hoverTarget * 0.06;
      material.uniforms.uBend.value = THREE.MathUtils.lerp(
        material.uniforms.uBend.value,
        targetBend,
        dt * 6
      );
      material.uniforms.uTime.value = prefersReduced ? 0 : now * 0.001;
      material.uniforms.uHover.value = THREE.MathUtils.lerp(
        material.uniforms.uHover.value,
        hoverTarget,
        dt * 8
      );
      material.uniforms.uHoverUv.value.lerp(hoverUvTarget, dt * 12);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      geometry.dispose();
      material.dispose();
      textureRef.current?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      materialRef.current = null;
    };
  }, [prefersReduced]);

  return (
    <div className="relative mx-auto w-full max-w-[460px]">
      {/* Subtle ambient mint/forest halo behind the translucent 3D glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full bg-radial from-mint/25 via-forest/10 to-transparent blur-2xl"
      />

      <div
        ref={hostRef}
        className="relative aspect-[4/4.6] w-full overflow-hidden"
        aria-label="Translucent 3D PocketPal glass app preview. Drag to rotate or hover to illuminate."
      />

      {/* Variant switcher + interaction hint */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-2">
        <div
          role="group"
          aria-label="3D App UI screen"
          className="inline-flex rounded-lg border border-border-subtle bg-surface p-1 shadow-xs"
        >
          {VARIANTS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVariant(v.id)}
              className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                variant === v.id
                  ? 'bg-forest text-white'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] text-ink-muted">
          Drag to spin · Hover glass
        </span>
      </div>
    </div>
  );
}
