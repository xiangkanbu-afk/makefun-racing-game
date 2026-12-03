// The renderer: one canvas, a following camera for the race and a full-circuit view for
// the title and results. It paints the sand runoff, red-and-white kerbs, the asphalt with
// its checkered start line and boost pads, the infield lake and grandstand, every car with
// its own silhouette, drift smoke and skid marks, then the HUD: lap counter, position,
// speed readout, lap times, race clock and the track minimap.
import { FONT, PALETTE, RACE, VIEW } from './config.js';
import { BOOST_PADS, LANDMARKS, SAMPLES, SCENERY, TRACK_WIDTH, wrapIndex } from './track.js';
import { formatTime } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function trackPath() {
    ctx.beginPath();
    for (let i = 0; i < SAMPLES.length; i += 1) {
      const s = SAMPLES[i];
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
  }

  function drawWorld(view) {
    // Grass base with mowed stripes, wide enough to fill even the full-circuit view,
    // then the lake so the track strokes paint over its shore.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(view.camX - 2700, view.camY - 2300, 5400, 4600);
    ctx.fillStyle = PALETTE.grassDark;
    const stripe = 260;
    for (let x = Math.floor((view.camX - 2700) / stripe) * stripe; x < view.camX + 2700; x += stripe) {
      for (let y = Math.floor((view.camY - 2300) / stripe) * stripe; y < view.camY + 2300; y += stripe) {
        if (((x + y) / stripe) % 2 === 0) ctx.fillRect(x, y, stripe, stripe);
      }
    }
    const pond = LANDMARKS.pond;
    ctx.fillStyle = pond.color;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.sand;
    ctx.lineWidth = 16;
    ctx.stroke();

    // Runoff, kerbs and asphalt as ever-wider strokes of the centreline.
    trackPath();
    ctx.strokeStyle = PALETTE.sand;
    ctx.lineWidth = TRACK_WIDTH + 84;
    ctx.lineJoin = 'round';
    ctx.stroke();
    trackPath();
    ctx.strokeStyle = PALETTE.kerbRed;
    ctx.lineWidth = TRACK_WIDTH + 18;
    ctx.stroke();
    trackPath();
    ctx.strokeStyle = PALETTE.kerbWhite;
    ctx.setLineDash([46, 46]);
    ctx.stroke();
    ctx.setLineDash([]);
    trackPath();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_WIDTH;
    ctx.stroke();

    // Edge lines and the dashed centre line.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i < SAMPLES.length; i += 1) {
        const s = SAMPLES[i];
        const x = s.x + s.nx * side * (TRACK_WIDTH / 2 - 7);
        const y = s.y + s.ny * side * (TRACK_WIDTH / 2 - 7);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = PALETTE.asphaltEdge;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    trackPath();
    ctx.strokeStyle = 'rgba(245,215,110,0.5)';
    ctx.lineWidth = 4;
    ctx.setLineDash([34, 44]);
    ctx.stroke();
    ctx.setLineDash([]);

    drawStartLine();
    drawBoostPads(view.time);
    drawScenery();
    drawGrandstand();
    drawSkids(view.skids);
    drawGantry();
  }

  function drawStartLine() {
    const s = SAMPLES[0];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    const cell = TRACK_WIDTH / 8;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f4f1e6' : '#15161a';
        ctx.fillRect(-10 + row * 10, -TRACK_WIDTH / 2 + col * cell, 10, cell);
      }
    }
    ctx.restore();
  }

  function drawBoostPads(time) {
    for (const pad of BOOST_PADS) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      const pulse = 0.75 + 0.25 * Math.sin(time * 5 + pad.index);
      ctx.fillStyle = `rgba(255,120,20,${0.85 * pulse})`;
      ctx.fillRect(-26, -30, 52, 60);
      ctx.fillStyle = '#ffe9c9';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-12, i * 18 - 7);
        ctx.lineTo(8, i * 18);
        ctx.lineTo(-12, i * 18 + 7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawScenery() {
    for (const prop of SCENERY) {
      if (prop.kind === 'tree') {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        ctx.ellipse(prop.x + 6, prop.y + 8, prop.r, prop.r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.tree;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, prop.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.treeLight;
        ctx.beginPath();
        ctx.arc(prop.x - prop.r * 0.25, prop.y - prop.r * 0.25, prop.r * 0.62, 0, Math.PI * 2);
        ctx.fill();
      } else {
        for (let ring = 0; ring < 3; ring += 1) {
          ctx.fillStyle = ring % 2 === 0 ? PALETTE.tyre : PALETTE.kerbRed;
          ctx.beginPath();
          ctx.arc(prop.x + (ring - 1) * 7, prop.y, prop.r * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#101216';
          ctx.beginPath();
          ctx.arc(prop.x + (ring - 1) * 7, prop.y, prop.r * 0.24, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawGrandstand() {
    const g = LANDMARKS.grandstand;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-g.width / 2, -g.height / 2, g.width, g.height);
    for (let row = 0; row < 5; row += 1) {
      ctx.fillStyle = row % 2 === 0 ? '#c94f38' : '#e8e0cc';
      ctx.fillRect(-g.width / 2 + 10, -g.height / 2 + 10 + row * 15, g.width - 20, 9);
    }
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-g.width / 2 - 8, -g.height / 2 - 16, g.width + 16, 14);
    ctx.restore();
  }

  function drawGantry() {
    const s = SAMPLES[0];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-4, -TRACK_WIDTH / 2 - 34, 8, 40);
    ctx.fillRect(-4, TRACK_WIDTH / 2 - 6, 8, 40);
    ctx.fillStyle = '#15161a';
    ctx.fillRect(-16, -TRACK_WIDTH / 2 - 40, 32, 26);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(LANDMARKS.gantryText, 0, -TRACK_WIDTH / 2 - 27);
    ctx.restore();
  }

  function drawSkids(skids) {
    ctx.strokeStyle = 'rgba(18,18,20,0.5)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const skid of skids) {
      ctx.moveTo(skid.x1, skid.y1);
      ctx.lineTo(skid.x2, skid.y2);
    }
    ctx.stroke();
  }

  function drawCar(car, isPlayerCar) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 27, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels, turned with the steering.
    ctx.fillStyle = '#101114';
    for (const [wx, wy] of [[-14, -13], [14, -13], [-14, 13], [14, 13]]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (wy < 0 || wx > 0) ctx.rotate(car.steerVisual * 0.4 * (wx > 0 ? 1 : 0));
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
    const d = car.driver;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.roundRect(-23, -11.5, 46, 23, 8);
    ctx.fill();
    if (d.style === 'spoiler') {
      ctx.fillStyle = d.trim;
      ctx.fillRect(-26, -13, 6, 26);
      ctx.fillRect(-21, -10, 4, 20);
    }
    if (d.style === 'stripe') {
      ctx.fillStyle = d.trim;
      ctx.fillRect(-23, -3.5, 46, 7);
    }
    // Cabin, windshield and nose.
    ctx.fillStyle = '#18242e';
    ctx.beginPath();
    ctx.roundRect(-8, -9, 17, 18, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(170,220,245,0.85)';
    ctx.beginPath();
    ctx.roundRect(6, -8, 5, 16, 2);
    ctx.fill();
    ctx.fillStyle = d.trim;
    ctx.beginPath();
    ctx.roundRect(15, -8, 8, 16, 3);
    ctx.fill();
    if (car.boost > 0) {
      ctx.fillStyle = 'rgba(255,150,40,0.9)';
      ctx.beginPath();
      ctx.moveTo(-24, -5);
      ctx.lineTo(-24 - 12 - Math.random() * 10, 0);
      ctx.lineTo(-24, 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    if (isPlayerCar) {
      // A floating marker so the player's car is never lost in the pack.
      ctx.save();
      ctx.translate(car.x, car.y - 42);
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(-9, -4);
      ctx.lineTo(9, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.55;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function drawHud(view) {
    const race = view.race;
    const player = race.player;
    ctx.textBaseline = 'alphabetic';
    // Lap and position, top left.
    panel(16, 14, 208, 86);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 30, 52);
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText(`POS ${view.position}/6`, 30, 86);

    // Times, top right.
    panel(906, 14, 358, 86);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(`TIME  ${formatTime(race.time)}`, 922, 40);
    ctx.fillText(`LAST  ${formatTime(player.lastLap)}`, 922, 64);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText(`BEST  ${formatTime(player.bestLap)}`, 922, 88);

    // Speed readout, bottom left: big number, unit, and a bar to the car's top speed.
    panel(16, 596, 252, 108);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText(String(Math.round(view.speedKmh)), 30, 660);
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText('km/h', 150, 660);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(30, 676, 220, 10);
    ctx.fillStyle = player.boost > 0 ? '#ff7a1a' : PALETTE.accent;
    ctx.fillRect(30, 676, 220 * Math.min(1, view.speedKmh / 300), 10);
    if (player.offTrack && view.screen === SCREEN_RACE) {
      ctx.fillStyle = '#ff5a47';
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText('OFF TRACK', 30, 628);
    }

    drawMinimap(view);
    drawStandings(view);

    if (view.message) {
      ctx.textAlign = 'center';
      ctx.font = `bold 34px ${FONT}`;
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText(view.message, VIEW.width / 2, 128);
    }
    if (view.wrongWay) {
      ctx.textAlign = 'center';
      ctx.font = `bold 40px ${FONT}`;
      ctx.fillStyle = '#ff5a47';
      ctx.fillText('WRONG WAY!', VIEW.width / 2, 190);
    }
    if (view.muted) {
      ctx.textAlign = 'right';
      ctx.font = `15px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText('MUTED (M)', 1250, 700);
    }
  }

  function drawStandings(view) {
    panel(1096, 470, 168, 132);
    ctx.font = `bold 14px ${FONT}`;
    ctx.textAlign = 'left';
    view.standings.forEach((car, i) => {
      ctx.fillStyle = car.isPlayer ? PALETTE.accent : PALETTE.text;
      const gap = car.finished ? formatTime(car.finishTime) : i === 0 ? 'LEADER' : `+${Math.max(0, (view.standings[0].progress - car.progress) / 16).toFixed(1)}s`;
      ctx.fillText(`${i + 1}. ${car.driver.name}  ${car.isPlayer || i === 0 || car.finished ? gap : gap}`, 1108, 496 + i * 18);
    });
  }

  function drawMinimap(view) {
    const w = 196;
    const h = 128;
    const x0 = 1052;
    const y0 = 452 - 146;
    panel(x0 - 8, y0 - 8, w + 16, h + 16);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const s of SAMPLES) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
    }
    const scale = Math.min(w / (maxX - minX), h / (maxY - minY));
    const mapX = (x) => x0 + (x - minX) * scale;
    const mapY = (y) => y0 + (y - minY) * scale;
    ctx.beginPath();
    SAMPLES.forEach((s, i) => {
      if (i === 0) ctx.moveTo(mapX(s.x), mapY(s.y));
      else ctx.lineTo(mapX(s.x), mapY(s.y));
    });
    ctx.closePath();
    ctx.strokeStyle = '#d8d4c4';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of view.race.cars) {
      ctx.fillStyle = car.isPlayer ? PALETTE.accent : car.driver.color;
      ctx.beginPath();
      ctx.arc(mapX(car.x), mapY(car.y), car.isPlayer ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCountdown(view) {
    const left = Math.ceil(view.countdown);
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = view.countdown <= 3 - i ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 52 + i * 52, 150, 19, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = `bold 92px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    if (view.countdown > 0.15) ctx.fillText(String(Math.max(1, left)), VIEW.width / 2, 300);
  }

  function drawTitle(view) {
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 74px ${FONT}`;
    ctx.fillText('CINDER COVE', VIEW.width / 2, 218);
    ctx.fillText('GRAND PRIX', VIEW.width / 2, 296);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `22px ${FONT}`;
    ctx.fillText('3 laps · 6 cars · one lakeside circuit with a hairpin, boost pads and a drift button', VIEW.width / 2, 344);
    panel(390, 386, 500, 178);
    ctx.font = `20px ${FONT}`;
    ctx.textAlign = 'left';
    const lines = [
      'DRIVE      Arrow keys or WASD',
      'DRIFT      Hold SPACE in a corner',
      'PAUSE     P      MUTE  M      RESTART  R',
      'Cross the checkered line after 3 laps.',
      'Grass is slow. Orange pads are boost.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 420, 428 + i * 32));
    ctx.textAlign = 'center';
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW.width / 2, 624);
    if (view.storedBest) {
      ctx.font = `18px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`Your best lap here: ${formatTime(view.storedBest)}`, VIEW.width / 2, 662);
    }
  }

  function drawFinished(view) {
    ctx.fillStyle = 'rgba(8,10,14,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 58px ${FONT}`;
    ctx.fillText(view.position === 1 ? 'YOU WIN!' : `FINISH — P${view.position}`, VIEW.width / 2, 148);
    panel(340, 178, 600, 330);
    ctx.font = `bold 19px ${FONT}`;
    ctx.textAlign = 'left';
    view.standings.forEach((car, i) => {
      ctx.fillStyle = car.isPlayer ? PALETTE.accent : PALETTE.text;
      const time = car.finished ? formatTime(car.finishTime) : `lap ${Math.min(car.lap, RACE.laps)} · still running`;
      ctx.fillText(`${i + 1}.  ${car.driver.name.padEnd(6, ' ')}  ${time}`, 376, 224 + i * 34);
    });
    ctx.font = `18px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    const player = view.race.player;
    ctx.fillText(`Your best lap: ${formatTime(player.bestLap)}    Total: ${formatTime(player.finishTime)}`, 376, 224 + 6 * 34 + 16);
    ctx.textAlign = 'center';
    ctx.font = `bold 25px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText('PRESS ENTER OR R TO RACE AGAIN', VIEW.width / 2, 580);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, 340);
    ctx.font = `20px ${FONT}`;
    ctx.fillText('P or Enter to resume · R to restart', VIEW.width / 2, 384);
  }

  /** Paint one frame. `view` carries the race, the screen, the camera extras and the HUD numbers. */
  function draw(view) {
    const race = view.race;
    const overview = view.screen === SCREEN_TITLE || view.screen === SCREEN_FINISHED;
    ctx.fillStyle = '#101216';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    if (overview) {
      const scale = Math.min(VIEW.width / 4300, VIEW.height / 3950);
      ctx.translate(VIEW.width / 2, VIEW.height / 2);
      ctx.scale(scale, scale);
      view.camX = 0;
      view.camY = 0;
      ctx.translate(120, 60);
    } else {
      const zoom = view.zoom || 0.62;
      ctx.translate(VIEW.width / 2, VIEW.height / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-view.camX, -view.camY);
    }
    drawWorld(view);
    for (const car of race.cars) drawCar(car, car.isPlayer);
    drawParticles(view.particles);
    ctx.restore();

    if (!overview) drawHud(view);
    if (view.screen === SCREEN_COUNTDOWN) drawCountdown(view);
    if (view.screen === SCREEN_TITLE) drawTitle(view);
    if (view.screen === SCREEN_FINISHED) drawFinished(view);
    if (view.screen === SCREEN_PAUSED) drawPaused();
    void wrapIndex;
  }

  return { draw };
}
