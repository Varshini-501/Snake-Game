import { initialState, directions } from "../context/reducers";

export let isInFrame = false;

const snakeStore = {
  canvasWidth: 0,
  canvasHeight: 0,
  notFirstInitFrame: true,
  startedAnimationFrame: false,
  frameDebounce: 320,
  unit: 0,
  bgSnakes: [],
  bgSnakesInited: false,
  canvasSized: false,
  // Synchronous flag — set to true the moment a fatal collision is detected
  // this tick. Blocks snakeEating / updateSnakeLength from running on the
  // same frame before React's async dispatch has updated isGameOver.
  collisionThisFrame: false,
};

// ─── Canvas Init ──────────────────────────────────────────────────────────────

export function initCanvas(canvas) {
  const ctx = canvas.getContext("2d");

  if (!snakeStore.canvasSized) {
    const { widthPortion, heightPortion } = initialState.globalValues.snakeCanvas;
    ctx.canvas.width  = window.innerWidth  * widthPortion;
    ctx.canvas.height = window.innerHeight * heightPortion;
    snakeStore.canvasWidth  = ctx.canvas.width;
    snakeStore.canvasHeight = ctx.canvas.height;
    snakeStore.canvasSized  = true;
  }

  drawCheckerboard(ctx, snakeStore.canvasWidth, snakeStore.canvasHeight);
}

function drawCheckerboard(ctx, width, height) {
  const unit = initialState.globalValues.unit;
  for (let row = 0; row < Math.ceil(height / unit); row++) {
    for (let col = 0; col < Math.ceil(width / unit); col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? "#a8d848" : "#98c838";
      ctx.fillRect(col * unit, row * unit, unit, unit);
    }
  }
}

// ─── Background Snake Silhouettes ─────────────────────────────────────────────

function initBgSnakes(width, height) {
  snakeStore.bgSnakes = Array.from({ length: 4 }, (_, i) => {
    const angle = (i / 4) * Math.PI * 2;
    return {
      x:            width  * (0.15 + i * 0.22),
      y:            height * (0.2  + (i % 2) * 0.45),
      dir:          angle,
      length:       12 + i * 2,
      speed:        0.5 + i * 0.12,
      color:        `rgba(0,${55 + i * 8},0,${0.07 + i * 0.01})`,
      segments:     [],
      turnTimer:    0,
      turnInterval: 70 + i * 25,
    };
  });
  snakeStore.bgSnakes.forEach((s) => {
    s.segments = Array.from({ length: s.length }, (_, j) => ({
      x: s.x - Math.cos(s.dir) * j * 16,
      y: s.y - Math.sin(s.dir) * j * 16,
    }));
  });
  snakeStore.bgSnakesInited = true;
}

function drawBgSnakes(ctx, width, height) {
  if (!snakeStore.bgSnakesInited) initBgSnakes(width, height);

  snakeStore.bgSnakes.forEach((snake) => {
    snake.turnTimer++;
    if (snake.turnTimer >= snake.turnInterval) {
      snake.dir      += (Math.random() - 0.5) * 0.7;
      snake.turnTimer = 0;
    }
    snake.dir += (Math.random() - 0.5) * 0.025;
    snake.x   += Math.cos(snake.dir) * snake.speed;
    snake.y   += Math.sin(snake.dir) * snake.speed;

    if (snake.x < -30)          snake.x = width  + 30;
    if (snake.x > width  + 30)  snake.x = -30;
    if (snake.y < -30)          snake.y = height + 30;
    if (snake.y > height + 30)  snake.y = -30;

    snake.segments.unshift({ x: snake.x, y: snake.y });
    snake.segments = snake.segments.slice(0, snake.length);

    if (snake.segments.length < 2) return;

    ctx.save();
    ctx.lineCap  = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < snake.segments.length; i++) {
      const t  = i / snake.length;
      const lw = 10 * (1 - t);
      if (lw < 1) continue;
      ctx.beginPath();
      ctx.moveTo(snake.segments[i - 1].x, snake.segments[i - 1].y);
      ctx.lineTo(snake.segments[i].x,     snake.segments[i].y);
      ctx.strokeStyle = snake.color;
      ctx.lineWidth   = lw;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(snake.segments[0].x, snake.segments[0].y, 6, 0, Math.PI * 2);
    ctx.fillStyle = snake.color;
    ctx.fill();
    ctx.restore();
  });
}

