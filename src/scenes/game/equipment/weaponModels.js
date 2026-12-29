import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';

// Preview mesh coordinates are in meters: origin at the carrying hand,
// +Y toward the tip. The display mounts the same mesh on either rig anchor.
const LEATHER = '#3a271f';
const BRONZE = '#b08a4d';
const IRON = '#383942';
const BLUE = '#719ac2';
const CRIMSON = '#c32546';

function build() {
  const positions = [];
  const colors = [];
  const color = new Color();
  function tri(a, b, c, tint) {
    positions.push(...a, ...b, ...c);
    color.set(tint);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  // [y, half-width, half-thickness, center X, center Z]. Linear sections keep
  // the shoulders of forged parts sharp. Four sides make a diamond section.
  function loft(rows, sides, tint) {
    const face = typeof tint === 'function' ? tint : () => tint;
    const rings = rows.map(([y, a, b = a, x = 0, z = 0]) =>
      Array.from({ length: sides }, (_, i) => {
        const theta = 2 * Math.PI * i / sides;
        return [x + a * Math.cos(theta), y, z + b * Math.sin(theta)];
      }));
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      for (let i = 1; i < rings.length; i++) {
        const low = rings[i - 1], high = rings[i];
        const shade = face(i - 1, j);
        tri(low[j], high[j], low[next], shade);
        tri(low[next], high[j], high[next], shade);
      }
      const [y, , , x = 0, z = 0] = rows[0], [ey, , , ex = 0, ez = 0] = rows.at(-1);
      tri([x, y, z], rings[0][j], rings[0][next], face(0, j));
      tri([ex, ey, ez], rings.at(-1)[next], rings.at(-1)[j], face(rows.length - 2, j));
    }
  }
  // Convex forged insert, extruded along Z (CCW in the XY plane).
  function plate(outline, half, front, edge, centerZ = 0) {
    const a = outline.map(([x, y]) => [x, y, centerZ + half]);
    const b = outline.map(([x, y]) => [x, y, centerZ - half]);
    for (let i = 1; i < a.length - 1; i++) {
      tri(a[0], a[i], a[i + 1], front);
      tri(b[0], b[i + 1], b[i], front);
    }
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      tri(a[i], b[i], a[j], edge);
      tri(a[j], b[i], b[j], edge);
    }
  }
  function collar(y, radius, length, tint) {
    loft([[y - length, radius * .82], [y - length * .55, radius], [y + length * .55, radius],
      [y + length, radius * .82]], 8, tint);
  }
  function grip(tint, trim, low = -.09, high = .13) {
    const rows = [[low, .017]];
    for (let i = 0; i < 14; i++) rows.push([low + (i + 1) / 15 * (high - low), i % 2 ? .0185 : .0175]);
    rows.push([high, .017]);
    loft(rows, 8, (i, j) => (i + j) % 4 === 1 ? trim : tint);
  }
  function done() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  return { loft, plate, collar, grip, done };
}

