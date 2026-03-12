// Collaborative Drawing Application
let ws;
// Local-only build: remove remote realtime providers
let userId;
let currentBrush = 'jitter';
let currentColor = '#FF5733';
let brushChangeTimer = 10000; // 10 seconds
let lastBrushChange = Date.now();
let nextChangeIn = 10000;

// Drawing state
let isDrawing = false;
let currentStroke = [];
let allStrokes = [];

// Audio and tilt inputs
let mic;
let audioLevel = 0;
let amplitude;
let audioIntensity = 0;
const AUDIO_BOOST = 6;
const AUDIO_BASELINE = 0.02;
let tiltX = 0;
let tiltY = 0;
let audioEnabled = false;
let tiltEnabled = false;

// Brush parameters
const brushParams = {
  jitter: { size: 10, jitter: 2 },
  spray: { size: 15, density: 0.8 },
  trail: { size: 8, length: 20 },
  mic: { baseSize: 8, sensitivity: 2 },
  tilt: { size: 12, tiltFactor: 0.5 },
  square: { size: 12 },
  calligraphy: { width: 12 },
  hatch: { size: 8, hatchLength: 10 }
};

// WebSocket connection
function connectWebSocket() {
  // Determine WebSocket URL
  let wsUrl;
  
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    wsUrl = `${protocol}//${window.location.host}/ws`;
  } else {
    // In production, we might be on a static host (Vercel) connecting to a separate backend,
    // or on a unified host (Render/Heroku).
    // Try to connect to the current host first, or use a configured backend URL.
    
    // Check if we have a configured backend URL (you can set this in a global config or replace it during build)
    const backendUrl = window.BACKEND_URL || window.location.host;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // If backendUrl starts with http/https, parse it to get host
    let host = backendUrl;
    if (backendUrl.startsWith('http')) {
      const url = new URL(backendUrl);
      host = url.host;
    }
    
    wsUrl = `${protocol}//${host}/ws`;
  }
  
  ws = new WebSocket(wsUrl);
  
  ws.onopen = () => {
    console.log('Connected to server');
    updateConnectionStatus(true);
  };
  
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    handleWebSocketMessage(data);
  };
  
  ws.onclose = () => {
    console.log('Disconnected from server');
    updateConnectionStatus(false);
    // Reconnect logic for both localhost and production
    setTimeout(connectWebSocket, 3000);
  };
  
  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
    updateConnectionStatus(false);
  };
}

function connectSupabaseRealtime() {}

function handleWebSocketMessage(data) {
  switch (data.type) {
    case 'user_join':
      userId = data.userId;
      currentBrush = data.currentBrush;
      currentColor = data.currentColor;
      nextChangeIn = data.nextChangeIn;
      lastBrushChange = Date.now();
      
      // Load existing strokes
      if (data.existingStrokes) {
        allStrokes = data.existingStrokes;
        for (let s of allStrokes) {
          drawStroke(s.positions, s.brushType, s.color, s.brushParams);
        }
      }
      updateUI();
      break;
      
    case 'stroke_data':
      allStrokes.push(data.strokeData);
      drawStroke(data.strokeData.positions, data.strokeData.brushType, data.strokeData.color, data.strokeData.brushParams);
      break;
      
    case 'brush_change':
      if (data.userId === userId) {
        currentBrush = data.brushType;
        currentColor = data.color;
        nextChangeIn = data.nextChangeIn;
        lastBrushChange = Date.now();
        updateUI();
      }
      break;
    case 'clear_canvas':
      clearCanvas();
      break;
  }
}

function sendStrokeData(positions) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    const data = { type: 'stroke_data', positions: positions, brushParams: getCurrentBrushParams() };
    ws.send(JSON.stringify(data));
  }
}

function sendClearCanvas() {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'clear_canvas' }));
  }
}