// ─── Game Loop ────────────────────────────────────────────────────────────────

export function updateGameFrame(state, canvas, contextCallbacks) {
  const ctx = canvas.getContext("2d");
  const {
    updateUnit, updateFood, updateSnakePosition,
    updateSnakeLength, updateGameStatus,
  } = contextCallbacks;

  return (timestamp) => {
    if (!snakeStore.startedAnimationFrame)
      snakeStore.startedAnimationFrame = timestamp;

    const progress = timestamp - snakeStore.startedAnimationFrame;
    isInFrame = progress > snakeStore.frameDebounce;

    if (isInFrame && !state.globalValues.isGameOver) {

      // Reset the per-frame collision flag at the START of each tick
      snakeStore.collisionThisFrame = false;

      initCanvas(canvas);
      drawBgSnakes(ctx, snakeStore.canvasWidth, snakeStore.canvasHeight);

      // ── Collision checks ──────────────────────────────────────────────
      // Checks set collisionThisFrame = true synchronously so eating/growing
      // is blocked on the same frame before React processes the dispatch.
      // NOTE: wall touch is NOT a collision — snake wraps to the other side.

      checkObstacleCollision(state, updateGameStatus);
      if (isGameOver(state.players)) {
        snakeStore.collisionThisFrame = true;
        updateGameStatus();
      }

      // ── Only eat / grow if NO collision happened this frame ───────────
      if (!snakeStore.collisionThisFrame) {
        snakeEating(state, updateFood, updateSnakeLength);
      }

      // Always move (the reducer guards velocity === 0)
      updateSnakePosition();

      redrawSnake(state, ctx);
      redrawFood(state, ctx);
      drawObstacles(state, ctx);

      snakeStore.startedAnimationFrame = false;

      if (snakeStore.notFirstInitFrame) {
        updateUnit();
        updateFood();
        snakeStore.unit = state.globalValues.unit;
        snakeStore.notFirstInitFrame = false;
      }
    }

    requestAnimationFrame(updateGameFrame(state, canvas, contextCallbacks));
  };
}

// ─── Snake Position — wraps around when hitting a wall ───────────────────────

export function generateSnakePosition(requiredInfo) {
  const { currentLength, currentTrails, currentXYVelocity } = requiredInfo;
  const { xVelocity, yVelocity } = currentXYVelocity;
  const { canvasWidth, canvasHeight, unit } = snakeStore;
  const [xp, yp] = currentTrails[0];

  // How many cells fit in the canvas (integer)
  const cols = Math.floor(canvasWidth  / unit);
  const rows = Math.floor(canvasHeight / unit);

  // Advance by one cell then wrap using modulo on the cell index
  const colNow  = Math.round(xp / unit);
  const rowNow  = Math.round(yp / unit);
  const colNext = ((colNow + Math.round(xVelocity / unit)) % cols + cols) % cols;
  const rowNext = ((rowNow + Math.round(yVelocity / unit)) % rows + rows) % rows;

  const newX = colNext * unit;
  const newY = rowNext * unit;

  const newTrails = [[newX, newY], ...currentTrails].slice(0, currentLength);
  return newTrails;
}

// ─── Snake Drawing ────────────────────────────────────────────────────────────

function getSnakeDirection(player) {
  // Use velocity directly — trail geometry breaks after a wall wrap
  // because head and neck end up on opposite sides of the canvas.
  const { xVelocity, yVelocity } = player;
  if (xVelocity > 0) return "RIGHT";
  if (xVelocity < 0) return "LEFT";
  if (yVelocity > 0) return "DOWN";
  if (yVelocity < 0) return "UP";
  // Still stationary — peek at trails
  if (player.trails.length < 2) return "RIGHT";
  const [x1] = player.trails[0];
  const [x2] = player.trails[1];
  return x1 >= x2 ? "RIGHT" : "LEFT";
}

