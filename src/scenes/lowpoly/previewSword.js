import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';

// One rigid preview mesh. It fits the two contact slots at y = ±.029
// in the GLB's PreviewSwordAnchor; the blade points along local +Y.
export function makePreviewSword() {
  const positions = [];
  const colors = [];
  const color = new Color();
  function face(a, b, c, tint) {
    positions.push(...a, ...b, ...c);
    color.set(tint);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  function loft(rings, sides, tint) {
    const points = rings.map(([y, x, z]) => Array.from({ length: sides }, (_, i) => {
      const angle = i * 2 * Math.PI / sides;
      return [x * Math.cos(angle), y, z * Math.sin(angle)];
    }));
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      for (let i = 1; i < points.length; i++) {
        const low = points[i - 1];
        const high = points[i];
        const shade = tint(i - 1, j);
        face(low[j], high[j], low[next], shade);
        face(low[next], high[j], high[next], shade);
      }
      face([0, rings[0][0], 0], points[0][j], points[0][next], tint(0, j));
      face([0, rings.at(-1)[0], 0], points.at(-1)[next], points.at(-1)[j], tint(points.length - 2, j));
    }
  }
  loft([[-.082, .009, .008], [-.073, .017, .013], [-.058, .012, .010]], 8, () => '#9e8251');
  loft(Array.from({ length: 19 }, (_, i) => {
    const radius = i % 2 ? .0091 : .0087;
    return [-.062 + i * .007, radius, radius];
  }), 8, (i) => i % 2 ? '#392725' : '#513630');
  loft([[.058, .032, .009], [.066, .051, .012], [.074, .043, .011], [.078, .019, .008]], 8,
    (_, side) => side % 2 ? '#aa8850' : '#cbb074');
  loft([[.075, .016, .006], [.095, .024, .007], [.389, .018, .005], [.49, .010, .003], [.544, .0005, .0005]], 4,
    (_, side) => ['#c5d3d9', '#8fa5b7', '#cfdae1', '#a8bcc9'][side]);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .48, metalness: .36 });
  const sword = new Mesh(geometry, material);
  sword.name = 'PreviewLongsword';
  sword.castShadow = true;
  sword.receiveShadow = true;
  sword.visible = false;
  return sword;
}
