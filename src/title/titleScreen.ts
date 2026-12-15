import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CITIES } from '../config/cities';
import { GAME_TITLE } from '../config/game';
import { t } from '../i18n';
import type { GameState } from '../sim/types';
import { esc } from '../ui/html';
import { I } from '../ui/icons';
import { dayOf, fmtMoney } from '../util/format';
import { Room, SCREEN_DIM } from './room';
import { sound } from '../audio/engine';
import { BOOT } from './textures';
import { safeBloom } from '../render/safeShading';

/**
 * The title screen: the game's name and a menu (new game, load game) over a slowly breathing shot
 * of a dark study. Choosing one sends the camera into the laptop on the desk; as the screen fills
 * the view, the page takes over with the same boot screen while the game loads behind it, then
 * fades to the VelvetOS desktop.
 */

export type TitleChoice = 'new' | 'load';

/** Where the camera rests, looking at the desk. */
const REST = { pos: new THREE.Vector3(1.12, 1.72, 3.35), look: new THREE.Vector3(1.38, 0.92, 0.3), fov: 46 };
/** On a screen held upright (a phone): how far the view widens, and how far it turns to the laptop. */
const PORTRAIT = { aspect: 0.8, maxFov: 66, shift: 0.32 };
const DIVE_FOV = 34;
const DIVE_SECONDS = 2.8;
const BLOOM = 0.42;

