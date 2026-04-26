// carGenerator.js — PS1-style procedural player car generator
// Must be loaded after three.min.js and before game.js.
// Exposes: window.generatePS1Car(seed) → { group, bodyMat, brakeL, brakeR }

(function () {

  function generatePS1Car(seed) {

    // ── Seeded RNG (same LCG as game.js) ──────────────────────
    let s = (seed >>> 0) || 1;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

    // Vertex grid-snap helper — simulates PS1 fixed-point rounding
    const snap = (v, g = 0.0625) => Math.round(v / g) * g;

    // ── Colour palettes ────────────────────────────────────────
    const palettes = [
      { body: 0xcc2222, trim: 0x881111 },  // red
      { body: 0x2255cc, trim: 0x113388 },  // blue
      { body: 0x228844, trim: 0x115522 },  // green
      { body: 0xddaa11, trim: 0x997700 },  // yellow
      { body: 0x882299, trim: 0x551166 },  // purple
      { body: 0xdddddd, trim: 0x999999 },  // silver
      { body: 0x222222, trim: 0x111111 },  // black
      { body: 0xee6611, trim: 0x993300 },  // orange
      { body: 0x44bbcc, trim: 0x226677 },  // teal
      { body: 0xcc8844, trim: 0x885522 },  // brown
    ];
    const pal = palettes[Math.floor(rand() * palettes.length)];

    // ── Vehicle archetype ──────────────────────────────────────
    const types = ['sedan', 'hatchback', 'suv', 'sports', 'pickup', 'van'];
    const type  = types[Math.floor(rand() * types.length)];

    // ── Materials (flatShading = hard-edge PS1 look) ───────────
    const bodyMat = new THREE.MeshStandardMaterial({
      color: pal.body, flatShading: true, roughness: 0.82, metalness: 0.12
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: pal.trim, flatShading: true, roughness: 0.88, metalness: 0.15
    });
    // Per-car glass tint derived from body hue (slightly tinted dark)
    const glassColor = new THREE.Color(pal.body).multiplyScalar(0.12).add(new THREE.Color(0x0a1520));
    const glassMat = new THREE.MeshStandardMaterial({
      color: glassColor, flatShading: true, roughness: 0.18,
      transparent: true, opacity: 0.78, side: THREE.DoubleSide
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xcccccc, flatShading: true, roughness: 0.28, metalness: 0.88
    });
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0x181818, flatShading: true, roughness: 1.0
    });
    const hubMat = new THREE.MeshStandardMaterial({
      color: 0x888888, flatShading: true, roughness: 0.42, metalness: 0.72
    });
    const headMat  = new THREE.MeshBasicMaterial({ color: 0xffffaa });
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0x6a1010 });

    const group = new THREE.Group();

    // ── Base dimensions (snapped) ──────────────────────────────
    const BW = snap(1.70 + rand() * 0.35, 0.125);  // body width
    const BH = snap(0.38 + rand() * 0.14, 0.125);  // chassis slab height
    const BL = snap(3.80 + rand() * 0.70, 0.125);  // body length

    // ── Cabin dimensions by type ───────────────────────────────
    let CW, CH, CL, CZ;
    switch (type) {
      case 'van':
        CW = snap(BW - 0.10, 0.125); CH = snap(0.80 + rand()*0.15, 0.125);
        CL = snap(BL * 0.72, 0.125); CZ = snap(-BL * 0.04, 0.125); break;
      case 'suv':
        CW = snap(BW - 0.20, 0.125); CH = snap(0.68 + rand()*0.14, 0.125);
        CL = snap(BL * 0.60, 0.125); CZ = snap(-BL * 0.04, 0.125); break;
      case 'hatchback':
        CW = snap(BW - 0.20, 0.125); CH = snap(0.58 + rand()*0.12, 0.125);
        CL = snap(BL * 0.55, 0.125); CZ = snap(-BL * 0.08, 0.125); break;
      case 'sports':
        CW = snap(BW - 0.30, 0.125); CH = snap(0.42 + rand()*0.08, 0.125);
        CL = snap(BL * 0.40, 0.125); CZ = snap(-BL * 0.10, 0.125); break;
      case 'pickup':
        CW = snap(BW - 0.10, 0.125); CH = snap(0.60 + rand()*0.12, 0.125);
        CL = snap(BL * 0.43, 0.125); CZ = snap(-BL * 0.10, 0.125); break;
      default: // sedan
        CW = snap(BW - 0.20, 0.125); CH = snap(0.55 + rand()*0.13, 0.125);
        CL = snap(BL * 0.52, 0.125); CZ = snap(-BL * 0.06, 0.125); break;
    }

    // ── Lower body — full height from 0 → 2*BH (eliminates the floating rectangle gap) ──
    // The old chassis was only BH tall, leaving a visible gap between chassis top and cabin
    // floor. This single box fills that gap completely.
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(BW, BH * 2, BL), bodyMat);
    lowerBody.position.y = BH; // center at BH → spans y=0 to y=2*BH
    group.add(lowerBody);

    // ── Bumpers ────────────────────────────────────────────────
    const bumpH = 0.25, bumpD = 0.25;
    const mkBumper = (zSign) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.125, bumpH, bumpD), trimMat);
      m.position.set(0, bumpH * 0.5 + 0.0625, zSign * (BL * 0.5 + bumpD * 0.5));
      group.add(m);
    };
    mkBumper(1); mkBumper(-1);

    // ── Beltline trim — thin chrome strips on car sides only (no top slab) ──
    // Keeps the "shoulder line" detail without creating a platform ledge on top.
    const beltH = 0.0625;
    for (const bsx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(beltH, beltH, BL - 0.25), chromeMat);
      strip.position.set(bsx * (BW * 0.5 + 0.01), BH * 2 + beltH * 0.5, 0);
      group.add(strip);
    }

    // ── Hood outline — chrome strip at cabin-front / hood junction ──
    const jH = 0.0625, jD = 0.125;
    const hoodTrim = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.0625, jH, jD), chromeMat);
    hoodTrim.position.set(0, BH * 2 + jH * 0.5, CZ + CL * 0.5);
    group.add(hoodTrim);

    // ── Trunk / boot-lid outline — chrome strip at cabin-rear / trunk junction ──
    const trunkTrim = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.0625, jH, jD), chromeMat);
    trunkTrim.position.set(0, BH * 2 + jH * 0.5, CZ - CL * 0.5);
    group.add(trunkTrim);

    // ── Door outlines — vertical chrome strips at door boundaries (sides only) ──
    const dlH = BH * 1.7, dlW = 0.0625, dlD = 0.0625;
    const dlY = BH * 1.15;
    if (type !== 'sports' && type !== 'van') {
      // 4-door: one divider strip per side at approximately the front/rear door split
      const doorSplitZ = snap(CZ + CL * 0.08, 0.125);
      for (const sx of [-1, 1]) {
        const dl = new THREE.Mesh(new THREE.BoxGeometry(dlW, dlH, dlD), chromeMat);
        dl.position.set(sx * (BW * 0.5 + 0.01), dlY, doorSplitZ);
        group.add(dl);
      }
    } else if (type === 'van') {
      // Van: sliding-door seam at 20% behind center
      const vanDoorZ = snap(CZ + CL * 0.20, 0.125);
      for (const sx of [-1, 1]) {
        const dl = new THREE.Mesh(new THREE.BoxGeometry(dlW, dlH * 1.3, dlD), chromeMat);
        dl.position.set(sx * (CW * 0.5 + 0.01), BH * 2 + dlH * 0.65, vanDoorZ);
        group.add(dl);
      }
    }

    // ── Door handles — small chrome protrusion on each door ─────
    const dhW = 0.24, dhH = 0.0625, dhD = 0.0625;
    const dhY = BH * 1.62;
    for (const sx of [-1, 1]) {
      const dhx = sx * (BW * 0.5 + 0.01);
      // Front door handle
      const dhFront = new THREE.Mesh(new THREE.BoxGeometry(dhW, dhH, dhD), chromeMat);
      dhFront.position.set(dhx, dhY, snap(CZ + CL * 0.2, 0.125));
      group.add(dhFront);
      // Rear door handle (4-door cars)
      if (type !== 'sports') {
        const dhRear = new THREE.Mesh(new THREE.BoxGeometry(dhW, dhH, dhD), chromeMat);
        dhRear.position.set(dhx, dhY, snap(CZ - CL * 0.25, 0.125));
        group.add(dhRear);
      }
    }

    // ── Cabin ──────────────────────────────────────────────────
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(CW, CH, CL), bodyMat);
    cabin.position.set(0, BH * 2 + CH * 0.5, CZ);
    group.add(cabin);

    // ── Angled glass quad helper ───────────────────────────────
    const mkGlassQuad = (v0, v1, v2, v3) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(
        new Float32Array([...v0, ...v1, ...v2, ...v3]), 3
      ));
      geo.setIndex([0, 1, 2,  0, 2, 3]);
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, glassMat);
    };

    const winBaseY = BH * 2;
    const winTopY  = BH * 2 + CH * 0.88;

    // ── Windshield ─────────────────────────────────────────────
    const wsFZ   = CZ + CL * 0.5;
    const wsTilt = snap(0.15 + rand() * 0.12, 0.0625);
    group.add(mkGlassQuad(
      [-CW*0.44, winBaseY,  wsFZ        ],
      [ CW*0.44, winBaseY,  wsFZ        ],
      [ CW*0.38, winTopY,   wsFZ - wsTilt],
      [-CW*0.38, winTopY,   wsFZ - wsTilt],
    ));

    // ── Rear window — placed 0.0625 OUTSIDE the cabin rear face so it is
    //    never hidden inside the opaque cabin box. Tilt goes outward (further
    //    back) rather than inward. DoubleSide glass ensures visibility from
    //    any camera angle.
    const rwRZ   = CZ - CL * 0.5 - 0.0625; // one grid unit outside cabin
    const rwTilt = type === 'hatchback'
      ? snap(0.22 + rand() * 0.12, 0.0625)
      : snap(0.10 + rand() * 0.08, 0.0625);
    group.add(mkGlassQuad(
      [ CW*0.44, winBaseY,  rwRZ        ],
      [-CW*0.44, winBaseY,  rwRZ        ],
      [-CW*0.38, winTopY,   rwRZ - rwTilt], // top angles outward (away from cabin)
      [ CW*0.38, winTopY,   rwRZ - rwTilt],
    ));

    // ── Side windows ───────────────────────────────────────────
    const sWinH = CH * 0.62;
    const sWinL = CL * 0.72;
    const sWinY = BH * 2 + CH * 0.18;
    const mkSideWin = (xSign) => {
      const x = xSign * (CW * 0.5 + 0.01);
      return mkGlassQuad(
        [x, sWinY,            CZ - sWinL * 0.5],
        [x, sWinY,            CZ + sWinL * 0.5],
        [x, sWinY + sWinH,    CZ + sWinL * 0.5],
        [x, sWinY + sWinH,    CZ - sWinL * 0.5],
      );
    };
    group.add(mkSideWin( 1));
    group.add(mkSideWin(-1));

    // ── Window sill trim — thin chrome strip under each side window ──
    const wsT = 0.0625;
    for (const sx of [-1, 1]) {
      const wsill = new THREE.Mesh(new THREE.BoxGeometry(wsT, wsT, sWinL + 0.0625), chromeMat);
      wsill.position.set(sx * (CW * 0.5 + 0.005), sWinY, CZ);
      group.add(wsill);
    }

    // ── Headlights ─────────────────────────────────────────────
    const hlW   = snap(0.32 + rand() * 0.12, 0.0625);
    const hlH   = snap(0.16 + rand() * 0.06, 0.0625);
    const hlY   = snap(BH * 1.05 + rand() * 0.10, 0.0625);
    const hlZ   = BL * 0.5 + 0.01;
    const hlX   = BW * 0.28;
    const mkHeadlight = (xOff) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(hlW, hlH, 0.0625), headMat);
      m.position.set(xOff, hlY, hlZ);
      return m;
    };
    group.add(mkHeadlight( hlX));
    group.add(mkHeadlight(-hlX));

    // ── Brake lights ───────────────────────────────────────────
    const blW  = snap(0.28 + rand() * 0.10, 0.0625);
    const blH  = snap(0.14 + rand() * 0.05, 0.0625);
    const blY  = snap(BH * 1.05, 0.0625);
    const blZ  = -(BL * 0.5 + 0.01);
    const blX  = BW * 0.28;
    // Separate material instances so brake-light color is per-mesh
    const blMatL = brakeMat.clone();
    const blMatR = brakeMat.clone();
    const brakeL = new THREE.Mesh(new THREE.BoxGeometry(blW, blH, 0.0625), blMatL);
    const brakeR = new THREE.Mesh(new THREE.BoxGeometry(blW, blH, 0.0625), blMatR);
    brakeL.position.set( blX, blY, blZ);
    brakeR.position.set(-blX, blY, blZ);
    group.add(brakeL, brakeR);

    // ── Wheels (6-sided = PS1 low-poly feel) ──────────────────
    const SEGS  = 6;
    const WR    = snap(0.34 + rand() * 0.07, 0.0625);
    const WW    = snap(0.20 + rand() * 0.05, 0.0625);
    const wXOff = BW * 0.5 + WW * 0.15;
    const wZF   = snap( BL * 0.30, 0.0625);
    const wZR   = snap(-BL * 0.30, 0.0625);
    const wY    = WR;
    const wheelGeo = new THREE.CylinderGeometry(WR, WR, WW, SEGS);
    const mkWheel = (x, z) => {
      const m = new THREE.Mesh(wheelGeo, wheelMat);
      m.position.set(x, wY, z);
      m.rotation.z = Math.PI * 0.5;
      group.add(m);
      // Hubcap on outer face
      const hub = new THREE.Mesh(new THREE.CircleGeometry(WR * 0.48, SEGS), hubMat);
      hub.position.set(x + (x > 0 ? WW * 0.5 + 0.01 : -(WW * 0.5 + 0.01)), wY, z);
      hub.rotation.y = x > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      group.add(hub);
    };
    mkWheel( wXOff, wZF); mkWheel(-wXOff, wZF);
    mkWheel( wXOff, wZR); mkWheel(-wXOff, wZR);

    // ── Type-specific extras ───────────────────────────────────
    if (type === 'pickup') {
      const bedL    = snap(BL * 0.37, 0.125);
      const bedZCtr = CZ - CL * 0.5 - bedL * 0.5;
      const bedH    = 0.25;
      const bedWall = (x) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.125, bedH, bedL), trimMat);
        m.position.set(x, BH * 2 + bedH * 0.5, bedZCtr);
        group.add(m);
      };
      bedWall( BW * 0.5 - 0.0625);
      bedWall(-BW * 0.5 + 0.0625);
      const tg = new THREE.Mesh(new THREE.BoxGeometry(BW, bedH, 0.125), trimMat);
      tg.position.set(0, BH * 2 + bedH * 0.5, bedZCtr - bedL * 0.5);
      group.add(tg);
      // Hood center ridge (pickup trucks have a prominent power bulge)
      const ridgeLen = snap((BL * 0.5 - CZ - CL * 0.5) * 0.85, 0.125);
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(BW * 0.18, jH, ridgeLen), trimMat);
      ridge.position.set(0, BH * 2 + jH * 0.5, snap(CZ + CL * 0.5 + ridgeLen * 0.5, 0.125));
      group.add(ridge);
    }

    if (type === 'van') {
      // Roof rack with cross bars
      const rack = new THREE.Mesh(new THREE.BoxGeometry(CW * 0.70, 0.0625, CL * 0.55), trimMat);
      rack.position.set(0, BH * 2 + CH + 0.03125, CZ);
      group.add(rack);
      // Rack cross bars
      for (const zOff of [-CL * 0.18, CL * 0.18]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(CW * 0.70, 0.0625, 0.0625), chromeMat);
        bar.position.set(0, BH * 2 + CH + 0.0625, CZ + zOff);
        group.add(bar);
      }
    }

    if (type === 'sports') {
      // Low front splitter
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(BW * 0.85, 0.0625, 0.25), trimMat);
      splitter.position.set(0, 0.0625, BL * 0.5 + 0.125);
      group.add(splitter);
      // Rear spoiler with uprights
      const spoilerW = snap(CW * 0.80, 0.125);
      const spoilerBase = new THREE.Mesh(new THREE.BoxGeometry(spoilerW, 0.0625, 0.375), trimMat);
      spoilerBase.position.set(0, BH * 2 + CH + 0.0625, CZ - CL * 0.5 + 0.25);
      group.add(spoilerBase);
      for (const sx of [-1, 1]) {
        const upright = new THREE.Mesh(new THREE.BoxGeometry(0.0625, 0.25, 0.0625), trimMat);
        upright.position.set(sx * spoilerW * 0.42, BH * 2 + CH + 0.125, CZ - CL * 0.5 + 0.125);
        group.add(upright);
      }
      // Hood center vent/ridge
      const hoodRidgeLen = snap(BL * 0.5 - CZ - CL * 0.5 - 0.25, 0.125);
      const hoodRidge = new THREE.Mesh(new THREE.BoxGeometry(BW * 0.14, jH, hoodRidgeLen), trimMat);
      hoodRidge.position.set(0, BH * 2 + jH * 0.5, snap(CZ + CL * 0.5 + hoodRidgeLen * 0.5, 0.125));
      group.add(hoodRidge);
    }

    if (type === 'suv') {
      // Roof rails
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.0625, 0.0625, CL * 0.78), chromeMat);
        rail.position.set(sx * CW * 0.42, BH * 2 + CH + 0.0625, CZ);
        group.add(rail);
      }
      // Roof rail end caps
      for (const sx of [-1, 1]) {
        for (const zOff of [-CL * 0.38, CL * 0.38]) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.0625, 0.125, 0.0625), chromeMat);
          cap.position.set(sx * CW * 0.42, BH * 2 + CH + 0.0625, CZ + zOff);
          group.add(cap);
        }
      }
    }

    // ── PS1 vertex-snap pass ───────────────────────────────────
    // Snap all box/bumper geometry vertices to the 0.0625 grid.
    // Skips instanced/shared geometries (wheels, hubs) to avoid
    // degenerate triangles on small circular parts.
    const sharedGeos = new Set([wheelGeo]);
    group.traverse(child => {
      if (!child.isMesh) return;
      if (sharedGeos.has(child.geometry)) return;     // skip wheels
      if (child.geometry.type === 'CircleGeometry') return; // skip hubcaps
      const pos = child.geometry.attributes.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        pos.setX(i, snap(pos.getX(i)));
        pos.setY(i, snap(pos.getY(i)));
        pos.setZ(i, snap(pos.getZ(i)));
      }
      pos.needsUpdate = true;
      child.geometry.computeVertexNormals();
    });

    return { group, bodyMat, brakeL, brakeR };
  }

  window.generatePS1Car = generatePS1Car;

})();
