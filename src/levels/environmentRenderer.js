/**
 * Dedicated 2D Canvas environment renderer for G0535: Granary Anemometer.
 * Draws layered terraced grain elevators, connecting pipes, mechanical machinery,
 * wooden/metal platforms, grain chutes, volumetric lighting, and atmospheric depth.
 */

const INK = "#0c1017";

export class EnvironmentRenderer {
  /**
   * @param {number} worldWidth
   * @param {number} worldHeight
   */
  constructor(worldWidth, worldHeight) {
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this.time = 0;

    this.dustMotes = this._createDustMotes(48);
    this.steamWisps = this._createSteamWisps(14);
  }

  _createDustMotes(count) {
    const motes = [];
    for (let i = 0; i < count; i++) {
      motes.push({
        x: Math.random() * this.worldWidth,
        y: Math.random() * this.worldHeight,
        size: 1.2 + Math.random() * 2.2,
        alpha: 0.18 + Math.random() * 0.42,
        speedScale: 0.45 + Math.random() * 0.85,
        bobOffset: Math.random() * Math.PI * 2,
      });
    }
    return motes;
  }

  _createSteamWisps(count) {
    const wisps = [];
    for (let i = 0; i < count; i++) {
      wisps.push({
        x: 115 + (i % 3) * 320 + (Math.random() * 14 - 7),
        y: 120 + Math.random() * 140,
        r: 6 + Math.random() * 10,
        life: Math.random(),
      });
    }
    return wisps;
  }

  /**
   * @param {number} dt
   * @param {number} ambientWindX
   */
  update(dt, ambientWindX) {
    this.time += dt;

    for (const m of this.dustMotes) {
      m.x += (ambientWindX * 0.65 + 8) * m.speedScale * dt;
      m.y += Math.sin(this.time * 1.6 + m.bobOffset) * 10 * dt;
      if (m.x < -4) m.x = this.worldWidth + 4;
      if (m.x > this.worldWidth + 4) m.x = -4;
      if (m.y < -4) m.y = this.worldHeight + 4;
      if (m.y > this.worldHeight + 4) m.y = -4;
    }

    for (const w of this.steamWisps) {
      w.life += dt * 0.35;
      w.y -= dt * 22;
      w.x += ambientWindX * 0.12 * dt;
      if (w.life >= 1) {
        w.life = 0;
        w.y = 260;
      }
    }
  }

  /**
   * Renders all background & atmospheric layers behind entities using multi-layer parallax.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} levelId
   * @param {number} ambientWindX
   * @param {{ x: number, y: number }} [camera={ x: 0, y: 0 }]
   */
  renderBackdrop(ctx, levelId, ambientWindX, camera = { x: 0, y: 0 }) {
    this._drawCavernSky(ctx, camera);
    this._drawFarSilos(ctx, camera);
    this._drawMidgroundTowersAndPipes(ctx, levelId, camera);
    this._drawMechanicalMachinery(ctx, ambientWindX, camera);
    this._drawVolumetricLights(ctx, camera);
    this._drawAtmosphereParticles(ctx, camera);
  }