/** Film grain and a vignette, applied last. */
const GrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 1 }, uGrain: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVig;
    uniform float uGrain;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = (vUv - 0.5) * vec2(1.0, 1.15);
      c.rgb *= mix(1.0, smoothstep(0.95, 0.25, length(d)), uVig * 0.85);
      c.rgb += (hash(vUv * 1000.0 + fract(uTime * 7.3) * 50.0) - 0.5) * 0.045 * uGrain;
      gl_FragColor = c;
    }`,
};

const ease3 = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOut = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

interface Dive {
  t: number;
  speed: number;
  p0: THREE.Vector3;
  pm: THREE.Vector3;
  p1: THREE.Vector3;
  look0: THREE.Vector3;
  fov0: number;
}

export class TitleScreen {
  private root: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grain: ShaderPass;
  private camera = new THREE.PerspectiveCamera(REST.fov, 1, 0.02, 60);
  private room = new Room();
  private raf = 0;
  private last = 0;
  private time = 0;
  private look = REST.look.clone();
  private mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private dive: Dive | null = null;
  private chosen: TitleChoice | null = null;
  private resolveRun: ((c: TitleChoice) => void) | null = null;
  private filledAt = 0;
  private bootEl: HTMLElement;
  private logoEl: HTMLElement;
  private spinEl: HTMLElement;
  private onResize = () => this.resize();
  /** The room's sound: the city through the window, the neon's hum. */
  private roomTone = sound.loop('amb.room');
  private hovered: Element | null = null;

  constructor(private save: GameState | null) {
    this.root = document.createElement('div');
    this.root.className = 'ttl';
    this.root.innerHTML = this.html();
    document.body.appendChild(this.root);
    const $ = (sel: string) => this.root.querySelector<HTMLElement>(sel)!;
    this.bootEl = $('.ttl-boot');
    this.logoEl = $('.ttl-logo');
    this.spinEl = $('.ttl-spin');

    const canvas = $('.ttl-cv') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.room.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM, 0.5, 0.62);
    safeBloom(this.bloom);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grain = new ShaderPass(GrainShader);
    this.composer.addPass(this.grain);

    this.resize();
    window.addEventListener('resize', this.onResize);
    this.root.addEventListener('pointermove', (e) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
    });
    this.root.addEventListener('pointerover', (e) => {
      const item = (e.target as HTMLElement).closest('.ttl-item:not(:disabled)');
      if (item && item !== this.hovered && !this.chosen) sound.play('title.hover');
      this.hovered = item;
    });
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('keydown', (e) => this.onKey(e));

    this.camera.position.copy(REST.pos);
    this.camera.lookAt(this.look);
    this.last = performance.now();
    this.raf = requestAnimationFrame((now) => this.frame(now));
    // Focus the likeliest choice, so Enter starts it.
    const first = this.root.querySelector<HTMLButtonElement>(this.save ? '[data-act="load"]' : '[data-act="new"]');
    first?.focus({ preventScroll: true });
  }

  /** Waits for the player's choice; resolves once the camera is inside the laptop's screen. */
  run(): Promise<TitleChoice> {
    return new Promise((resolve) => (this.resolveRun = resolve));
  }

  /** The game is ready underneath: fade the boot screen away and free the room. */
  async finish(): Promise<void> {
    const shown = performance.now() - this.filledAt;
    if (shown < 900) await new Promise((r) => setTimeout(r, 900 - shown));
    this.root.classList.add('out');
    // The desktop appears: VelvetOS's startup sound.
    sound.play('os.boot');
    await new Promise((r) => setTimeout(r, 850));
    this.dispose();
  }

  // ------------------------------------------------------------ page

  private html(): string {
    const s = this.save;
    const words = GAME_TITLE.split(' ');
    const where = s
      ? t('Day {day} · {city} · {cash}', { day: dayOf(s.minute), city: t(CITIES[s.currentCityId]?.name ?? ''), cash: fmtMoney(s.cash) })
      : t('No saved game');
    return `
      <canvas class="ttl-cv"></canvas>
      <div class="ttl-shade"></div>
      <div class="ttl-ui">
        <h1 class="ttl-title" aria-label="${esc(GAME_TITLE)}">${words.map((w, i) => `<span class="ttl-w ttl-w${i + 1}">${esc(w)}</span>`).join('')}</h1>
        <div class="ttl-rule"></div>
        <nav class="ttl-menu">
          <button class="ttl-item" data-act="new"><span class="ttl-l">${esc(t('New game'))}</span></button>
          <button class="ttl-item" data-act="load"${s ? '' : ' disabled'}><span class="ttl-l">${esc(t('Load game'))}</span><span class="ttl-sub">${esc(where)}</span></button>
        </nav>
        <div class="ttl-confirm" hidden>
          <p class="ttl-q">${esc(t('Start a new game?'))}</p>
          <p class="ttl-note">${esc(t('Your saved game will be lost: {where}.', { where }))}</p>
          <div class="ttl-row">
            <button class="ttl-item" data-act="new-yes"><span class="ttl-l">${esc(t('Start new game'))}</span></button>
            <button class="ttl-item" data-act="cancel"><span class="ttl-l">${esc(t('Cancel'))}</span></button>
          </div>
        </div>
      </div>
      <div class="ttl-boot"><div class="ttl-logo">${I.logo}</div></div>
      <div class="ttl-spin"></div>
      <div class="ttl-curtain"></div>`;
  }

  private onClick(e: MouseEvent) {
    // A click during the dive hurries it along.
    if (this.dive) {
      this.dive.speed = 3;
      return;
    }
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'new' && this.save) {
      sound.play('title.select');
      this.confirm(true);
    } else if (act === 'new' || act === 'new-yes') this.start('new');
    else if (act === 'load' && this.save) this.start('load');
    else if (act === 'cancel') {
      sound.play('title.back');
      this.confirm(false);
    }
  }

  private onKey(e: KeyboardEvent) {
    if (this.dive) {
      this.dive.speed = 3;
      return;
    }
    if (e.key === 'Escape' && this.root.querySelector('.ttl-confirm:not([hidden])')) {
      sound.play('title.back');
      this.confirm(false);
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const open = this.root.querySelector('.ttl-confirm:not([hidden])') ? '.ttl-confirm' : '.ttl-menu';
    const items = [...this.root.querySelectorAll<HTMLButtonElement>(`${open} .ttl-item:not(:disabled)`)];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
    if (next && next !== document.activeElement) sound.play('title.hover');
    next?.focus();
    e.preventDefault();
  }

  private confirm(on: boolean) {
    const menu = this.root.querySelector<HTMLElement>('.ttl-menu')!;
    const box = this.root.querySelector<HTMLElement>('.ttl-confirm')!;
    menu.hidden = on;
    box.hidden = !on;
    this.root.querySelector<HTMLButtonElement>(on ? '[data-act="cancel"]' : '[data-act="new"]')?.focus();
  }

  // ------------------------------------------------------------ the dive

  private start(choice: TitleChoice) {
    if (this.chosen) return;
    this.chosen = choice;
    this.root.classList.add('go');
    (document.activeElement as HTMLElement | null)?.blur();
    this.room.screenTex.startBoot();
    sound.play('title.select');
    // The room's sound is drawn into the screen with the camera.
    if (!this.still) sound.play('title.dive');
    this.roomTone.stop(this.still ? 0.5 : DIVE_SECONDS * 0.85);
    if (this.still) {
      // No camera move for players who asked for less motion: the boot screen just fades in.
      Object.assign(this.bootEl.style, { left: '0', top: '0', width: '100vw', height: '100vh' });
      const px = window.innerHeight * BOOT.logo;
      this.logoEl.style.width = this.logoEl.style.height = `${px}px`;
      this.setBootGlow(window.innerHeight);
      this.bootEl.style.transition = 'opacity .5s ease';
      this.bootEl.style.opacity = '1';
      setTimeout(() => this.filled(), 550);
      return;
    }
    const S = this.room.screen;
    const tan = Math.tan(THREE.MathUtils.degToRad(DIVE_FOV) / 2);
    // Close enough that the screen covers the whole view, whatever the window's shape.
    const d = Math.min(S.height / (2 * tan), S.width / (2 * tan * this.camera.aspect)) * 0.96;
    this.dive = {
      t: 0,
      speed: 1,
      p0: this.camera.position.clone(),
      pm: S.center.clone().addScaledVector(S.normal, 0.8).addScaledVector(S.up, 0.05),
      p1: S.center.clone().addScaledVector(S.normal, d),
      look0: this.look.clone(),
      fov0: this.camera.fov,
    };
  }

  private updateDive(dt: number) {
    const dv = this.dive!;
    dv.t += (dt * dv.speed) / DIVE_SECONDS;
    const u = Math.min(1, dv.t);
    const e = ease3(u);
    const S = this.room.screen;
    // A curve that arrives square-on to the screen.
    const a = (1 - e) * (1 - e);
    const b = 2 * (1 - e) * e;
    const c = e * e;
    this.camera.position.set(
      a * dv.p0.x + b * dv.pm.x + c * dv.p1.x,
      a * dv.p0.y + b * dv.pm.y + c * dv.p1.y,
      a * dv.p0.z + b * dv.pm.z + c * dv.p1.z,
    );
    const turn = easeOut(u * 1.5);
    this.look.lerpVectors(dv.look0, S.center, turn);
    this.camera.up.set(0, 1, 0).lerp(S.up, turn).normalize();
    this.camera.fov = dv.fov0 + (DIVE_FOV - dv.fov0) * e;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.look);
    this.room.setPixelScale(this.pixelScale());

    // The film look gives way, so the screen reads exactly as the page that replaces it.
    const clear = smooth(0.55, 0.95, u);
    this.grain.uniforms.uVig.value = 1 - clear;
    this.grain.uniforms.uGrain.value = 1 - clear;
    this.bloom.strength = BLOOM * (1 - clear);
    this.room.screenMat.color.setScalar(SCREEN_DIM + (1 - SCREEN_DIM) * clear);
    const fade = smooth(0.8, 1, u);
    if (fade > 0) this.trackScreen(fade);
    if (u >= 1) {
      this.dive = null;
      this.filled();
    }
  }

  /** Lays the page's boot screen exactly over the laptop's, as the camera sees it. */
  private trackScreen(opacity: number) {
    const S = this.room.screen;
    const W = window.innerWidth;
    const H = window.innerHeight;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const v = new THREE.Vector3();
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      v.copy(S.center)
        .addScaledVector(S.right, (sx * S.width) / 2)
        .addScaledVector(S.up, (sy * S.height) / 2)
        .project(this.camera);
      const px = (v.x * 0.5 + 0.5) * W;
      const py = (-v.y * 0.5 + 0.5) * H;
      x0 = Math.min(x0, px);
      x1 = Math.max(x1, px);
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py);
    }
    const h = y1 - y0;
    Object.assign(this.bootEl.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${h}px`, opacity: opacity.toFixed(3) });
    this.logoEl.style.width = this.logoEl.style.height = `${h * BOOT.logo}px`;
    this.setBootGlow(h);
    this.spinEl.style.top = `${y0 + h / 2 + h * BOOT.logo * 0.85}px`;
  }

  private setBootGlow(h: number) {
    this.bootEl.style.background = `radial-gradient(circle ${h * BOOT.glowR}px at 50% 50%, ${BOOT.glow}, rgba(255, 92, 147, 0)), ${BOOT.bg}`;
  }

  /** The screen fills the view: stop drawing the room and hand over to the game. */
  private filled() {
    this.filledAt = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.root.querySelector<HTMLElement>('.ttl-cv')!.style.visibility = 'hidden';
    this.bootEl.style.opacity = '1';
    if (!this.still) {
      // Keep drifting in a little while the game loads.
      const r = this.bootEl.getBoundingClientRect();
      this.bootEl.style.transformOrigin = `${window.innerWidth / 2 - r.left}px ${window.innerHeight / 2 - r.top}px`;
      this.bootEl.classList.add('push');
    }
    if (this.still) this.spinEl.style.top = `${window.innerHeight * (0.5 + BOOT.logo * 0.85)}px`;
    this.root.classList.add('booting');
    // Let the boot screen paint before the game's (blocking) setup starts.
    requestAnimationFrame(() => setTimeout(() => this.resolveRun?.(this.chosen!), 30));
  }

  // ------------------------------------------------------------ frame

  private frame(now: number) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    sound.update(dt);
    this.room.update(this.time, dt);
    if (this.dive) this.updateDive(dt);
    else if (!this.chosen || this.still) this.rest(dt);
    this.grain.uniforms.uTime.value = this.time;
    this.composer.render();
    if (this.raf) this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  /** A hand-held drift, and a little parallax with the mouse. */
  private rest(dt: number) {
    const m = this.mouse;
    const k = 1 - Math.exp(-dt * 2.5);
    m.sx += (m.x - m.sx) * k;
    m.sy += (m.y - m.sy) * k;
    const t = this.time;
    const amp = this.still ? 0 : 1;
    const cam = this.camera;
    cam.position.set(
      REST.pos.x + amp * ((Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.73 + 1.3) * 0.4) * 0.022 + m.sx * 0.06),
      REST.pos.y + amp * ((Math.sin(t * 0.27 + 0.5) * 0.6 + Math.sin(t * 0.61 + 2.1) * 0.4) * 0.014 - m.sy * 0.035),
      REST.pos.z + amp * Math.sin(t * 0.13 + 0.7) * 0.05,
    );
    this.look.set(
      REST.look.x + this.portraitShift() + amp * (Math.sin(t * 0.23 + 2) * 0.012 + m.sx * 0.02),
      REST.look.y + amp * Math.sin(t * 0.19 + 1) * 0.008,
      REST.look.z,
    );
    cam.up.set(0, 1, 0);
    cam.lookAt(this.look);
    cam.rotateZ(amp * Math.sin(t * 0.21 + 0.4) * 0.004);
  }

  /** Held upright (a phone), the camera turns a little towards the laptop, which would be off the edge. */
  private portraitShift(): number {
    return this.camera.aspect < 1 ? PORTRAIT.shift * Math.min(1, (1 - this.camera.aspect) / 0.5) : 0;
  }

  /**
   * The field of view: wider on a screen held upright, so the desk and the laptop still fit
   * across it (the same width of room as a screen about 3:4 would show, up to a limit).
   */
  private restFov(): number {
    const a = this.camera.aspect;
    if (a >= PORTRAIT.aspect) return REST.fov;
    const half = Math.tan(THREE.MathUtils.degToRad(REST.fov / 2)) * (PORTRAIT.aspect / a);
    return Math.min(PORTRAIT.maxFov, THREE.MathUtils.radToDeg(2 * Math.atan(half)));
  }

  private pixelScale(): number {
    const h = this.renderer.domElement.height;
    return h / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    if (!this.dive) this.camera.fov = this.restFov();
    this.camera.updateProjectionMatrix();
    this.room.setPixelScale(this.pixelScale());
  }

  private dispose() {
    this.roomTone.stop();
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.room.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const x of mats) {
        (x as THREE.MeshStandardMaterial).map?.dispose();
        x.dispose();
      }
    });
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.root.remove();
  }
}