function getCurrentBrushParams() {
  const params = { ...brushParams[currentBrush] };
  if (audioEnabled) {
    if (typeof params.size === 'number') {
      params.size = Math.max(2, Math.min(50, params.size * (1 + audioIntensity * 2.0)));
    }
    if (typeof params.baseSize === 'number') {
      params.baseSize = Math.max(5, Math.min(60, params.baseSize + audioIntensity * 45));
    }
    if (typeof params.jitter === 'number') {
      params.jitter = Math.max(0, Math.min(30, params.jitter * (1 + audioIntensity * 1.5)));
    }
    if (typeof params.density === 'number') {
      params.density = Math.max(0.2, Math.min(4.0, params.density * (1 + audioIntensity * 10)));
    }
  }
  if (tiltEnabled) {
    params.tiltX = tiltX;
    params.tiltY = tiltY;
    if (typeof params.tiltFactor !== 'number') {
      params.tiltFactor = 0.5;
    }
  } else {
    params.tiltX = 0;
    params.tiltY = 0;
    if (typeof params.tiltFactor !== 'number') {
      params.tiltFactor = 0.0;
    }
  }
  return params;
}

// p5.js setup
function setup() {
  let canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent('canvas-container');
  
  background(255);
  
  mic = new p5.AudioIn();
  audioEnabled = false;
  const audioBtn = document.getElementById('audio-indicator');
  if (audioBtn) {
    audioBtn.addEventListener('click', requestMicAccess);
  }
  const clearBtn = document.getElementById('clear-button');
  if (clearBtn) {
    clearBtn.addEventListener('click', onClearClicked);
  }
  
  // Initialize device orientation
  if (window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientation', handleOrientation);
    tiltEnabled = true;
  }
  
  // Connect to WebSocket
  connectSupabaseRealtime();
  if (location.hostname === 'localhost') {
    connectWebSocket();
  }
  
  // Start UI update loop
  setInterval(updateUI, 1000);
}

function draw() {
  if (audioEnabled) {
    const lvl = amplitude ? amplitude.getLevel() : (mic ? mic.getLevel() : 0);
    audioLevel = 0.85 * audioLevel + 0.15 * lvl;
    audioIntensity = Math.min(1, Math.max(0, (audioLevel - AUDIO_BASELINE) * AUDIO_BOOST));
  }
  updateBrushTimer();
}

function renderStrokeOnce(stroke) {
  drawStroke(stroke.positions, stroke.brushType, stroke.color, stroke.brushParams);
}

function drawStroke(positions, brushType, color, params) {
  push();
  
  switch (brushType) {
    case 'jitter':
      drawJitterBrush(positions, color, params);
      break;
    case 'spray':
      drawSprayBrush(positions, color, params);
      break;
    case 'trail':
      drawTrailBrush(positions, color, params);
      break;
    case 'mic':
      drawMicBrush(positions, color, params);
      break;
    case 'tilt':
      drawTiltBrush(positions, color, params);
      break;
    case 'square':
      drawSquareBrush(positions, color, params);
      break;
    case 'calligraphy':
      drawCalligraphyBrush(positions, color, params);
      break;
    case 'hatch':
      drawHatchBrush(positions, color, params);
      break;
  }
  
  pop();
}

function drawJitterBrush(positions, color, params) {
  stroke(color);
  strokeWeight(params.size);
  noFill();
  
  const tiltAngle = atan2(params.tiltY || 0, params.tiltX || 0);
  const offsetX = cos(tiltAngle) * (params.tiltFactor || 0) * 5;
  const offsetY = sin(tiltAngle) * (params.tiltFactor || 0) * 5;

  beginShape();
  for (let i = 0; i < positions.length; i++) {
    let pos = positions[i];
    let jitteredX = pos.x + random(-params.jitter, params.jitter);
    let jitteredY = pos.y + random(-params.jitter, params.jitter);
    vertex(jitteredX + offsetX, jitteredY + offsetY);
  }
  endShape();
}

