/**
 * THE UNDERWORLD'S MATERIALS (design/mata-nui/ONU_KORO_UNDERWORLD.md, "Engine"): everything under Onu-Wahi is lit
 * beforehand (tools/onu/city/world_light.py: the lightstones, the lamps, the lava, the pale growths), its light in the
 * corners' colours (square root of light over `max`), so each material is one unlit pass: a picture times that light,
 * its normal map read against a light from over the shoulder as a little relief, and the cave's haze.
 *
 *   land                    the cave itself: rock laid from the two sides a face looks to, trodden earth where people
 *                           walk (uv.x: how much), cobbles on the city's own ways (uv.y: metres to the way's edge)
 *   slab clay metal wood weave   a picture by its uv
 *   gold gem                no picture: its colour (the gold with the cavern's reflection)
 *   far                     what is far off: its colours alone
 *   glow lightstone         they shine themselves
 *   water fall lava         they move (update(t))
 */
import * as THREE from 'three';

const NOISE = `
  float hs(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }`;
const LAMP = 'normalize(vec3(.38, .80, .47))';

/** An unlit material whose colour is worked out by `body` (GLSL that sets diffuseColor), with world place and normal at hand. */
function made(key, { uniforms = {}, head = '', vary = '', body, place = false, defines = '', ...opt }) {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: true, ...opt });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    const V = `${place ? 'varying vec3 vW; varying vec3 vWN;' : ''} varying vec2 vU; ${vary}`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vU = uv;${place ? ' vW = (modelMatrix * vec4(position, 1.)).xyz; vWN = mat3(modelMatrix) * normal;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${defines}\n${V}\n${head}`)
      .replace('#include <color_fragment>', body);
  };
  m.customProgramCacheKey = () => `onu:${key}`;
  return m;
}

/**
 * The materials by name (the geometry's: geo.json `materials`), made as they are asked for.
 * @param {Object<string,{colour:THREE.Texture, normal:THREE.Texture}>} tex loader.js onuTextures
 * @param {{max:number, relief:number, land:object, glow:number, metalReflect:number}} cfg
 * @param {() => THREE.Texture} env the cavern a metal reflects
 */