export function redrawSnake(state, ctx) {
  state.players.forEach((player) => {
    const { trails, color } = player;
    const unit      = state.globalValues.unit;
    const direction = getSnakeDirection(player);

    if (trails.length === 0) return;

    const cx    = (t) => t[0] + unit / 2;
    const cy    = (t) => t[1] + unit / 2;
    const bodyR = unit / 2 - 1;

    // ── Split trails into continuous segments at wrap boundaries ─────────
    // When two consecutive points are > 1.5 cells apart a wrap occurred.
    // Each segment is drawn as its own path so the stroke never stretches
    // across the board.
    const wrapThreshold = unit * 1.5;

    const buildSegments = (allTrails) => {
      const segs = [];
      let cur = [allTrails[0]];
      for (let i = 1; i < allTrails.length; i++) {
        const dx = Math.abs(cx(allTrails[i]) - cx(allTrails[i - 1]));
        const dy = Math.abs(cy(allTrails[i]) - cy(allTrails[i - 1]));
        if (dx > wrapThreshold || dy > wrapThreshold) {
          segs.push(cur);
          cur = [allTrails[i]];
        } else {
          cur.push(allTrails[i]);
        }
      }
      segs.push(cur);
      return segs;
    };

    const drawSegment = (seg) => {
      if (seg.length === 0) return;
      ctx.beginPath();
      ctx.moveTo(cx(seg[0]), cy(seg[0]));
      for (let i = 1; i < seg.length; i++) {
        const mx = (cx(seg[i - 1]) + cx(seg[i])) / 2;
        const my = (cy(seg[i - 1]) + cy(seg[i])) / 2;
        ctx.quadraticCurveTo(cx(seg[i - 1]), cy(seg[i - 1]), mx, my);
      }
      ctx.lineTo(cx(seg[seg.length - 1]), cy(seg[seg.length - 1]));
    };

    const segments = buildSegments(trails);

    ctx.save();
    ctx.lineCap  = "round";
    ctx.lineJoin = "round";

    if (trails.length > 1) {
      segments.forEach((seg) => {
        if (seg.length < 1) return;

        // Pass 1 — dark outline
        drawSegment(seg);
        ctx.strokeStyle = darkenColor(color, 50);
        ctx.lineWidth   = bodyR * 2 + 3;
        ctx.stroke();

        // Pass 2 — solid colour
        drawSegment(seg);
        ctx.strokeStyle = color;
        ctx.lineWidth   = bodyR * 2;
        ctx.stroke();

        // Pass 3 — highlight sheen
        drawSegment(seg);
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.lineWidth   = bodyR * 0.7;
        ctx.stroke();
      });
    }

    // Head always on top
    drawSnakeHead(ctx, trails[0][0], trails[0][1], unit, color, direction);
    ctx.restore();
  });
}

function drawSnakeHead(ctx, cellX, cellY, unit, color, direction) {
  const r  = unit / 2 - 1;
  const cx = cellX + unit / 2;
  const cy = cellY + unit / 2;

  ctx.save();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.05, 0, Math.PI * 2);
  const hg = ctx.createRadialGradient(cx - r*0.25, cy - r*0.25, r*0.05, cx, cy, r*1.05);
  hg.addColorStop(0, lightenColor(color, 55));
  hg.addColorStop(1, color);
  ctx.fillStyle   = hg;
  ctx.fill();
  ctx.strokeStyle = darkenColor(color, 45);
  ctx.lineWidth   = 2;
  ctx.stroke();

  const eyeR   = r * 0.27;
  const eyeOff = r * 0.38;
  let eyes = [];
  if      (direction === "RIGHT") eyes = [[cx + r*0.2, cy - eyeOff], [cx + r*0.2, cy + eyeOff]];
  else if (direction === "LEFT")  eyes = [[cx - r*0.2, cy - eyeOff], [cx - r*0.2, cy + eyeOff]];
  else if (direction === "UP")    eyes = [[cx - eyeOff, cy - r*0.2], [cx + eyeOff, cy - r*0.2]];
  else                            eyes = [[cx - eyeOff, cy + r*0.2], [cx + eyeOff, cy + r*0.2]];

  eyes.forEach(([ex, ey]) => {
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
    ctx.fillStyle = "white"; ctx.fill();
    ctx.strokeStyle = "#222"; ctx.lineWidth = 0.8; ctx.stroke();

    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = "#111"; ctx.fill();

    ctx.beginPath();
    ctx.arc(ex - eyeR*0.2, ey - eyeR*0.2, eyeR*0.22, 0, Math.PI*2);
    ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fill();
  });

  ctx.strokeStyle = "#e53935";
  ctx.lineWidth   = 1.5;
  ctx.lineCap     = "round";

  let tx = cx, ty = cy, dx = 0, dy = 0;
  if      (direction === "RIGHT") { tx = cx + r; dx =  1; }
  else if (direction === "LEFT")  { tx = cx - r; dx = -1; }
  else if (direction === "UP")    { ty = cy - r; dy = -1; }
  else                            { ty = cy + r; dy =  1; }

  const tLen = unit * 0.36;
  const fLen = unit * 0.13;

  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(tx + dx*tLen, ty + dy*tLen);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(tx + dx*tLen, ty + dy*tLen);
  ctx.lineTo(tx + dx*(tLen+fLen) + dy*fLen*0.55, ty + dy*(tLen+fLen) + dx*fLen*0.55);
  ctx.moveTo(tx + dx*tLen, ty + dy*tLen);
  ctx.lineTo(tx + dx*(tLen+fLen) - dy*fLen*0.55, ty + dy*(tLen+fLen) - dx*fLen*0.55);
  ctx.stroke();

  ctx.restore();
}