function drawSprayBrush(positions, color, params) {
  fill(color);
  noStroke();
  
  const tiltAngle = atan2(params.tiltY || 0, params.tiltX || 0);
  const offsetX = cos(tiltAngle) * (params.tiltFactor || 0) * 5;
  const offsetY = sin(tiltAngle) * (params.tiltFactor || 0) * 5;

  for (let i = 0; i < positions.length; i++) {
    let pos = positions[i];
    let numParticles = floor(params.density * 20);
    
    for (let j = 0; j < numParticles; j++) {
      let angle = random(TWO_PI);
      let radius = random(params.size);
      let x = pos.x + cos(angle) * radius + offsetX;
      let y = pos.y + sin(angle) * radius + offsetY;
      
      circle(x, y, 2);
    }
  }
}

function drawTrailBrush(positions, color, params) {
  stroke(color);
  noFill();
  
  const tiltAngle = atan2(params.tiltY || 0, params.tiltX || 0);
  const offsetX = cos(tiltAngle) * (params.tiltFactor || 0) * 5;
  const offsetY = sin(tiltAngle) * (params.tiltFactor || 0) * 5;

  for (let i = 1; i < positions.length; i++) {
    let alpha = map(i, 0, positions.length, 50, 255);
    stroke(color + hex(alpha, 2));
    strokeWeight(params.size * map(i, 0, positions.length, 0.3, 1.0));
    
    line(positions[i-1].x + offsetX, positions[i-1].y + offsetY, positions[i].x + offsetX, positions[i].y + offsetY);
  }
}

function drawMicBrush(positions, color, params) {
  stroke(color);
  strokeWeight(params.baseSize);
  noFill();
  
  const tiltAngle = atan2(params.tiltY || 0, params.tiltX || 0);
  const offsetX = cos(tiltAngle) * (params.tiltFactor || 0) * 5;
  const offsetY = sin(tiltAngle) * (params.tiltFactor || 0) * 5;

  beginShape();
  for (let pos of positions) {
    vertex(pos.x + offsetX, pos.y + offsetY);
  }
  endShape();
}

function drawTiltBrush(positions, color, params) {
  stroke(color);
  strokeWeight(params.size);
  noFill();
  
  // Apply tilt effect to brush direction
  let tiltAngle = atan2(params.tiltY || 0, params.tiltX || 0);
  
  beginShape();
  for (let i = 0; i < positions.length; i++) {
    let pos = positions[i];
    let offsetX = cos(tiltAngle) * params.tiltFactor * 5;
    let offsetY = sin(tiltAngle) * params.tiltFactor * 5;
    vertex(pos.x + offsetX, pos.y + offsetY);
  }
  endShape();
}

function drawSquareBrush(positions, color, params) {
  noStroke();
  fill(color);
  rectMode(CENTER);
  const tiltAngle = atan2(params.tiltY || 0, params.tiltX || 0);
  const offsetX = cos(tiltAngle) * (params.tiltFactor || 0) * 5;
  const offsetY = sin(tiltAngle) * (params.tiltFactor || 0) * 5;
  for (let pos of positions) {
    rect(pos.x + offsetX, pos.y + offsetY, params.size, params.size);
  }
}

function drawCalligraphyBrush(positions, color, params) {
  noStroke();
  fill(color);
  for (let i = 1; i < positions.length; i++) {
    const p1 = positions[i - 1];
    const p2 = positions[i];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = max(1, sqrt(dx * dx + dy * dy));
    const nx = -dy / len;
    const ny = dx / len;
    const w = params.width;
    const tiltAngle = atan2(params.tiltY || 0, params.tiltX || 0);
    const offX = cos(tiltAngle) * (params.tiltFactor || 0) * 5;
    const offY = sin(tiltAngle) * (params.tiltFactor || 0) * 5;
    const a1x = p1.x + nx * w * 0.5 + offX;
    const a1y = p1.y + ny * w * 0.5 + offY;
    const a2x = p1.x - nx * w * 0.5 + offX;
    const a2y = p1.y - ny * w * 0.5 + offY;
    const b1x = p2.x + nx * w * 0.5 + offX;
    const b1y = p2.y + ny * w * 0.5 + offY;
    const b2x = p2.x - nx * w * 0.5 + offX;
    const b2y = p2.y - ny * w * 0.5 + offY;
    beginShape();
    vertex(a1x, a1y);
    vertex(b1x, b1y);
    vertex(b2x, b2y);
    vertex(a2x, a2y);
    endShape(CLOSE);
  }
}