export function underworldMaterials(tex, cfg, env) {
  const made_ = new Map(), time = { value: 0 };
  const white = (() => { const t = new THREE.DataTexture(new Uint8Array([150, 145, 138, 255]), 1, 1); t.needsUpdate = true; return t; })();
  const flat = (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
  const C = (n) => ({ value: (tex[n] && tex[n].colour) || white }), N = (n) => ({ value: (tex[n] && tex[n].normal) || flat });
  const gain = { value: cfg.max * cfg.gain }, relief = { value: cfg.relief };
  const LIT = 'uniform float uGain, uRelief; float relief(vec3 n0, vec3 n1) { return mix(1., clamp((dot(n1, ' + LAMP + ') + .62) / (dot(n0, ' + LAMP + ') + .62), .5, 1.55), uRelief); }';
  const laid = (name) => made(`laid`, {
    uniforms: { uC: C(name), uN: N(name), uGain: gain, uRelief: relief }, head: `uniform sampler2D uC, uN; ${LIT}`,
    // (the picture's own ways across the face, from the uv's change over the screen, cost more than they show: a fixed light)
    body: 'vec3 t = texture2D(uC, vU).rgb; vec2 e = texture2D(uN, vU).xy * 2. - 1.; diffuseColor.rgb = t * vColor * vColor * uGain * clamp(1. + uRelief * (e.x * .55 + e.y * .85), .45, 1.6);',
  });
  const MAKE = {
    land: () => made('land', {
      place: true,
      uniforms: { rC: C('rock'), rN: N('rock'), eC: C('earth'), eN: N('earth'), cC: C('cobble'), cN: N('cobble'), uGain: gain, uRelief: relief, uTile: { value: new THREE.Vector4(1 / cfg.land.rock, cfg.land.far, 1 / cfg.land.earth, 1 / cfg.land.cobble) } },
      head: `uniform sampler2D rC, rN, eC, eN, cC, cN; uniform vec4 uTile; ${LIT}
        vec3 lay(sampler2D m, vec3 p, vec3 dx, vec3 dy, ivec3 a, ivec3 b, vec2 w) {
          return textureGrad(m, vec2(p[a.y], p[a.z]), vec2(dx[a.y], dx[a.z]), vec2(dy[a.y], dy[a.z])).xyz * w.x + textureGrad(m, vec2(p[b.y], p[b.z]), vec2(dx[b.y], dx[b.z]), vec2(dy[b.y], dy[b.z])).xyz * w.y; }`,
      body: `
        vec3 n0 = normalize(vWN), an = abs(n0), q = vW * uTile.x, dx = dFdx(q), dy = dFdy(q);
        // the two sides the face looks to most (x: laid by z and y; y: by x and z; z: by x and y)
        ivec3 A = an.x > an.y && an.x > an.z ? ivec3(0, 2, 1) : an.y > an.z ? ivec3(1, 0, 2) : ivec3(2, 0, 1);
        ivec3 I = an.x < an.y && an.x < an.z ? ivec3(0, 2, 1) : an.y < an.z ? ivec3(1, 0, 2) : ivec3(2, 0, 1);
        ivec3 B = ivec3(3) - A - I; B = B.x == 0 ? ivec3(0, 2, 1) : B.x == 1 ? ivec3(1, 0, 2) : ivec3(2, 0, 1);
        vec2 w = vec2(an[A.x], an[B.x]); w = clamp((w - .5773) / (1. - .5773), 0., 1.); w = pow(w, vec2(.6)) + 1e-4; w /= w.x + w.y;
        float away = smoothstep(14., 70., vFogDepth);
        vec3 rk = lay(rC, q, dx, dy, A, B, w), big = lay(rC, q * uTile.y + .31, max(abs(dx) * uTile.y, vec3(.02)), dy * uTile.y, A, B, w); rk = mix(rk, big, .34 + .3 * away);
        float ro = dot(rk, vec3(.333)), k = vU.x, wE = 0.; vec3 col = rk; vec3 bump = vec3(0.);
        if (k > .02) {
          vec2 g = vW.xz; vec3 ea = texture2D(eC, g * uTile.z).rgb; ea = mix(ea, texture2D(eC, g * uTile.z * .263 + .37).rgb, .35 + .4 * away); float cb = 0.;
          if (vU.y < 1.95) { vec3 c = texture2D(cC, g * uTile.w).rgb; float lm = dot(c, vec3(.333)); cb = smoothstep(.55, -.75, vU.y + (lm - .45) * -2.2 + .4 * sin(g.x * .9 + sin(g.y * .7))); ea = mix(ea, mix(vec3(lm), c, .55) * vec3(.80, .78, .72), cb); }
          wE = smoothstep(.36, .64, k + (ro - .42) * .9 + (dot(ea, vec3(.333)) - .36) * .5); col = mix(rk, ea, wE);
          vec2 e = (cb > .5 ? texture2D(cN, g * uTile.w).xy : texture2D(eN, g * uTile.z).xy) * 2. - 1.; bump = vec3(e.x, 0., -e.y) * wE;
        }
        if (wE < .98) { vec2 e = textureGrad(rN, vec2(q[A.y], q[A.z]), vec2(dx[A.y], dx[A.z]), vec2(dy[A.y], dy[A.z])).xy * 2. - 1.; vec3 d = vec3(0.); d[A.y] = e.x; d[A.z] = e.y; bump += d * (1. - wE) * w.x; }
        diffuseColor.rgb = col * vColor * vColor * uGain * relief(n0, normalize(n0 + bump * 1.15));`,
    }),
    gold: () => made('gold', { uniforms: { uGain: gain }, head: 'uniform float uGain;', body: 'diffuseColor.rgb = vColor * vColor * uGain;', envMap: env(), combine: THREE.MultiplyOperation, reflectivity: cfg.metalReflect }),
    gem: () => made('plain', { uniforms: { uGain: gain }, head: 'uniform float uGain;', body: 'diffuseColor.rgb = vColor * vColor * uGain;' }),
    far: () => MAKE.gem(),
    glow: () => made('glow', { uniforms: { uGlow: { value: cfg.max * cfg.glow } }, head: 'uniform float uGlow;', body: 'diffuseColor.rgb = vColor * vColor * uGlow;' }),
    // a lightstone: brightest at its heart and foot, each facet its own shade, its edges and rim catching the light
    lightstone: () => made('stone', {
      place: true, toneMapped: false, uniforms: { uMax: { value: cfg.max } }, head: 'uniform float uMax;',
      body: `vec3 n = normalize(vWN), v = cameraPosition - vW; float d = length(v); v /= d; float f = clamp(dot(n, v), 0., 1.), tip = step(1.02, vU.y), h = tip > .5 ? 1. : vU.y;
        float facet = .5 + .5 * dot(n, normalize(vec3(-.55, .55, .45))), w = tip > .5 ? max(1. - (vU.y - 1.05) / .95, .02) : 1., near = smoothstep(45., 10., d);
        float e = smoothstep(.90 - .06 * smoothstep(4., 30., d), .99, abs(vU.x) / w) * near, core = pow(f, 2.2) * (1. - .75 * abs(vU.x) / w) * (1. - .55 * h);
        vec3 c = mix(vec3(.66, .47, .16), vec3(.97, .84, .47), facet * facet) * (.80 + .22 * vColor.r * vColor.r * uMax); c = mix(c, vec3(.86, .60, .22), (1. - smoothstep(.0, .35, h)) * .55); c = mix(c, vec3(1., .96, .74), core * .85);
        c = mix(c, vec3(1., .97, .82), e * .75); c += vec3(.16, .15, .08) * pow(1. - f, 4.); c = mix(c, vec3(1., .93, .66), smoothstep(14., 60., d) * .8); c = min(c, 1.); diffuseColor.rgb = c * c * (c * .3 + .7);`,
    }),
    // (its corners' colour: x how deep it is, y how lit)
    water: () => made('water', {
      place: true, transparent: true, depthWrite: false, uniforms: { uT: time }, head: `uniform float uT; ${NOISE}`,
      body: `vec2 vK = vColor.xy * vColor.xy * ${cfg.max.toFixed(2)}; float dp = vK.x; diffuseColor.rgb = mix(vec3(.040, .105, .095), vec3(.006, .034, .044), smoothstep(.06, .8, dp));
        vec2 p = vW.xz * 1.6; float a = ns(p + uT * vec2(.5, .2)), b = ns(p * 1.3 - uT * vec2(.3, .5)); vec3 v = normalize(cameraPosition - vW); float rim = pow(1. - clamp(v.y, 0., 1.), 3.), s = smoothstep(.62, .98, a * .55 + b * .5);
        diffuseColor.rgb = diffuseColor.rgb * (.10 + .50 * vK.y) + vec3(1., .80, .5) * vK.y * (s * .11 + rim * .10 * (.6 + .8 * a)); diffuseColor.a = (mix(.42, .92, smoothstep(.03, .5, dp)) + rim * .1) * smoothstep(.004, .06, dp);`,
    }),
    fall: () => made('fall', {
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: time, uGain: gain }, head: 'uniform float uT, uGain;',
      body: 'float st = .5 + .5 * sin(vU.x * 19. + sin(vU.y * 9. - uT * 6.) * 1.6); diffuseColor.rgb = vec3(.70, .89, .90) * vColor * vColor * uGain; diffuseColor.a = .30 + .45 * st * smoothstep(0., .1, vU.y);',
    }),
    lava: () => made('lava', {
      place: true, side: THREE.DoubleSide, toneMapped: false, uniforms: { uT: time }, head: `uniform float uT; ${NOISE}`,
      body: `vec2 p = vec2(vW.x + vW.y * .5, vW.z + vW.y * .4) * .7; float a = ns(p + uT * .05), b = ns(p * 2.3 - uT * .08 + a * 2.), k = smoothstep(.30, .75, a * .6 + b * .5);
        vec3 c = mix(vec3(.30, .035, .01), mix(vec3(.95, .26, .03), vec3(1., .78, .28), smoothstep(.55, 1., k)), smoothstep(.12, .5, k)); diffuseColor.rgb = c * c * (c * .3 + .7);`,
    }),
  };
  return {
    of(name) {
      if (!made_.has(name)) made_.set(name, (MAKE[name] || (() => laid(name)))());
      return made_.get(name);
    },
    update(t) { time.value = t; },
    dispose() { for (const m of made_.values()) m.dispose(); white.dispose(); flat.dispose(); },
  };
}