const designs = {
  wood({ loft, collar, grip }) {
    const wood = ['#7a4c2b', '#a47442', '#936036', '#b18554', '#664025', '#855935'];
    loft([[-.24, .014], [.14, .017], [.34, .019, .017, -.009], [.49, .022, .017, -.014],
      [.56, .018, .014, -.013], [.66, .016, .014, -.004], [.78, .019, .016, .008],
      [.82, .013, .010, .013]], 6, (_, j) => wood[j]);
    // Knots and a shallow branch scar give the staff an uneven silhouette.
    loft([[.329, .004, .004, .002], [.36, .012, .010, .005], [.392, .004, .006, .003]], 5, '#b4814c');
    loft([[.503, .009, .008, -.027], [.538, .012, .009, -.033], [.56, .004, .003, -.030]], 5, '#835635');
    grip('#48433a', '#69604d', -.085, .148);
    collar(-.225, .018, .025, '#4d4946');
    collar(.155, .023, .009, '#b69e6e');
  },
  iron({ loft, plate, collar, grip }) {
    loft([[-.16, .014], [.71, .016], [.83, .024]], 6, (_, j) => j % 2 ? '#37363c' : '#545760');
    grip(LEATHER, '#775a46');
    collar(-.14, .025, .020, IRON);
    collar(.70, .029, .028, BRONZE);
    loft([[.72, .021, .016], [.82, .034, .020], [.94, .027, .013], [1.12, .001, .001]],
      4, (_, j) => ['#e0e5e9', '#8b94a0', '#bcc5cf', '#667384'][j]);
    plate([[.017, .762], [.084, .742], [.146, .779], [.158, .862], [.112, .966], [.027, .855]],
      .008, '#79818c', '#d2dde4');
    plate([[.083, .753], [.145, .776], [.154, .861], [.111, .962], [.122, .864], [.121, .79]],
      .009, '#d7e1ea', '#8a96a2');
    plate([[-.086, .79], [-.029, .753], [-.012, .77], [-.017, .837], [-.057, .854]],
      .010, '#687581', '#afb8bf');
  },
  frost({ loft, collar, grip }) {
    loft([[-.16, .012], [.40, .014], [.65, .018], [.78, .022]], 8, (_, j) => j % 2 ? '#4c687a' : BLUE);
    grip('#294253', '#486776');
    collar(-.138, .024, .023, '#b4c8cc');
    collar(.62, .029, .022, '#b4c8cc');
    for (const sign of [-1, 1]) {
      loft([[.64, .014, .016, sign * .013], [.75, .018, .017, sign * .060],
        [.84, .010, .011, sign * .064], [.92, .001, .001, sign * .046]], 5, '#8eb8cf');
      loft([[.722, .002, .003, sign * .043], [.784, .015, .014, sign * .067],
        [.847, .001, .002, sign * .075]], 4, '#a4e4f4');
    }
    loft([[.704, .005, .004], [.78, .041, .026], [.875, .025, .021], [.956, .001, .001]],
      6, (_, j) => ['#b2edff', '#72c7dd', '#5298ba', '#81cee7', '#d7f9ff', '#9cdbec'][j]);
  },
  ember({ loft, plate, collar, grip }) {
    loft([[-.18, .012], [.46, .015], [.77, .016], [.86, .021]], 7, (_, j) => j % 2 ? '#674032' : '#34272a');
    grip('#4b2623', '#854737');
    collar(-.15, .022, .020, '#a56640');
    collar(.746, .029, .026, '#bd6b47');
    collar(.82, .023, .014, '#ed944f');
    loft([[.79, .017, .013], [.844, .039, .015], [.916, .048, .014], [1.035, .026, .011], [1.15, .001, .001]],
      4, (i, j) => ['#ffb869', '#b43e27', '#df6332', '#ffa150'][(j + (i === 0 ? 1 : 0)) % 4]);
    for (const sign of [-1, 1]) {
      loft([[.78, .014, .011, sign * .014], [.86, .016, .009, sign * .032], [.905, .001, .001, sign * .048]],
        5, '#682d2b');
    }
    plate([[0, .88], [.009, .934], [.001, 1.074], [-.007, .945]], .001, '#ffd89b', '#d67a45', .012);
  },
  storm({ loft, plate, collar, grip }) {
    grip('#253443', '#3e5e72', -.116, .14);
    collar(-.109, .025, .018, BRONZE);
    loft([[.106, .018, .017], [.133, .063, .023], [.156, .051, .017], [.172, .017, .011]], 8, BRONZE);
    loft([[.152, .021, .012], [.40, .033, .012, .012], [.64, .044, .010, .040],
      [.79, .040, .008, .076], [.94, .001, .001, .105]], 4, (_, j) => ['#d3eefb', '#6588ad', '#a3c6df', '#4b6884'][j]);
    // Short lightning insets on the broad face, separate from the cutting edge.
    for (const [x, y] of [[.012, .28], [.028, .43], [.052, .57], [.078, .70]]) {
      plate([[x - .009, y], [x + .006, y + .021], [x + .004, y + .068], [x - .007, y + .033]],
        .001, '#6dd9ee', '#1d7197', .009);
    }
  },
  zangmen({ loft, plate, collar }) {
    // 血狱·葬门：宽背黑曜重剑 + 暗金兽骨护手 + 两侧骨刺倒钩 + 缠刃暗金锁带 + 猩红血脊（约 520 面轻量化单网格）
    // 暗红/暗金交替缠绳握柄（y=0 与 y=0.07 截面半宽 0.02 满足握点切片）
    loft([[-.108, .018, .017], [-.04, .019, .018], [.005, .02, .019], [.068, .02, .019], [.142, .018, .017]], 6,
      (i) => (i % 2 ? '#2b1520' : '#521c2d'));
    collar(-.105, .03, .022, '#9a6c2e');
    collar(-.126, .021, .016, '#4a1f2c');
    // 暗金外翻兽颚巨护手 + 两侧弯骨角
    loft([[.135, .026, .02], [.155, .09, .029], [.175, .068, .022], [.19, .026, .016]], 8,
      (i, j) => (i === 1 ? '#c99a48' : j % 2 ? '#9a6e30' : '#6b4a22'));
    for (const side of [-1, 1]) {
      loft([[.152, .02, .014, side * .062], [.188, .018, .012, side * .108], [.244, .003, .003, side * .132]], 4, '#b8893c');
    }
    // 黑曜宽刃（菱形截面：正面两颊直接用猩红/暗红分色作血脊色带，无需内嵌薄片从而彻底避免共面闪烁）
    loft([[.176, .032, .019], [.208, .068, .024], [.43, .064, .022], [.72, .06, .02], [.94, .048, .016], [1.12, .003, .002]],
      4, (i, j) => (j === 2 ? (i % 2 ? '#d12645' : '#b31e3a') : j === 0 ? '#17141d' : '#2a2236'));
    // 两侧 6 枚暗金骨刺倒钩（根部埋进剑身实体 0.02m 非共面穿插，正面骨金、侧刃血色）
    for (const [side, y, len] of [[1, .30, .105], [-1, .37, .11], [1, .46, .115], [-1, .54, .112], [1, .63, .105], [-1, .72, .095]]) {
      const q = [[side * .04, y - .024], [side * (.04 + len), y + .056], [side * .036, y + .05], [side * .036, y + .022]];
      plate(side > 0 ? q : q.reverse(), .007, '#c99646', '#e03450');
    }
    // 两道外凸于剑身表面的暗金箍环（截面宽高均明显大于剑刃截面 ≥1.2cm，像真锁箍套在剑外，零共面闪烁）
    for (const y of [.31, .60]) {
      loft([[y - .016, .084, .04], [y + .016, .084, .04]], 4, '#c79744');
    }
    // 剑格下一枚悬吊暗金骨锁坠
    loft([[.118, .008, .006], [.088, .016, .009], [.066, .002, .002]], 4, '#c69646');
  },
  blood({ loft, plate, collar, grip }) {
    grip('#281b27', '#694154', -.108, .142);
    collar(-.104, .030, .021, '#712a43');
    loft([[.116, .020, .018], [.147, .080, .022], [.173, .061, .016], [.218, .022, .014]], 8, '#5c263a');
    loft([[.18, .024, .015], [.29, .039, .015], [.49, .052, .014, .005], [.69, .049, .013, .001],
      [.86, .038, .011, -.009], [1.06, .001, .001, -.028]], 4,
      (i, j) => ['#a92d49', '#421b2a', '#741e38', '#411d2e'][(j + (i === 0 ? 1 : 0)) % 4]);
    for (const [side, y, width] of [[1, .32, .078], [-1, .39, .079], [1, .53, .102], [-1, .63, .102],
      [1, .72, .087], [-1, .83, .082]]) {
      const p = [[side * .020, y - .018], [side * width, y + .085], [side * .037, y + .062]];
      plate(side > 0 ? p : p.reverse(), .007, CRIMSON, '#57243a');
    }
    for (const [x, y] of [[0, .24], [.010, .38], [.004, .53], [-.006, .68], [-.016, .81]]) {
      loft([[y, .002, .001, x, .011], [y + .046, .007, .003, x + .008, .012],
        [y + .124, .001, .001, x - .012, .010]], 4, '#ff5467');
    }
  },
};

export function makeWeaponGeometry(id) {
  const model = build();
  (Object.hasOwn(designs, id) ? designs[id] : designs.wood)(model);
  return model.done();
}

export const WEAPON_MATERIAL = Object.freeze({ vertexColors: true, flatShading: true, roughness: .48, metalness: .23 });

export function makeWeaponMesh(id) {
  const material = new MeshStandardMaterial(WEAPON_MATERIAL);
  const mesh = new Mesh(makeWeaponGeometry(id), material);
  mesh.name = `Weapon_${id}`;
  mesh.castShadow = true;
  return mesh;
}