// ─── Food Drawing ─────────────────────────────────────────────────────────────

function appleShape(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + r);
  ctx.bezierCurveTo(cx-r*1.0, cy+r*0.4,  cx-r*1.0, cy-r*0.1,  cx-r*0.42, cy-r*0.42);
  ctx.bezierCurveTo(cx-r*0.1, cy-r*0.7,  cx-r*0.1, cy-r*0.9,  cx,        cy-r*0.62);
  ctx.bezierCurveTo(cx+r*0.1, cy-r*0.9,  cx+r*0.1, cy-r*0.7,  cx+r*0.42, cy-r*0.42);
  ctx.bezierCurveTo(cx+r*1.0, cy-r*0.1,  cx+r*1.0, cy+r*0.4,  cx,        cy+r);
  ctx.closePath();
}

function drawStem(ctx, cx, cy, r, cellY, stemColor, leafColor) {
  const top = cellY + 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r*0.62);
  ctx.quadraticCurveTo(cx+r*0.28, cy-r*1.08, cx+r*0.1, Math.max(top, cy-r*1.18));
  ctx.strokeStyle = stemColor;
  ctx.lineWidth   = 1.8;
  ctx.lineCap     = "round";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx+r*0.1,  cy-r*0.94);
  ctx.quadraticCurveTo(cx+r*0.58, cy-r*1.14, cx+r*0.44, cy-r*0.72);
  ctx.quadraticCurveTo(cx+r*0.1,  cy-r*0.80, cx+r*0.1,  cy-r*0.94);
  ctx.fillStyle = leafColor;
  ctx.fill();
}

function drawSparkle(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, ma = a + Math.PI / 4;
    ctx.lineTo(cx + Math.cos(a)*size,      cy + Math.sin(a)*size);
    ctx.lineTo(cx + Math.cos(ma)*size*0.4, cy + Math.sin(ma)*size*0.4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawApple(ctx, cellX, cellY, unit) {
  const cx = cellX + unit/2, cy = cellY + unit/2 + unit*0.04, r = unit/2 - 1;
  ctx.save();
  const ag = ctx.createRadialGradient(cx-r*0.3, cy-r*0.3, r*0.05, cx, cy, r);
  ag.addColorStop(0, "#ff6b6b"); ag.addColorStop(0.5, "#e53935"); ag.addColorStop(1, "#b71c1c");
  ctx.fillStyle = ag;
  appleShape(ctx, cx, cy, r);
  ctx.fill();
  ctx.strokeStyle = "#7f0000"; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx-r*0.22, cy-r*0.28, r*0.18, r*0.30, -0.5, 0, Math.PI*2);
  ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fill();
  drawStem(ctx, cx, cy, r, cellY, "#5d4037", "#43a047");
  ctx.restore();
}

function drawGoldenApple(ctx, cellX, cellY, unit) {
  const cx = cellX + unit/2, cy = cellY + unit/2 + unit*0.04, r = unit/2 - 1;
  ctx.save();
  const gg = ctx.createRadialGradient(cx-r*0.3, cy-r*0.3, r*0.05, cx, cy, r);
  gg.addColorStop(0, "#fff9c4"); gg.addColorStop(0.4, "#fdd835"); gg.addColorStop(1, "#f57f17");
  ctx.fillStyle = gg;
  appleShape(ctx, cx, cy, r);
  ctx.fill();
  ctx.strokeStyle = "#e65100"; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx-r*0.22, cy-r*0.28, r*0.2, r*0.32, -0.5, 0, Math.PI*2);
  ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fill();
  drawSparkle(ctx, cx+r*0.55, cy-r*0.55, r*0.15, "#fff176");
  drawSparkle(ctx, cx-r*0.60, cy+r*0.35, r*0.10, "#fff9c4");
  drawStem(ctx, cx, cy, r, cellY, "#5d4037", "#66bb6a");
  ctx.restore();
}