  _drawCavernSky(ctx, camera) {
    if (!this._skyGrad) {
      const grad = ctx.createLinearGradient(0, 0, 0, this.worldHeight);
      grad.addColorStop(0, "#121824");
      grad.addColorStop(0.45, "#192231");
      grad.addColorStop(1, "#221e22");
      this._skyGrad = grad;
    }
    ctx.fillStyle = this._skyGrad;
    ctx.fillRect(0, 0, this.worldWidth, this.worldHeight);

    // Distant clerestory windows along upper granary wall (0.15x parallax)
    ctx.save();
    ctx.translate(-camera.x * 0.15, -camera.y * 0.12);
    const windowXs = [110, 340, 580, 810, 1060, 1300];
    for (const wx of windowXs) {
      ctx.fillStyle = "rgba(244, 211, 130, 0.14)";
      ctx.fillRect(wx, 18, 54, 34);
      ctx.strokeStyle = "#263144";
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, 18, 54, 34);
      ctx.beginPath();
      ctx.moveTo(wx + 27, 18);
      ctx.lineTo(wx + 27, 52);
      ctx.moveTo(wx, 35);
      ctx.lineTo(wx + 54, 35);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawFarSilos(ctx, camera) {
    ctx.save();
    ctx.translate(-camera.x * 0.35, -camera.y * 0.28);
    const silos = [
      { x: 30, w: 96, topY: 95 },
      { x: 142, w: 112, topY: 68 },
      { x: 375, w: 120, topY: 82 },
      { x: 645, w: 108, topY: 64 },
      { x: 775, w: 128, topY: 88 },
      { x: 965, w: 115, topY: 72 },
      { x: 1140, w: 124, topY: 92 },
    ];

    for (const s of silos) {
      const bodyGrad = ctx.createLinearGradient(s.x, 0, s.x + s.w, 0);
      bodyGrad.addColorStop(0, "#151c28");
      bodyGrad.addColorStop(0.35, "#1e2738");
      bodyGrad.addColorStop(1, "#121822");
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(s.x, s.topY, s.w, this.worldHeight + 180 - s.topY);

      ctx.fillStyle = "#192130";
      ctx.beginPath();
      ctx.moveTo(s.x - 6, s.topY);
      ctx.lineTo(s.x + s.w * 0.5, s.topY - 28);
      ctx.lineTo(s.x + s.w + 6, s.topY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1.5;
      for (let ry = s.topY + 34; ry < this.worldHeight + 160; ry += 44) {
        ctx.beginPath();
        ctx.moveTo(s.x, ry);
        ctx.lineTo(s.x + s.w, ry);
        ctx.stroke();
      }
    }

    ctx.fillStyle = "#141b26";
    ctx.fillRect(0, 118, 1500, 12);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.1)";
    ctx.lineWidth = 1.5;
    for (let x = 0; x < 1500; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 118);
      ctx.lineTo(x + 14, 130);
      ctx.lineTo(x + 28, 118);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMidgroundTowersAndPipes(ctx, levelId, camera) {
    ctx.save();
    ctx.translate(-camera.x * 0.62, -camera.y * 0.52);
    const towers = [
      { x: 248, w: 86, y: 155, label: "G-01" },
      { x: 520, w: 92, y: 135, label: "G-02" },
      { x: 860, w: 90, y: 150, label: "G-03" },
    ];

    for (const t of towers) {
      const grad = ctx.createLinearGradient(t.x, 0, t.x + t.w, 0);
      grad.addColorStop(0, "#1d2534");
      grad.addColorStop(0.28, "#293448");
      grad.addColorStop(0.85, "#1a2230");
      grad.addColorStop(1, "#141a25");
      ctx.fillStyle = grad;
      ctx.fillRect(t.x, t.y, t.w, this.worldHeight + 180 - t.y);

      ctx.strokeStyle = "#10151f";
      ctx.lineWidth = 2;
      ctx.strokeRect(t.x, t.y, t.w, this.worldHeight + 180 - t.y);

      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.moveTo(t.x - 4, t.y);
      ctx.lineTo(t.x + t.w * 0.5, t.y - 22);
      ctx.lineTo(t.x + t.w + 4, t.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(226, 164, 66, 0.25)";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(t.label, t.x + t.w * 0.5, t.y + 34);
    }

    this._drawPipeRun(ctx, [
      { x: 0, y: 245 },
      { x: 248, y: 245 },
    ]);
    this._drawPipeRun(ctx, [
      { x: 334, y: 215 },
      { x: 520, y: 215 },
    ]);
    this._drawPipeRun(ctx, [
      { x: 612, y: 265 },
      { x: 860, y: 265 },
    ]);
    this._drawPipeRun(ctx, [
      { x: 950, y: 235 },
      { x: 1380, y: 235 },
    ]);
    if (levelId === "sector-03") {
      this._drawPipeRun(ctx, [
        { x: 430, y: 82 },
        { x: 520, y: 82 },
        { x: 520, y: 135 },
      ]);
    }
    ctx.restore();
  }

  _drawPipeRun(ctx, points) {
    if (points.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Outer ink outline
    ctx.strokeStyle = "#0e131c";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();

    // Main pipe body
    ctx.strokeStyle = "#3a475e";
    ctx.lineWidth = 10;
    ctx.stroke();

    // Top specular highlight
    ctx.strokeStyle = "#5b6d8c";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Animated grain-flow telemetry dashes inside horizontal spans
    const pulseOffset = (this.time * 42) % 36;
    ctx.strokeStyle = "rgba(226, 164, 66, 0.28)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 28]);
    ctx.lineDashOffset = -pulseOffset;
    ctx.stroke();
    ctx.setLineDash([]);

    // Flanged collars
    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;
      ctx.fillStyle = "#52637d";
      ctx.strokeStyle = "#0e131c";
      ctx.lineWidth = 1.5;
      ctx.fillRect(midX - 4, midY - 8, 8, 16);
      ctx.strokeRect(midX - 4, midY - 8, 8, 16);
    }

    ctx.restore();
  }

  _drawMechanicalMachinery(ctx, ambientWindX, camera) {
    ctx.save();
    ctx.translate(-camera.x * 0.62, -camera.y * 0.52);
    // Rotating ventilation exhaust fans mounted on midground towers
    const fans = [
      { x: 291, y: 280, r: 22 },
      { x: 566, y: 255, r: 24 },
      { x: 905, y: 270, r: 22 },
    ];
    const fanSpeed = 1.8 + Math.abs(ambientWindX) * 0.04;

    for (const f of fans) {
      ctx.save();
      ctx.translate(f.x, f.y);

      // Housing
      ctx.fillStyle = "#161d29";
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, f.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating fan blades
      ctx.save();
      ctx.rotate(this.time * fanSpeed);
      ctx.fillStyle = "#334155";
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath();
        ctx.ellipse(f.r * 0.46, 0, f.r * 0.42, 4.5, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Center cap
      ctx.fillStyle = "#b77936";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Bobbing counterweight pulley near left silo
    const bobY = 178 + Math.sin(this.time * 1.4) * 14;
    ctx.save();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(118, 124);
    ctx.lineTo(118, bobY);
    ctx.stroke();

    ctx.fillStyle = "#3b475c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(108, bobY, 20, 24);
    ctx.strokeRect(108, bobY, 20, 24);
    ctx.restore();

    // Grain hopper chute silhouette on lower background
    ctx.save();
    ctx.fillStyle = "#1c2331";
    ctx.strokeStyle = "#0e131c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(415, 445);
    ctx.lineTo(475, 445);
    ctx.lineTo(458, 500);
    ctx.lineTo(432, 500);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  _drawVolumetricLights(ctx, camera) {
    const shafts = [
      { topX: 115, w: 50, skew: 75 },
      { topX: 345, w: 50, skew: 75 },
      { topX: 585, w: 50, skew: 75 },
      { topX: 815, w: 50, skew: 75 },
      { topX: 1065, w: 50, skew: 75 },
    ];

    ctx.save();
    ctx.translate(-camera.x * 0.78, -camera.y * 0.78);
    for (const s of shafts) {
      const grad = ctx.createLinearGradient(s.topX, 45, s.topX + s.skew, 460);
      grad.addColorStop(0, "rgba(244, 211, 130, 0.08)");
      grad.addColorStop(1, "rgba(244, 211, 130, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(s.topX, 52);
    ctx.lineTo(s.topX + s.w, 52);
    ctx.lineTo(s.topX + s.w + s.skew + 40, 480);
    ctx.lineTo(s.topX + s.skew - 10, 480);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

  _drawAtmosphereParticles(ctx, camera) {
    ctx.save();
    ctx.translate(-camera.x * 0.78, -camera.y * 0.78);
    for (const m of this.dustMotes) {
      ctx.fillStyle = `rgba(244, 211, 130, ${m.alpha})`;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }

    for (const w of this.steamWisps) {
      const alpha = (1 - w.life) * 0.12;
      ctx.fillStyle = `rgba(203, 213, 225, ${alpha})`;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r * (0.7 + w.life * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Renders wooden, metal, and moving platforms with guide rails.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array} platforms
   */
  renderPlatforms(ctx, platforms) {
    for (const plat of platforms) {
      if (plat.moveX || plat.moveY) {
        this._drawMovingRail(ctx, plat);
      }
      if (plat.oneWay) {
        this._drawWoodenPlatform(ctx, plat);
      } else {
        this._drawMetalPlatform(ctx, plat);
      }
    }
  }

  _drawMovingRail(ctx, plat) {
    const ox = (plat.originX ?? plat.x) + plat.width * 0.5;
    const oy = (plat.originY ?? plat.y) + plat.height * 0.5;
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + (plat.moveX || 0), oy + (plat.moveY || 0));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  /**
   * Renders industrial steel access ladders.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array<{ x: number, y: number, width: number, height: number }>} ladders
   */
  renderLadders(ctx, ladders) {
    for (const l of ladders) {
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(l.x + 3, l.y);
      ctx.lineTo(l.x + 3, l.y + l.height);
      ctx.moveTo(l.x + l.width - 3, l.y);
      ctx.lineTo(l.x + l.width - 3, l.y + l.height);
      ctx.stroke();

      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Ladder rungs
      for (let ry = l.y + 10; ry < l.y + l.height - 4; ry += 14) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(l.x + 3, ry);
        ctx.lineTo(l.x + l.width - 3, ry);
        ctx.stroke();

        ctx.strokeStyle = "#e2a442";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawWoodenPlatform(ctx, plat) {
    const { x, y, width, height } = plat;
    ctx.save();

    // Subtle drop shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.fillRect(x + 2, y + height, width - 4, 5);

    // Timber plank body
    ctx.fillStyle = "#8a562d";
    ctx.fillRect(x, y, width, height);

    // Top highlight plank edge
    ctx.fillStyle = "#b77944";
    ctx.fillRect(x, y, width, 4);

    // Bottom shadow plank edge
    ctx.fillStyle = "#5c371b";
    ctx.fillRect(x, y + height - 3, width, 3);

    // Plank seam joints & iron nails
    ctx.strokeStyle = "#4b2c15";
    ctx.lineWidth = 1.5;
    for (let px = x + 36; px < x + width - 10; px += 36) {
      ctx.beginPath();
      ctx.moveTo(px, y + 2);
      ctx.lineTo(px, y + height - 2);
      ctx.stroke();
    }

    // Iron bracket caps at ends
    ctx.fillStyle = "#334155";
    ctx.fillRect(x, y, 8, height);
    ctx.fillRect(x + width - 8, y, 8, height);

    // Crisp 2px dark outline
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, height);

    ctx.restore();
  }

  _drawMetalPlatform(ctx, plat) {
    const { x, y, width, height } = plat;
    ctx.save();

    // Drop shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(x + 3, y + height, width - 6, 6);

    // Steel girder body
    const bodyGrad = ctx.createLinearGradient(0, y, 0, y + height);
    bodyGrad.addColorStop(0, "#38455c");
    bodyGrad.addColorStop(1, "#222b3a");
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(x, y, width, height);

    // Warm oxidized brass/amber catwalk deck plate
    ctx.fillStyle = "#c58638";
    ctx.fillRect(x, y, width, 5);
    ctx.fillStyle = "#e2a442";
    ctx.fillRect(x, y, width, 2);

    // Industrial girder truss pattern for thicker floors/catwalks
    if (height >= 24) {
      ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
      ctx.lineWidth = 2;
      for (let gx = x + 10; gx < x + width - 16; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, y + 8);
        ctx.lineTo(gx + 14, y + height - 4);
        ctx.lineTo(gx + 28, y + 8);
        ctx.stroke();
      }
    } else {
      // Rivets on thin catwalks
      ctx.fillStyle = "#64748b";
      for (let rx = x + 10; rx < x + width - 8; rx += 22) {
        ctx.fillRect(rx, y + 9, 3, 3);
      }
    }

    // Crisp 2px dark outline
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, height);

    ctx.restore();
  }

  /**
   * Renders the industrial Crown Exit Hatch.
   * @param {CanvasRenderingContext2D} ctx
   * @param {{ x: number, y: number, width: number, height: number }} goal
   * @param {boolean} unlocked
   */
  renderGoalHatch(ctx, goal, unlocked) {
    if (!goal) return;
    const { x, y, width, height } = goal;

    ctx.save();

    // Outer steel bulkhead frame
    ctx.fillStyle = "#263144";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(x - 4, y - 4, width + 8, height + 4);
    ctx.strokeRect(x - 4, y - 4, width + 8, height + 4);

    // Hatch door interior
    ctx.fillStyle = unlocked ? "#134e4a" : "#1e2532";
    ctx.fillRect(x, y, width, height);

    // Glowing portal / porthole
    const pulse = unlocked ? 0.65 + Math.sin(this.time * 5) * 0.25 : 0.2;
    ctx.fillStyle = unlocked
      ? `rgba(94, 234, 212, ${pulse})`
      : "rgba(100, 116, 139, 0.25)";
    ctx.beginPath();
    ctx.arc(x + width * 0.5, y + height * 0.42, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = unlocked ? "#5eead4" : "#475569";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ladder rungs inside hatch
    ctx.strokeStyle = unlocked ? "#99f6e4" : "#475569";
    ctx.lineWidth = 2;
    for (let ry = y + 32; ry < y + height - 4; ry += 8) {
      ctx.beginPath();
      ctx.moveTo(x + 9, ry);
      ctx.lineTo(x + width - 9, ry);
      ctx.stroke();
    }

    // Status beacon lamp on top
    ctx.fillStyle = unlocked ? "#5eead4" : "#f59e0b";
    ctx.beginPath();
    ctx.arc(x + width * 0.5, y - 9, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crisp status tag
    ctx.fillStyle = unlocked ? "#5eead4" : "#cbd5e1";
    ctx.font = "bold 10px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(unlocked ? "HATCH OPEN" : "LOCKED", x + width * 0.5, y - 17);

    ctx.restore();
  }

  /**
   * Renders painted industrial training stencils in Level 1 – The Calibration Room.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderTutorialStencils(ctx) {
    const signs = [
      { x: 105, y: 528, text: "MOVE: A / D   |   JUMP: SPACE" },
      { x: 250, y: 405, text: "PRESS [E] OR CLICK TO ROTATE" },
      { x: 475, y: 335, text: "EXACT MATCH = +2 MOVES" },
      { x: 915, y: 270, text: "EQUALIZE ALL TO 10.0 m/s" },
    ];

    ctx.save();
    ctx.font = "bold 11px Consolas, monospace";
    ctx.textAlign = "center";
    for (const s of signs) {
      const w = ctx.measureText(s.text).width + 16;
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.strokeStyle = "rgba(226, 164, 66, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.fillRect(s.x - w * 0.5, s.y - 12, w, 18);
      ctx.strokeRect(s.x - w * 0.5, s.y - 12, w, 18);
      ctx.fillStyle = "#f5d68a";
      ctx.fillText(s.text, s.x, s.y + 1);
    }
    ctx.restore();
  }

  /**
   * Renders animated cup-shaped anemometer rotors in the background during Main Menu.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderMenuShowcase(ctx) {
    this.renderBackdrop(ctx, "sector-01", 38);

    // Flanking foreground platforms & animated anemometer installations
    this.renderPlatforms(ctx, [
      { x: 0, y: 470, width: 960, height: 70 },
      { x: 40, y: 310, width: 175, height: 18 },
      { x: 745, y: 290, width: 175, height: 18 },
      { x: 95, y: 180, width: 115, height: 14, oneWay: true },
      { x: 750, y: 165, width: 115, height: 14, oneWay: true },
    ]);

    const showcaseRotors = [
      { x: 122, y: 245, mastH: 65, r: 22, speed: 3.1, color: "#5eead4" },
      { x: 152, y: 128, mastH: 52, r: 17, speed: 4.4, color: "#e2a442" },
      { x: 830, y: 225, mastH: 65, r: 24, speed: 3.6, color: "#5eead4" },
      { x: 808, y: 113, mastH: 52, r: 16, speed: 5.1, color: "#e2a442" },
      { x: 195, y: 410, mastH: 60, r: 19, speed: 2.7, color: "#e2a442" },
      { x: 775, y: 410, mastH: 60, r: 19, speed: 2.9, color: "#5eead4" },
    ];

    for (const rotor of showcaseRotors) {
      ctx.save();
      // Mast
      ctx.fillStyle = "#475569";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(rotor.x - 3, rotor.y, 6, rotor.mastH);
      ctx.strokeRect(rotor.x - 3, rotor.y, 6, rotor.mastH);

      // Soft telemetry glow
      ctx.fillStyle =
        rotor.color === "#5eead4"
          ? "rgba(94, 234, 212, 0.16)"
          : "rgba(226, 164, 66, 0.16)";
      ctx.beginPath();
      ctx.arc(rotor.x, rotor.y, rotor.r + 6, 0, Math.PI * 2);
      ctx.fill();

      // 3 spinning cup-shaped rotors
      const baseAngle = this.time * rotor.speed;
      for (let i = 0; i < 3; i++) {
        const angle = baseAngle + (i * Math.PI * 2) / 3;
        const armX = rotor.x + Math.cos(angle) * rotor.r;
        const armY = rotor.y + Math.sin(angle) * rotor.r;

        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(rotor.x, rotor.y);
        ctx.lineTo(armX, armY);
        ctx.stroke();

        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.save();
        ctx.translate(armX, armY);
        ctx.rotate(angle + Math.PI * 0.5);
        ctx.fillStyle = rotor.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Brass center hub
      ctx.fillStyle = "#b77936";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(rotor.x, rotor.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
