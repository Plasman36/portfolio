import * as THREE from 'three';

/**
 * "Fabrication" reveal. Everything above a moving cut plane (world Y) is not
 * drawn yet, and there is a white-hot band at the cut that cools to orange
 * below it, so the part looks like it is being laid down layer by layer.
 *
 * const fab = createFab();
 * mesh.material = fab.wrap(material);       // any number of materials share one cut
 * mesh.customDepthMaterial = fab.depthMaterial;  // so the shadow grows with the part
 * fab.uniforms.uFabY.value = y;
 */
export function createFab({ band = 0.32, wobble = 0.018 } = {}) {
  const uniforms = {
    uFabY: { value: -1e4 },
    uFabBand: { value: band },
    uFabHeat: { value: 1 },
  };

  const vertexHead = /* glsl */ `
    varying vec3 vFabPos;
  `;
  const vertexBody = /* glsl */ `
    {
      vec4 fabWP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        fabWP = instanceMatrix * fabWP;
      #endif
      vFabPos = (modelMatrix * fabWP).xyz;
    }
  `;
  const fragHead = /* glsl */ `
    uniform float uFabY;
    uniform float uFabBand;
    uniform float uFabHeat;
    varying vec3 vFabPos;
    float fabEdge() {
      return uFabY + sin(vFabPos.x * 23.0 + vFabPos.z * 9.0) * sin(vFabPos.z * 31.0 - vFabPos.x * 7.0) * ${wobble.toFixed(4)};
    }
  `;

  const wrap = (base) => {
    const material = base.clone();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${vertexHead}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${vertexBody}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${fragHead}`)
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
           float fabE = fabEdge();
           if (vFabPos.y > fabE) discard;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float fabH = smoothstep(fabE - uFabBand, fabE, vFabPos.y);
           float fabCore = smoothstep(fabE - uFabBand * 0.14, fabE, vFabPos.y);
           totalEmissiveRadiance += (vec3(2.6, 0.5, 0.06) * fabH * fabH + vec3(9.0, 5.0, 2.2) * fabCore) * uFabHeat;`
        );
    };
    material.customProgramCacheKey = () => `fab-${wobble}`;
    return material;
  };

  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexHead}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${vertexBody}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragHead}`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
         if (vFabPos.y > fabEdge()) discard;`
      );
  };
  depthMaterial.customProgramCacheKey = () => `fab-depth-${wobble}`;

  return { uniforms, wrap, depthMaterial };
}
