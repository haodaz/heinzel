// Trimmed from Life RPG's VoxelMaterial: the workshop needs no peel or occluder cut, only lit voxels and
// emissive voxels whose glow strength can be turned up (picked up by the bloom pass).
import * as THREE from "three";
import type { MeshBuffers } from "./VoxelMesher";

export interface VoxelHandle {
  group: THREE.Group;
  setEmissiveStrength: (strength: number) => void;
  dispose: () => void;
}

export function createVoxelHandle(stdBuf: MeshBuffers, emiBuf: MeshBuffers, castShadow: boolean): VoxelHandle {
  const group = new THREE.Group();
  const emissiveUniform = { value: 1 };
  const materials: THREE.Material[] = [];

  const addBufferMesh = (buf: MeshBuffers, emissive: boolean) => {
    if (buf.pos.length === 0) {
      return;
    }
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: emissive ? 0.35 : 0.82,
      metalness: emissive ? 0 : 0.05,
    });
    if (emissive) {
      material.customProgramCacheKey = () => "voxel_emissive";
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uEmissiveStrength = emissiveUniform;
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform float uEmissiveStrength;")
          .replace(
            "#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\ntotalEmissiveRadiance = diffuseColor.rgb * uEmissiveStrength;",
          );
      };
    }
    materials.push(material);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(buf.norm, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
    geometry.setIndex(buf.idx);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = castShadow && !emissive;
    mesh.receiveShadow = !emissive;
    group.add(mesh);
  };

  addBufferMesh(stdBuf, false);
  addBufferMesh(emiBuf, true);

  return {
    group,
    setEmissiveStrength: (strength: number) => {
      emissiveUniform.value = strength;
    },
    dispose: () => {
      for (const child of group.children) {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
        }
      }
      materials.forEach((material) => material.dispose());
    },
  };
}
