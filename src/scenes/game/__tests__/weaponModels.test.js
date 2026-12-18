import { Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { makeWeaponMesh } from '../equipment/weaponModels';
import { WEAPON_DEFS } from '../equipment/weaponDefs';
import { WEAPON_ORDER } from '../stores/combatStore';

describe('redesigned weapon models', () => {
  it.each(WEAPON_ORDER)('%s keeps both gameplay grip slots inside one lightweight opaque mesh', (id) => {
    const mesh = makeWeaponMesh(id);
    try {
      const { geometry, material } = mesh;
      const { position, normal, color } = geometry.attributes;
      expect(mesh.name).toBe(`Weapon_${id}`);
      expect(geometry.groups).toHaveLength(0);
      expect(position.count / 3).toBeLessThan(700);
      expect(normal.count).toBe(position.count);
      expect(color.count).toBe(position.count);
      expect([position, normal, color].every(({ array }) => array.every(Number.isFinite))).toBe(true);
      expect(material.vertexColors).toBe(true);
      expect(material.transparent).toBe(false);
      expect(mesh.castShadow).toBe(true);

      geometry.computeBoundingBox();
      expect(geometry.boundingBox.min.y).toBeLessThan(-.10);
      expect(geometry.boundingBox.max.y).toBeGreaterThan(.8);
      for (const y of [0, WEAPON_DEFS[id].offHand[1]]) {
        const ray = new Raycaster(new Vector3(.1, y, 0), new Vector3(-1, 0, 0));
        const hit = ray.intersectObject(mesh)[0];
        expect(hit?.point.x).toBeGreaterThan(.016);
        expect(hit.point.x).toBeLessThan(.023);
      }
    } finally {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  });

  it('distinguishes all six silhouettes and falls back to the walking stick', () => {
    const meshes = [...WEAPON_ORDER, '__proto__'].map(makeWeaponMesh);
    try {
      const silhouettes = meshes.map(({ geometry }) => {
        geometry.computeBoundingBox();
        return geometry.boundingBox.getSize(new Vector3()).toArray().map((n) => Math.round(n * 1000)).join('/');
      });
      expect(new Set(silhouettes.slice(0, -1)).size).toBe(6);
      expect(silhouettes.at(-1)).toBe(silhouettes[0]);
    } finally {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  });
});