function drawHatchBrush(positions, color, params) {
  stroke(color);
  strokeWeight(max(1, params.size * 0.3));
  const tiltAngle = atan2(params.tiltY || 0, params.tiltX || 0);
  const offsetX = cos(tiltAngle) * (params.tiltFactor || 0) * 5;
  const offsetY = sin(tiltAngle) * (params.tiltFactor || 0) * 5;
  for (let i = 1; i < positions.length; i++) {
    const p = positions[i];
    const angle = PI / 4; // 45 degrees hatch
    const hl = params.hatchLength;
    const hx = cos(angle) * hl;
    const hy = sin(angle) * hl;
    line(p.x - hx + offsetX, p.y - hy + offsetY, p.x + hx + offsetX, p.y + hy + offsetY);
  }
}

function drawIncremental(p1, p2, brushType, color, params) {
  const tiltAngleAll = atan2(params.tiltY || 0, params.tiltX || 0);
  const offXAll = cos(tiltAngleAll) * (params.tiltFactor || 0) * 5;
  const offYAll = sin(tiltAngleAll) * (params.tiltFactor || 0) * 5;
  switch (brushType) {
    case 'jitter': {
      const jx1 = p1.x + random(-params.jitter, params.jitter);
      const jy1 = p1.y + random(-params.jitter, params.jitter);
      const jx2 = p2.x + random(-params.jitter, params.jitter);
      const jy2 = p2.y + random(-params.jitter, params.jitter);
      stroke(color);
      strokeWeight(params.size);
      line(jx1 + offXAll, jy1 + offYAll, jx2 + offXAll, jy2 + offYAll);
      break;
    }
    case 'spray': {
      fill(color);
      noStroke();
      const numParticles = floor(params.density * 60);
      for (let j = 0; j < numParticles; j++) {
        const t = j / numParticles;
        const x = lerp(p1.x, p2.x, t);
        const y = lerp(p1.y, p2.y, t);
        const angle = random(TWO_PI);
        const radius = random(params.size);
        circle(x + cos(angle) * radius + offXAll, y + sin(angle) * radius + offYAll, 2);
      }
      break;
    }
    case 'trail': {
      stroke(color);
      strokeWeight(params.size);
      line(p1.x + offXAll, p1.y + offYAll, p2.x + offXAll, p2.y + offYAll);
      break;
    }
    case 'mic': {
      stroke(color);
      strokeWeight(params.baseSize);
      line(p1.x + offXAll, p1.y + offYAll, p2.x + offXAll, p2.y + offYAll);
      break;
    }
    case 'tilt': {
      const tiltAngle = atan2(tiltY || 0, tiltX || 0);
      const offsetX = cos(tiltAngle) * params.tiltFactor * 5;
      const offsetY = sin(tiltAngle) * params.tiltFactor * 5;
      stroke(color);
      strokeWeight(params.size);
      line(p1.x + offsetX, p1.y + offsetY, p2.x + offsetX, p2.y + offsetY);
      break;
    }
    case 'square': {
      noStroke();
      fill(color);
      rectMode(CENTER);
      rect(p2.x + offXAll, p2.y + offYAll, params.size, params.size);
      break;
    }
    case 'calligraphy': {
      noStroke();
      fill(color);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = max(1, sqrt(dx * dx + dy * dy));
      const nx = -dy / len;
      const ny = dx / len;
      const w = params.width;
      const a1x = p1.x + nx * w * 0.5 + offXAll;
      const a1y = p1.y + ny * w * 0.5 + offYAll;
      const a2x = p1.x - nx * w * 0.5 + offXAll;
      const a2y = p1.y - ny * w * 0.5 + offYAll;
      const b1x = p2.x + nx * w * 0.5 + offXAll;
      const b1y = p2.y + ny * w * 0.5 + offYAll;
      const b2x = p2.x - nx * w * 0.5 + offXAll;
      const b2y = p2.y - ny * w * 0.5 + offYAll;
      beginShape();
      vertex(a1x, a1y);
      vertex(b1x, b1y);
      vertex(b2x, b2y);
      vertex(a2x, a2y);
      endShape(CLOSE);
      break;
    }
    case 'hatch': {
      stroke(color);
      strokeWeight(max(1, params.size * 0.3));
      const angle = PI / 4;
      const hl = params.hatchLength;
      const hx = cos(angle) * hl;
      const hy = sin(angle) * hl;
      line(p2.x - hx + offXAll, p2.y - hy + offYAll, p2.x + hx + offXAll, p2.y + hy + offYAll);
      break;
    }
  }
}

