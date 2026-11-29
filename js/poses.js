window.StickFight = window.StickFight || {};

(function (SF) {
  const DEG = Math.PI / 180;

  // Rigid bone lengths (pixels)
  const BONES = {
    torso: 42,
    neck: 15,
    headRadius: 13,
    upperArm: 23,
    forearm: 23,
    thigh: 29,
    shin: 29,
  };

  /**
   * Angle convention (in degrees, relative to fighter facing right):
   *   0   = straight DOWN
   *  +90  = straight FORWARD
   *  -90  = straight BACKWARD
   *  +180 = straight UP
   * Torso angle:
   *   0   = straight UP
   *  +20  = leaning forward 20 deg
   *  -20  = leaning backward 20 deg
   */
  const LIBRARY = {
    idle: {
      hipX: 0, hipY: -54, torso: 10,
      fThigh: 24, fShin: 6,
      bThigh: -26, bShin: -18,
      fUpper: 35, fFore: 135,
      bUpper: -10, bFore: 118,
    },

    walkA: {
      hipX: 2, hipY: -55, torso: 15,
      fThigh: 38, fShin: 16,
      bThigh: -34, bShin: -38,
      fUpper: 20, fFore: 125,
      bUpper: 45, bFore: 135,
    },
    walkB: {
      hipX: 2, hipY: -53, torso: 15,
      fThigh: -26, fShin: -34,
      bThigh: 34, bShin: 12,
      fUpper: 48, fFore: 135,
      bUpper: 12, bFore: 120,
    },

    crouch: {
      hipX: 0, hipY: -33, torso: 28,
      fThigh: 64, fShin: -8,
      bThigh: -46, bShin: -64,
      fUpper: 40, fFore: 132,
      bUpper: -5, bFore: 115,
    },

    dashFwd: {
      hipX: 8, hipY: -47, torso: 36,
      fThigh: 52, fShin: -15,
      bThigh: -56, bShin: -66,
      fUpper: -22, fFore: 88,
      bUpper: -48, bFore: 40,
    },

    dashBack: {
      hipX: -8, hipY: -48, torso: -12,
      fThigh: 48, fShin: 15,
      bThigh: -44, bShin: -22,
      fUpper: 55, fFore: 145,
      bUpper: -35, bFore: 70,
    },

    jumpRise: {
      hipX: 0, hipY: -58, torso: 12,
      fThigh: 62, fShin: -14,
      bThigh: -18, bShin: -62,
      fUpper: 45, fFore: 145,
      bUpper: -25, bFore: 105,
    },

    jumpFall: {
      hipX: 0, hipY: -56, torso: 18,
      fThigh: 34, fShin: -5,
      bThigh: -32, bShin: -44,
      fUpper: 65, fFore: 155,
      bUpper: -40, bFore: 120,
    },

    blockStand: {
      hipX: -5, hipY: -51, torso: -6,
      fThigh: 28, fShin: 8,
      bThigh: -30, bShin: -24,
      fUpper: 64, fFore: 162,
      bUpper: 52, bFore: 154,
    },

    blockCrouch: {
      hipX: -4, hipY: -32, torso: 16,
      fThigh: 65, fShin: -10,
      bThigh: -48, bShin: -66,
      fUpper: 68, fFore: 160,
      bUpper: 56, bFore: 152,
    },

    hitstun: {
      hipX: -8, hipY: -51, torso: -24,
      fThigh: 22, fShin: 12,
      bThigh: -34, bShin: -22,
      fUpper: 78, fFore: 122,
      bUpper: -45, bFore: 45,
    },

    hitstunHeavy: {
      hipX: -14, hipY: -49, torso: -42,
      fThigh: 42, fShin: 24,
      bThigh: -30, bShin: -12,
      fUpper: 112, fFore: 150,
      bUpper: -68, bFore: -15,
    },

    knockdown: {
      hipX: -8, hipY: -10, torso: -84,
      fThigh: 86, fShin: 74,
      bThigh: 68, bShin: 52,
      fUpper: -105, fFore: -120,
      bUpper: -65, bFore: -95,
    },

    // --- ATTACK POSES ---
    // Light 1: Fast Jab
    jabWindup: {
      hipX: -2, hipY: -53, torso: 8,
      fThigh: 28, fShin: 6,
      bThigh: -28, bShin: -20,
      fUpper: -12, fFore: 112,
      bUpper: 22, bFore: 132,
    },
    jabActive: {
      hipX: 10, hipY: -53, torso: 22,
      fThigh: 36, fShin: 10,
      bThigh: -38, bShin: -26,
      fUpper: 92, fFore: 92,
      bUpper: -22, bFore: 118,
    },

    // Light 2: Straight Punch (Soco Reto)
    crossWindup: {
      hipX: 2, hipY: -52, torso: 14,
      fThigh: 32, fShin: 8,
      bThigh: -34, bShin: -22,
      fUpper: 42, fFore: 132,
      bUpper: -45, bFore: 88,
    },
    crossActive: {
      hipX: 14, hipY: -52, torso: 28,
      fThigh: 42, fShin: 12,
      bThigh: -44, bShin: -34,
      fUpper: -26, fFore: 98,
      bUpper: 96, bFore: 94,
    },

    // Heavy Straight Punch (Soco Reto Pesado / Explosivo)
    heavyStraightWindup: {
      hipX: -6, hipY: -49, torso: 6,
      fThigh: 34, fShin: 6,
      bThigh: -42, bShin: -32,
      fUpper: 58, fFore: 138,
      bUpper: -68, bFore: 68,
    },
    heavyStraightActive: {
      hipX: 20, hipY: -49, torso: 36,
      fThigh: 52, fShin: 10,
      bThigh: -54, bShin: -46,
      fUpper: -38, fFore: 78,
      bUpper: 92, bFore: 92,
    },

    // Hook Punch (Cruzado)
    hookWindup: {
      hipX: -2, hipY: -52, torso: 4,
      fThigh: 30, fShin: 8,
      bThigh: -32, bShin: -24,
      fUpper: -42, fFore: 64,
      bUpper: 28, bFore: 128,
    },
    hookActive: {
      hipX: 12, hipY: -51, torso: 24,
      fThigh: 40, fShin: 12,
      bThigh: -42, bShin: -30,
      fUpper: 106, fFore: 58,
      bUpper: -22, bFore: 108,
    },

    // Front Kick (Chute Frontal)
    frontKickWindup: {
      hipX: -2, hipY: -55, torso: -4,
      fThigh: 84, fShin: -22,
      bThigh: -12, bShin: -8,
      fUpper: 32, fFore: 130,
      bUpper: -15, bFore: 112,
    },
    frontKickActive: {
      hipX: 8, hipY: -55, torso: -16,
      fThigh: 96, fShin: 94,
      bThigh: -16, bShin: -12,
      fUpper: -20, fFore: 100,
      bUpper: 42, bFore: 130,
    },

    // Double Kick (Chute Duplo: chute médio + chute alto)
    doubleKickMid: {
      hipX: 8, hipY: -55, torso: -14,
      fThigh: 92, fShin: 90,
      bThigh: -14, bShin: -10,
      fUpper: -18, fFore: 100,
      bUpper: 40, bFore: 132,
    },
    doubleKickHigh: {
      hipX: 13, hipY: -56, torso: -28,
      fThigh: 128, fShin: 126,
      bThigh: -12, bShin: -8,
      fUpper: -34, fFore: 82,
      bUpper: 54, bFore: 140,
    },

    // Light 3 / Kick Finisher: High Snap Kick
    snapKickWindup: {
      hipX: 0, hipY: -55, torso: -6,
      fThigh: 88, fShin: -18,
      bThigh: -10, bShin: -6,
      fUpper: 25, fFore: 128,
      bUpper: -18, bFore: 112,
    },
    snapKickActive: {
      hipX: 10, hipY: -55, torso: -20,
      fThigh: 116, fShin: 114,
      bThigh: -14, bShin: -10,
      fUpper: -24, fFore: 96,
      bUpper: 46, bFore: 132,
    },

    // Heavy: Spinning / Roundhouse Heavy Kick
    heavyWindup: {
      hipX: -4, hipY: -52, torso: 12,
      fThigh: 18, fShin: -8,
      bThigh: 64, bShin: -36,
      fUpper: 52, fFore: 140,
      bUpper: -30, bFore: 80,
    },
    heavyActive: {
      hipX: 14, hipY: -54, torso: -28,
      fThigh: -16, fShin: -14,
      bThigh: 104, bShin: 102,
      fUpper: -42, fFore: 68,
      bUpper: 35, bFore: 122,
    },

    // Crouch Light: Low Jab
    crouchJabActive: {
      hipX: 10, hipY: -33, torso: 34,
      fThigh: 72, fShin: -8,
      bThigh: -46, bShin: -68,
      fUpper: 92, fFore: 90,
      bUpper: -16, bFore: 108,
    },

    // Crouch Heavy: Low Sweep Kick (Rasteira)
    sweepWindup: {
      hipX: -2, hipY: -28, torso: 32,
      fThigh: 68, fShin: -28,
      bThigh: -56, bShin: -78,
      fUpper: 35, fFore: 120,
      bUpper: -25, bFore: 60,
    },
    sweepActive: {
      hipX: 12, hipY: -22, torso: -22,
      fThigh: 84, fShin: 82,
      bThigh: -52, bShin: -82,
      fUpper: -32, fFore: 20,
      bUpper: -50, bFore: -15,
    },
    // Double Sweep 2nd hit (perna de trás varrendo girando)
    sweepSecondActive: {
      hipX: 16, hipY: -20, torso: -32,
      fThigh: -48, fShin: -78,
      bThigh: 86, bShin: 84,
      fUpper: -48, fFore: 8,
      bUpper: 26, bFore: 88,
    },

    // Uppercut (Gancho)
    uppercutWindup: {
      hipX: 2, hipY: -39, torso: 34,
      fThigh: 56, fShin: -4,
      bThigh: -42, bShin: -54,
      fUpper: 18, fFore: 80,
      bUpper: -28, bFore: 72,
    },
    uppercutActive: {
      hipX: 8, hipY: -62, torso: -8,
      fThigh: 64, fShin: -12,
      bThigh: -22, bShin: -38,
      fUpper: 158, fFore: 168,
      bUpper: -30, bFore: 88,
    },

    // Air Light: Jumping Knee (Joelhada Aérea)
    airLightActive: {
      hipX: 6, hipY: -56, torso: 24,
      fThigh: 88, fShin: -22,
      bThigh: -22, bShin: -64,
      fUpper: 52, fFore: 128,
      bUpper: -28, bFore: 104,
    },

    // Air Kick: Voadora na Cara (Face-level Flying Kick)
    faceFlyingKickActive: {
      hipX: 16, hipY: -62, torso: -30,
      fThigh: 108, fShin: 106,
      bThigh: -24, bShin: -78,
      fUpper: -48, fFore: 82,
      bUpper: 48, bFore: 138,
    },

    // Air Low Kick: Voadora Baixa (Drop Kick)
    airHeavyActive: {
      hipX: 12, hipY: -54, torso: -22,
      fThigh: 84, fShin: 82,
      bThigh: -18, bShin: -68,
      fUpper: -40, fFore: 92,
      bUpper: 38, bFore: 132,
    },

    // Air Special: Voadora em Mergulho (Dive Kick)
    diveKickActive: {
      hipX: 14, hipY: -52, torso: -34,
      fThigh: 56, fShin: 54,
      bThigh: -10, bShin: -66,
      fUpper: -54, fFore: 70,
      bUpper: 24, bFore: 120,
    },

    // Magic Cast pose (Bola Azul / Corte / Vermelho)
    castPose: {
      hipX: 6, hipY: -53, torso: 18,
      fThigh: 32, fShin: 8,
      bThigh: -36, bShin: -26,
      fUpper: 92, fFore: 92,
      bUpper: 84, bFore: 90,
    },

    // Invisible Bow Draw pose (Subuxa charging Flecha de Fogo!)
    bowDrawPose: {
      hipX: -6, hipY: -52, torso: -6,
      fThigh: 36, fShin: 10,
      bThigh: -40, bShin: -26,
      fUpper: 90, fFore: 90,
      bUpper: -74, bFore: 96,
    },

    // Invisible Bow Release pose
    bowReleasePose: {
      hipX: 10, hipY: -53, torso: 16,
      fThigh: 42, fShin: 12,
      bThigh: -44, bShin: -30,
      fUpper: 92, fFore: 92,
      bUpper: -102, bFore: -82,
    },

    // Domain Shield / Expansion hand sign pose
    domainSign: {
      hipX: 0, hipY: -54, torso: 2,
      fThigh: 20, fShin: 4,
      bThigh: -20, bShin: -10,
      fUpper: 48, fFore: 156,
      bUpper: 38, bFore: 150,
    },
  };

  function clonePose(pose) {
    return Object.assign({}, pose);
  }

  function lerpPose(a, b, t) {
    const out = {};
    for (const k in a) {
      out[k] = a[k] + (b[k] - a[k]) * t;
    }
    return out;
  }

  /**
   * Computes world-space 2D joint coordinates from a pose + fighter position/facing.
   */
  function computeJoints(pose, worldX, worldY, facing) {
    const f = facing; // +1 right, -1 left
    const hip = {
      x: worldX + pose.hipX * f,
      y: worldY + pose.hipY,
    };

    const tRad = pose.torso * DEG;
    const shoulder = {
      x: hip.x + Math.sin(tRad) * BONES.torso * f,
      y: hip.y - Math.cos(tRad) * BONES.torso,
    };

    const headRad = pose.torso * 0.65 * DEG;
    const head = {
      x: shoulder.x + Math.sin(headRad) * BONES.neck * f,
      y: shoulder.y - Math.cos(headRad) * BONES.neck,
    };

    function limb(origin, deg, len) {
      const r = deg * DEG;
      return {
        x: origin.x + Math.sin(r) * len * f,
        y: origin.y + Math.cos(r) * len,
      };
    }

    const fKnee = limb(hip, pose.fThigh, BONES.thigh);
    const fFoot = limb(fKnee, pose.fShin, BONES.shin);

    const bKnee = limb(hip, pose.bThigh, BONES.thigh);
    const bFoot = limb(bKnee, pose.bShin, BONES.shin);

    const fElbow = limb(shoulder, pose.fUpper, BONES.upperArm);
    const fHand = limb(fElbow, pose.fFore, BONES.forearm);

    const bElbow = limb(shoulder, pose.bUpper, BONES.upperArm);
    const bHand = limb(bElbow, pose.bFore, BONES.forearm);

    return {
      hip,
      shoulder,
      head,
      fKnee,
      fFoot,
      bKnee,
      bFoot,
      fElbow,
      fHand,
      bElbow,
      bHand,
    };
  }

  /**
   * Draws an articulated stickman from world-space joints with character-specific visual identity.
   */
  function drawSkeleton(ctx, j, color, lineWidth = 6.5, silhouetteOnly = false, accentColor = null, headbandTrail = null, charId = null, facing = 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Todo & Toji have a broader, heavier athletic build
    const lw = (!silhouetteOnly && (charId === 'todo' || charId === 'toji')) ? lineWidth * 1.22 : lineWidth;

    const drawSeg = (a, b, stroke, width) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };

    const backColor = silhouetteOnly ? color : shadeColor(color, -26);

    // Megumi subtle shadow wisps at feet
    if (!silhouetteOnly && charId === 'megumi') {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.beginPath();
      ctx.ellipse((j.fFoot.x + j.bFoot.x) * 0.5, Math.max(j.fFoot.y, j.bFoot.y), 24, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Back leg & back arm
    drawSeg(j.hip, j.bKnee, backColor, lw);
    drawSeg(j.bKnee, j.bFoot, backColor, lw * 0.92);
    drawSeg(j.shoulder, j.bElbow, backColor, lw * 0.92);
    drawSeg(j.bElbow, j.bHand, backColor, lw * 0.85);

    // Torso
    drawSeg(j.hip, j.shoulder, color, lw * (charId === 'todo' ? 1.32 : 1.15));

    // Character-specific collar / torso details
    if (!silhouetteOnly) {
      if (charId === 'itadori') {
        // Red hoodie collar around shoulders
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(j.shoulder.x, j.shoulder.y - 2, 10, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      } else if (charId === 'megumi') {
        // High dark Jujutsu collar
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(j.shoulder.x - 7, j.shoulder.y - 3);
        ctx.lineTo(j.shoulder.x + 7, j.shoulder.y - 3);
        ctx.stroke();
      } else if (charId === 'subuxa') {
        // Cursed black stripes on torso
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2.5;
        const midX = (j.hip.x + j.shoulder.x) * 0.5;
        const midY = (j.hip.y + j.shoulder.y) * 0.5;
        ctx.beginPath();
        ctx.moveTo(midX - 5, midY - 4);
        ctx.lineTo(midX + 5, midY - 4);
        ctx.moveTo(midX - 5, midY + 4);
        ctx.lineTo(midX + 5, midY + 4);
        ctx.stroke();
      } else if (charId === 'higuruma') {
        // Formal suit tie on torso
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(j.shoulder.x, j.shoulder.y + 3);
        ctx.lineTo((j.hip.x + j.shoulder.x) * 0.5 + 2 * facing, (j.hip.y + j.shoulder.y) * 0.5 + 6);
        ctx.stroke();
      }
    }

    // Front leg
    drawSeg(j.hip, j.fKnee, color, lw);
    drawSeg(j.fKnee, j.fFoot, color, lw * 0.94);

    // Head
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(j.head.x, j.head.y, BONES.headRadius, 0, Math.PI * 2);
    ctx.fill();

    // Character-specific head, hair, blindfold, scars & headband ribbon
    if (!silhouetteOnly && accentColor) {
      const hx = j.head.x;
      const hy = j.head.y;
      const r = BONES.headRadius;
      const f = facing || 1;

      if (charId === 'gogo') {
        // Spiky white hair on top
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(hx - 11, hy - 6);
        ctx.lineTo(hx - 13, hy - 19);
        ctx.lineTo(hx - 4, hy - 14);
        ctx.lineTo(hx + 2, hy - 22);
        ctx.lineTo(hx + 7, hy - 14);
        ctx.lineTo(hx + 14, hy - 18);
        ctx.lineTo(hx + 11, hy - 6);
        ctx.closePath();
        ctx.fill();

        // Iconic black blindfold across eyes
        ctx.fillStyle = '#09090b';
        ctx.fillRect(hx - r + 1, hy - 6, (r - 1) * 2, 7);
        // Subtle cyan sheen on blindfold
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(hx - r + 2, hy - 6);
        ctx.lineTo(hx + r - 2, hy - 6);
        ctx.stroke();
      } else if (charId === 'subuxa') {
        // Spiky swept-back pink-red hair
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(hx - 11 * f, hy - 5);
        ctx.lineTo(hx - 16 * f, hy - 17);
        ctx.lineTo(hx - 4 * f, hy - 13);
        ctx.lineTo(hx + 1 * f, hy - 21);
        ctx.lineTo(hx + 9 * f, hy - 13);
        ctx.lineTo(hx + 11 * f, hy - 6);
        ctx.closePath();
        ctx.fill();

        // Forehead cursed markings + 2 pairs of fierce red eyes
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hx - 5, hy - 8);
        ctx.lineTo(hx + 5, hy - 8);
        ctx.stroke();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(hx + 4 * f, hy - 3, 2, 0, Math.PI * 2);
        ctx.arc(hx + 4 * f, hy + 2, 1.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (charId === 'itadori') {
        // Spiky pink-orange hair + fierce headband accent
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(hx - 11, hy - 5);
        ctx.lineTo(hx - 14, hy - 15);
        ctx.lineTo(hx - 4, hy - 14);
        ctx.lineTo(hx + 2, hy - 19);
        ctx.lineTo(hx + 10, hy - 13);
        ctx.lineTo(hx + 12, hy - 5);
        ctx.closePath();
        ctx.fill();

        // Undercut dark side line
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(hx - 10 * f, hy - 3);
        ctx.lineTo(hx - 3 * f, hy - 3);
        ctx.stroke();
      } else if (charId === 'todo') {
        // Samurai topknot bun!
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.arc(hx - 4 * f, hy - r - 4, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(hx - 9 * f, hy - r);
        ctx.lineTo(hx + 1 * f, hy - r);
        ctx.stroke();

        // Diagonal scar across face
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hx + 1 * f, hy - 6);
        ctx.lineTo(hx + 7 * f, hy + 6);
        ctx.stroke();
      } else if (charId === 'megumi') {
        // Sharp wild dark sea-urchin spikes radiating around head!
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(hx - 12, hy - 2);
        ctx.lineTo(hx - 20, hy - 10);
        ctx.lineTo(hx - 10, hy - 10);
        ctx.lineTo(hx - 13, hy - 22);
        ctx.lineTo(hx - 2, hy - 14);
        ctx.lineTo(hx + 5, hy - 23);
        ctx.lineTo(hx + 9, hy - 13);
        ctx.lineTo(hx + 19, hy - 14);
        ctx.lineTo(hx + 12, hy - 4);
        ctx.closePath();
        ctx.fill();
      } else if (charId === 'kashimo') {
        // Twin cyan lightning hair buns
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.arc(hx - 10, hy - 11, 5.5, 0, Math.PI * 2);
        ctx.arc(hx + 10, hy - 11, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (charId === 'choso') {
        // Twin dark pigtails + blood stripe across nose
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.arc(hx - 11, hy - 10, 5, 0, Math.PI * 2);
        ctx.arc(hx + 11, hy - 10, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(hx - r + 2, hy);
        ctx.lineTo(hx + r - 2, hy);
        ctx.stroke();
      } else if (charId === 'higuruma') {
        // Swept dark formal hair
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(hx, hy - 5, r * 0.92, Math.PI, 0);
        ctx.fill();
      } else if (charId === 'hakari') {
        // Spiky purple-tinted pompadour/hair
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        ctx.moveTo(hx - 10, hy - 7);
        ctx.lineTo(hx - 4, hy - 19);
        ctx.lineTo(hx + 6, hy - 18);
        ctx.lineTo(hx + 12, hy - 7);
        ctx.closePath();
        ctx.fill();
      } else if (charId === 'toji') {
        // Dark messy hair + lip scar
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(hx, hy - 5, r * 0.95, Math.PI * 0.95, Math.PI * 0.05);
        ctx.fill();
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hx + 4 * f, hy + 4);
        ctx.lineTo(hx + 9 * f, hy + 7);
        ctx.stroke();
      } else {
        // Default headband
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(hx - r + 1, hy - 3);
        ctx.lineTo(hx + r - 1, hy - 3);
        ctx.stroke();
      }

      // Flowing headband/energy ribbon tail for motion readability
      if (headbandTrail && headbandTrail.length > 1) {
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(headbandTrail[0].x, headbandTrail[0].y);
        for (let i = 1; i < headbandTrail.length; i++) {
          ctx.lineTo(headbandTrail[i].x, headbandTrail[i].y);
        }
        ctx.stroke();
      }
    }

    // Front arm
    drawSeg(j.shoulder, j.fElbow, color, lw * 0.95);
    drawSeg(j.fElbow, j.fHand, color, lw * 0.88);

    // Subuxa wrist cursed markings
    if (!silhouetteOnly && charId === 'subuxa') {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(j.fHand.x, j.fHand.y, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Higuruma's Judge Gavel connected to front hand
    if (!silhouetteOnly && charId === 'higuruma') {
      const f = facing || 1;
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(j.fHand.x, j.fHand.y);
      ctx.lineTo(j.fHand.x + f * 18, j.fHand.y - 16);
      ctx.stroke();
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(j.fHand.x + f * 14 - 7, j.fHand.y - 24, 14, 10, 2);
      ctx.fill();
      ctx.stroke();
    }

    // Toji's Inverted Spear / Blade connected to front hand (no cursed aura!)
    if (!silhouetteOnly && charId === 'toji') {
      const f = facing || 1;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(j.fHand.x, j.fHand.y);
      ctx.lineTo(j.fHand.x + f * 24, j.fHand.y - 14);
      ctx.stroke();
    }

    // Glowing fist highlights (skipped for Toji who has no Cursed Energy)
    if (!silhouetteOnly && accentColor && charId !== 'toji') {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(j.fHand.x, j.fHand.y, charId === 'todo' ? 5.0 : 4.2, 0, Math.PI * 2);
      ctx.arc(j.bHand.x, j.bHand.y, charId === 'todo' ? 4.4 : 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function shadeColor(hex, percent) {
    if (!hex || hex[0] !== '#') return hex;
    let num = parseInt(hex.slice(1), 16);
    let r = Math.min(255, Math.max(0, (num >> 16) + percent));
    let g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + percent));
    let b = Math.min(255, Math.max(0, (num & 0xff) + percent));
    return `rgb(${r},${g},${b})`;
  }

  SF.Poses = {
    BONES,
    LIBRARY,
    clonePose,
    lerpPose,
    computeJoints,
    drawSkeleton,
  };
})(window.StickFight);
