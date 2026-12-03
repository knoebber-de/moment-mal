import * as THREE from 'three';

// A horizonless backdrop that gives the black some depth: two faint layers
// of structure on the inside of large spheres around the scene. The far
// layer holds soft, wide clouds; the nearer one a finer, mottled grain.
// When the orbit tips or the text travels, the layers shift by different
// amounts (parallax), which reads as space behind the type.
// The structure is costly noise, so it is computed once into a texture
// (mapped like the sphere's own UVs) and only looked up per frame.

const bakeVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const bakeFrag = /* glsl */ `
  uniform float uScale;
  uniform float uContrast;
  uniform float uSeed;
  varying vec2 vUv;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
          mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
          mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.03 + 11.7;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // same direction a THREE.SphereGeometry vertex with this uv has
    float phi = vUv.x * 6.2831853;
    float theta = (1.0 - vUv.y) * 3.1415927;
    vec3 d = vec3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta));
    // domain warp gives the structure an organic, smoke-like flow
    vec3 w = vec3(fbm(d * uScale + uSeed), fbm(d * uScale + uSeed + 5.2), fbm(d * uScale + uSeed + 9.7));
    float n = fbm(d * uScale + w * 1.6 + uSeed);
    gl_FragColor = vec4(vec3(smoothstep(0.5 - uContrast, 0.5 + uContrast, n)), 1.0);
  }
`;

const vert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uRes;
  uniform float uStrength;
  uniform float uSeed;
  varying vec2 vUv;
  void main() {
    float v = uStrength * texture2D(uMap, vUv).r;

    // gather the light behind the orbit, let the edges sink into black
    vec2 q = gl_FragCoord.xy / uRes - 0.5;
    v *= clamp(1.0 - 1.4 * dot(q, q), 0.0, 1.0);

    // dither against banding in the very dark values
    float r = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
    v = max(v + (r - 0.5) / 255.0, 0.0);

    gl_FragColor = vec4(v * vec3(1.0, 0.975, 0.94), 1.0);
  }
`;

function bake(renderer, { scale, contrast, seed }) {
  const target = new THREE.WebGLRenderTarget(1024, 512, { depthBuffer: false });
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: bakeVert,
      fragmentShader: bakeFrag,
      uniforms: { uScale: { value: scale }, uContrast: { value: contrast }, uSeed: { value: seed } },
    }),
  );
  const scene = new THREE.Scene();
  scene.add(quad);
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(previous);
  quad.geometry.dispose();
  quad.material.dispose();
  return target.texture;
}

function layer(renderer, { radius, strength, additive, ...structure }) {
  const material = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    // both layers stay in the opaque pass so they are drawn before the dot
    // and the band; the nearer one adds its light onto the far one
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uMap: { value: bake(renderer, structure) },
      uRes: { value: new THREE.Vector2(1, 1) },
      uStrength: { value: strength },
      uSeed: { value: structure.seed },
    },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 32), material);
  mesh.frustumCulled = false;
  return mesh;
}

export function createBackdrop(renderer) {
  const far = layer(renderer, { radius: 70, strength: 0.05, scale: 1.6, contrast: 0.22, seed: 0, additive: false });
  const near = layer(renderer, { radius: 50, strength: 0.024, scale: 5.5, contrast: 0.14, seed: 31.4, additive: true });
  far.renderOrder = -2; // drawn first, behind everything
  near.renderOrder = -1;
  const group = new THREE.Group();
  group.add(far, near);

  return {
    mesh: group,
    resize(w, h) {
      // gl_FragCoord is in device pixels
      const dpr = Math.min(window.devicePixelRatio, 2);
      for (const m of [far, near]) m.material.uniforms.uRes.value.set(w * dpr, h * dpr);
    },
    follow(orient, travel) {
      // the farther the layer, the less it moves with the scene
      far.rotation.set(orient.tilt * 0.15, travel * 0.01, orient.roll * 0.15);
      near.rotation.set(orient.tilt * 0.4, travel * 0.035, orient.roll * 0.4);
    },
  };
}