// Mouse/touch interaction
function mousePressed() {
  if (mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) {
    isDrawing = true;
    currentStroke = [{ x: mouseX, y: mouseY }];
    if (!audioEnabled) {
      requestMicAccess();
    }
  }
}

function mouseDragged() {
  if (isDrawing) {
    const prev = currentStroke[currentStroke.length - 1];
    const curr = { x: mouseX, y: mouseY };
    currentStroke.push(curr);
    drawIncremental(prev, curr, currentBrush, currentColor, getCurrentBrushParams());
  }
}

function mouseReleased() {
  if (isDrawing && currentStroke.length > 1) {
    // Send stroke to server
    const strokeData = {
      strokeId: 'stroke_' + Date.now(),
      userId: userId,
      brushType: currentBrush,
      color: currentColor,
      positions: [...currentStroke],
      brushParams: getCurrentBrushParams(),
      createdAt: Date.now()
    };
    
    allStrokes.push(strokeData);
    sendStrokeData(currentStroke);
  }
  
  isDrawing = false;
  currentStroke = [];
}

// Touch support
function touchStarted() {
  if (touches.length > 0) {
    isDrawing = true;
    currentStroke = [{ x: touches[0].x, y: touches[0].y }];
    if (!audioEnabled) {
      requestMicAccess();
    }
  }
  return false;
}

function touchMoved() {
  if (isDrawing && touches.length > 0) {
    const prev = currentStroke[currentStroke.length - 1];
    const curr = { x: touches[0].x, y: touches[0].y };
    currentStroke.push(curr);
    drawIncremental(prev, curr, currentBrush, currentColor, getCurrentBrushParams());
  }
  return false;
}

function touchEnded() {
  if (isDrawing && currentStroke.length > 1) {
    const strokeData = {
      strokeId: 'stroke_' + Date.now(),
      userId: userId,
      brushType: currentBrush,
      color: currentColor,
      positions: [...currentStroke],
      brushParams: getCurrentBrushParams(),
      createdAt: Date.now()
    };
    
    allStrokes.push(strokeData);
    sendStrokeData(currentStroke);
  }
  
  isDrawing = false;
  currentStroke = [];
  return false;
}

function clearCanvas() {
  background(255);
  allStrokes = [];
  isDrawing = false;
  currentStroke = [];
}

function onClearClicked() {
  clearCanvas();
  sendClearCanvas();
}

// Device orientation
function handleOrientation(event) {
  tiltX = event.beta;  // -180 to 180 (front to back)
  tiltY = event.gamma; // -90 to 90 (left to right)
  
  // Normalize values
  tiltX = map(tiltX, -180, 180, -1, 1);
  tiltY = map(tiltY, -90, 90, -1, 1);
}

