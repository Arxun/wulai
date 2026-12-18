import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Object3D, PerspectiveCamera, Scene } from 'three';
import { pickFxLights, resetFxLights } from '../../game/fx/fxLightStore';
import { makeWeaponPreviewFx } from '../weaponPreviewFx';

describe('elemental weapon preview', () => {
  let fx, prop, scene, camera, lines, motes;
  beforeEach(() => {
    resetFxLights();
    fx = makeWeaponPreviewFx('test-weapon');
    prop = new Object3D();
    scene = new Scene();
    camera = new PerspectiveCamera();
    camera.position.set(1, 2, 4);
    camera.updateMatrixWorld();
    scene.add(fx.root, prop);
    lines = fx.root.getObjectByName('PreviewWeaponFilaments');
    motes = fx.root.getObjectByName('PreviewWeaponMotes');
  });
  afterEach(() => {
    fx.dispose();
    resetFxLights();
  });

  it('prepares just the two reusable batches and keeps them hidden on the mundane weapons', () => {
    const renderer = { initTexture: vi.fn(), compile: vi.fn() };
    fx.warm(renderer, camera);
    expect(renderer.compile).toHaveBeenCalledOnce();
    expect(renderer.initTexture).toHaveBeenCalledOnce();
    expect(fx.root.children).toEqual([motes, lines]);
    for (const id of ['', 'wood', 'iron', 'constructor']) {
      fx.equip(id, prop);
      fx.update(.016, camera, -1);
      expect(fx.root.visible).toBe(false);
      expect(pickFxLights(0, 0, 0)).toHaveLength(0);
    }
  });

  it.each(['frost', 'ember', 'storm', 'blood'])('%s animates its two shared batches and requests one pool light', (id) => {
    fx.equip(id, prop);
    fx.update(.016, camera, -1);
    const position = lines.geometry.attributes.position.array;
    const before = position.slice(0, lines.geometry.drawRange.count * 3);
    const desktopCount = motes.count;
    expect(desktopCount).toBeGreaterThan(15);
    expect(fx.root.visible).toBe(true);
    expect(before.length).toBeGreaterThan(100);
    fx.update(.05, camera, -1, true);
    expect(position.slice(0, before.length)).not.toEqual(before);
    expect(motes.count).toBeLessThan(desktopCount);
    expect(pickFxLights(0, 0, 0)).toHaveLength(1);
    fx.equip(id, null);
    expect(fx.root.visible).toBe(false);
    expect(pickFxLights(0, 0, 0)).toHaveLength(0);
  });

  it('bursts only during the blood slash, leaves world-space samples, and resets on switch or loop', () => {
    fx.equip('blood', prop);
    // Before the sweep window opens, so nothing is sampled yet.
    fx.update(.02, camera, .05);
    const idleLines = lines.geometry.drawRange.count, idleMotes = motes.count;
    fx.update(.03, camera, .43);
    prop.position.set(1, 0, 0);
    prop.rotation.z = .75;
    fx.update(.03, camera, .495);
    expect(motes.count).toBeGreaterThan(idleMotes);
    expect(lines.geometry.drawRange.count).toBeGreaterThan(idleLines * 2);
    const historyVertices = lines.geometry.attributes.position.array.slice(0, 18);
    expect(historyVertices[0]).toBeLessThan(.1);
    expect(Math.abs(historyVertices[6])).toBeGreaterThan(.2);
    fx.update(.02, camera, .04);
    expect(motes.count).toBe(idleMotes);
    expect(lines.geometry.drawRange.count).toBe(idleLines);

    fx.update(.05, camera, .45);
    fx.update(.05, camera, .50);
    expect(motes.count).toBeGreaterThan(idleMotes);
    fx.equip('frost', prop);
    fx.update(.016, camera, .51);
    expect(motes.count).toBeLessThan(idleMotes);
    expect(lines.geometry.drawRange.count).toBeLessThan(idleLines);
    fx.equip('blood', prop);
    fx.update(.016, camera, .52);
    expect(motes.count).toBe(idleMotes);
  });
});