function drawDisguisedBomb(ctx, cellX, cellY, unit) {
  const cx = cellX + unit/2, cy = cellY + unit/2 + unit*0.04, r = unit/2 - 1;
  ctx.save();
  const dg = ctx.createRadialGradient(cx-r*0.3, cy-r*0.3, r*0.05, cx, cy, r);
  dg.addColorStop(0, "#ccff90"); dg.addColorStop(0.5, "#76c442"); dg.addColorStop(1, "#33691e");
  ctx.fillStyle = dg;
  appleShape(ctx, cx, cy, r);
  ctx.fill();
  ctx.strokeStyle = "#1b5e20"; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx-r*0.22, cy-r*0.28, r*0.17, r*0.28, -0.5, 0, Math.PI*2);
  ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fill();
  drawStem(ctx, cx, cy, r, cellY, "#5d4037", "#2e7d32");
  ctx.restore();
}

export function redrawFood(state, ctx) {
  const unit = state.globalValues.unit;
  state.foods.forEach((food) => {
    if (!food) return;
    const { xPosition, yPosition, type } = food;
    if      (type === "apple")  drawApple(ctx, xPosition, yPosition, unit);
    else if (type === "golden") drawGoldenApple(ctx, xPosition, yPosition, unit);
    else if (type === "bomb")   drawDisguisedBomb(ctx, xPosition, yPosition, unit);
  });
}

// ─── Walls ────────────────────────────────────────────────────────────────────

export function drawObstacles(state, ctx) {
  const unit = state.globalValues.unit;
  state.obstacles.forEach((obs) => drawWall(ctx, obs.x, obs.y, unit));
}

function drawWall(ctx, cellX, cellY, unit) {
  const x = cellX, y = cellY, w = unit, h = unit;
  ctx.save();
  const wg = ctx.createLinearGradient(x, y, x, y + h);
  wg.addColorStop(0, "#8d6e63"); wg.addColorStop(0.5, "#6d4c41"); wg.addColorStop(1, "#4e342e");
  ctx.fillStyle = wg;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#3e2723"; ctx.lineWidth = 1;
  [[0, h/2, w, h/2], [w/2, 0, w/2, h/2], [w/4, h/2, w/4, h], [3*w/4, h/2, 3*w/4, h]]
    .forEach(([x1,y1,x2,y2]) => {
      ctx.beginPath(); ctx.moveTo(x+x1, y+y1); ctx.lineTo(x+x2, y+y2); ctx.stroke();
    });
  ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = "rgba(0,0,0,0.2)";        ctx.fillRect(x, y+h-2, w, 2);
  ctx.restore();
}

// ─── Food Generation ──────────────────────────────────────────────────────────