// UI updates
function updateUI() {
  // Update brush info
  document.getElementById('current-brush').textContent = `Current Brush: ${brushTypes[currentBrush].name}`;
  
  // Update timer
  const now = Date.now();
  const elapsed = now - lastBrushChange;
  const remaining = Math.max(0, Math.ceil((brushChangeTimer - elapsed) / 1000));
  document.getElementById('next-brush').textContent = `Next Brush In: ${remaining}s`;
  
  // Update brush preview
  const previewCircle = document.getElementById('brush-preview-circle');
  previewCircle.style.backgroundColor = currentColor;
  
  // Update indicators
  const audioIndicator = document.getElementById('audio-indicator');
  const tiltIndicator = document.getElementById('tilt-indicator');
  
  if (audioEnabled && audioIntensity > 0.05) {
    audioIndicator.classList.add('active');
  } else {
    audioIndicator.classList.remove('active');
  }
  const lvlEl = document.getElementById('audio-level-value');
  if (lvlEl) {
    lvlEl.textContent = `${Math.round(audioIntensity * 100)}%`;
  }
  
  if (tiltEnabled && (Math.abs(tiltX) > 0.1 || Math.abs(tiltY) > 0.1)) {
    tiltIndicator.classList.add('active');
  } else {
    tiltIndicator.classList.remove('active');
  }
}

function requestMicAccess() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state !== 'running') {
      ctx.resume();
    }
    if (mic) {
      mic.start(
        () => {
          if (!amplitude) {
            amplitude = new p5.Amplitude();
            amplitude.smooth(0.25);
            amplitude.setInput(mic);
          }
          audioEnabled = true;
        },
        () => {
          audioEnabled = false;
        }
      );
    }
  } catch (e) {
    audioEnabled = false;
  }
}

function updateConnectionStatus(connected) {
  const statusElement = document.getElementById('connection-status');
  const textElement = document.getElementById('connection-text');
  
  if (connected) {
    statusElement.classList.add('connected');
    textElement.textContent = 'Connected';
  } else {
    statusElement.classList.remove('connected');
    textElement.textContent = 'Disconnected';
  }
}

function updateBrushTimer() {
  const now = Date.now();
  const elapsed = now - lastBrushChange;
  if (elapsed >= brushChangeTimer) {
    lastBrushChange = now;
  }
}

// Window resize
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

// Brush types reference
const brushTypes = {
  jitter: {
    name: 'Jitter Brush',
    audioReactive: false,
    tiltReactive: false,
    params: ['size', 'jitter']
  },
  spray: {
    name: 'Spray Brush',
    audioReactive: true,
    tiltReactive: false,
    params: ['size', 'density']
  },
  trail: {
    name: 'Trail Brush',
    audioReactive: false,
    tiltReactive: false,
    params: ['size', 'length']
  },
  mic: {
    name: 'Mic Brush',
    audioReactive: true,
    tiltReactive: false,
    params: ['baseSize', 'sensitivity']
  },
  tilt: {
    name: 'Tilt Brush',
    audioReactive: false,
    tiltReactive: true,
    params: ['size', 'tiltFactor']
  },
  square: {
    name: 'Square Brush',
    audioReactive: true,
    tiltReactive: true,
    params: ['size']
  },
  calligraphy: {
    name: 'Calligraphy Brush',
    audioReactive: true,
    tiltReactive: true,
    params: ['width']
  },
  hatch: {
    name: 'Hatch Brush',
    audioReactive: true,
    tiltReactive: true,
    params: ['size', 'hatchLength']
  }
};
// Local build uses server-driven brush changes; no client color generator needed
async function loadInitialStrokes() {
  if (!supabaseClient) return;
  const { data } = await supabaseClient
    .from('strokes')
    .select('*')
    .order('created_at', { ascending: true });
  if (data) {
    for (const s of data) {
      const stroke = {
        strokeId: s.stroke_id,
        userId: s.user_id,
        brushType: s.brush_type,
        color: s.color,
        positions: s.positions,
        brushParams: s.brush_params,
        createdAt: new Date(s.created_at).getTime()
      };
      allStrokes.push(stroke);
      drawStroke(stroke.positions, stroke.brushType, stroke.color, stroke.brushParams);
    }
  }
}
