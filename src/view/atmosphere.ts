import * as T from 'three';
import { elevation } from '../sim/data';
import type { Site } from '../sim/types';
export function atmosphere(scene: T.Scene, sites: Site[]) {
  const origins: number[] = [],
    seeds: number[] = [],
    kinds: number[] = [];
  for (const site of sites) {
    const count =
      site.kind === 'seat' ? 22 : site.kind === 'forge' ? 30 : site.kind === 'keep' ? 16 : 8;
    for (let i = 0; i < count; i++) {
      origins.push(
        site.x + (site.kind === 'forge' ? 1 : 0),
        elevation(site.x, site.z) + (site.kind === 'forge' ? 5 : site.kind === 'seat' ? 1 : 2),
        site.z,
      );
      seeds.push((i * 0.61803 + site.x * 0.17 + 30) % 1);
      kinds.push(site.kind === 'seat' ? 2 : site.kind === 'forge' && i > 12 ? 0 : 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(origins, 3));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('kind', new T.Float32BufferAttribute(kinds, 1));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, pixels: { value: 12 } },
    vertexShader: `attribute float seed; attribute float kind; uniform float time; uniform float pixels; varying float age; varying float mode; void main(){age=fract(seed+time*(kind<.5?.12:.22));mode=kind;vec3 p=position;float angle=seed*62.8+time*.5;p.x+=sin(angle)*(kind>1.5?2.2:.35+age);p.z+=cos(angle)*(kind>1.5?2.2:.3+age*.6);p.y+=age*(kind<.5?5.:3.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=pixels*(kind<.5?1.+age*2.:kind>1.5?.13:.1);}`,
    fragmentShader: `varying float age; varying float mode; void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.)*sin(age*3.14159);vec3 color=mode<.5?vec3(.37,.40,.38):mode>1.5?vec3(1.4,1.25,.7):vec3(3.,1.1,.24);gl_FragColor=vec4(color,a*(mode<.5?.18:.8));}`,
  });
  const particles = new T.Points(geometry, material);
  particles.frustumCulled = false;
  scene.add(particles);
  return {
    update(time: number, pixels: number) {
      material.uniforms.time.value = time;
      material.uniforms.pixels.value = pixels;
    },
  };
}