export function generateFoodPosition(state) {
  const { globalValues, foods, obstacles, players } = state;
  const { width: canvasWidth, height: canvasHeight } = globalValues.ctx.canvas;
  const unit = globalValues.unit;

  const newFood   = { id: "", color: "", type: "", xPosition: 0, yPosition: 0 };
  const margin    = 2;
  const maxCellX  = Math.floor(canvasWidth  / unit) - margin - 1;
  const maxCellY  = Math.floor(canvasHeight / unit) - margin - 1;
  let   attempts  = 0;

  const generateFood = () => {
    attempts++;
    const col = margin + Math.floor(Math.random() * (maxCellX - margin + 1));
    const row = margin + Math.floor(Math.random() * (maxCellY - margin + 1));
    newFood.xPosition = col * unit;
    newFood.yPosition = row * unit;

    const elapsed    = 100 - (globalValues.timeLeft || 100);
    const allowBombs = elapsed >= 30;
    const rand       = Math.random();

    if (allowBombs && rand > 0.80)  { newFood.type = "bomb";   newFood.color = "#76c442"; }
    else if (rand > 0.65)           { newFood.type = "golden"; newFood.color = "#fdd835"; }
    else                            { newFood.type = "apple";  newFood.color = "#e53935"; }
  };

  const isColliding = () => {
    const { xPosition: fx, yPosition: fy } = newFood;
    return (
      (foods     || []).some(f => f && f.xPosition === fx && f.yPosition === fy) ||
      (obstacles || []).some(o => o.x === fx && o.y === fy) ||
      (players   || []).some(p => p.trails.some(([tx, ty]) => tx === fx && ty === fy))
    );
  };

  generateFood();
  while (isColliding() && attempts < 200) generateFood();
  return newFood;
}

// ─── Eating ───────────────────────────────────────────────────────────────────

export function snakeEating(state, updateFoodPosition, updateSnakeLength) {
  const { players, foods, globalValues } = state;
  players.forEach((player, index) => {
    const [xPos, yPos] = player.trails[0];
    const eaten = (foods || []).filter(
      f => f && f.xPosition === xPos && f.yPosition === yPos
    );
    if (eaten.length > 0) {
      const food = eaten[0];
      if      (food.type === "apple")  globalValues.score = (globalValues.score || 0) + 10;
      else if (food.type === "golden") globalValues.score = (globalValues.score || 0) + 30;
      else if (food.type === "bomb")   globalValues.score = Math.max(0, (globalValues.score || 0) - 10);
      updateFoodPosition(food.id);
      updateSnakeLength(index);
    }
  });
}

// ─── Direction Check ──────────────────────────────────────────────────────────

export function checkDirection(movingDirection, snakeTrails, checkIsSameDirection = false) {
  if (snakeTrails.length < 2) return false;
  const [xHead, yHead]     = snakeTrails[0];
  const [xSecond, ySecond] = snakeTrails[1];
  let result = false;

  switch (movingDirection) {
    case directions.UP:    { const c = checkIsSameDirection ? yHead < ySecond : yHead > ySecond; result = xHead === xSecond && c; break; }
    case directions.RIGHT: { const c = checkIsSameDirection ? xHead > xSecond : xHead < xSecond; result = yHead === ySecond && c; break; }
    case directions.DOWN:  { const c = checkIsSameDirection ? yHead > ySecond : yHead < ySecond; result = xHead === xSecond && c; break; }
    case directions.LEFT:  { const c = checkIsSameDirection ? xHead < xSecond : xHead > xSecond; result = yHead === ySecond && c; break; }
    default: result = false;
  }
  return result;
}

// ─── Game Over Checks ─────────────────────────────────────────────────────────

function isGameOver(players) {
  return players.some((player, index) => {
    const others = players.flatMap((p, i) =>
      i !== index ? p.trails : p.trails.slice(1)
    );
    const [xh, yh] = player.trails[0];
    return others.some(([nx, ny]) => nx === xh && ny === yh);
  });
}

function checkObstacleCollision(state, updateGameStatus) {
  if (state.globalValues.isGameOver || snakeStore.collisionThisFrame) return;
  const [xh, yh] = state.players[0].trails[0];

  // Check current head AND predicted next position
  const player = state.players[0];
  const nextX  = xh + player.xVelocity;
  const nextY  = yh + player.yVelocity;

  const hitsObstacle = (state.obstacles || []).some(
    o => (o.x === xh && o.y === yh) || (o.x === nextX && o.y === nextY)
  );

  if (hitsObstacle) {
    snakeStore.collisionThisFrame = true;
    updateGameStatus();
  }
}

// ─── Utils ────────────────────────────────────────────────────────────────────

function lightenColor(hex, amount) {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgb(${Math.min(255,(n>>16)+amount)},${Math.min(255,((n>>8)&0xff)+amount)},${Math.min(255,(n&0xff)+amount)})`;
}

function darkenColor(hex, amount) {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgb(${Math.max(0,(n>>16)-amount)},${Math.max(0,((n>>8)&0xff)-amount)},${Math.max(0,(n&0xff)-amount)})`;
}