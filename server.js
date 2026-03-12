const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ 
  server,
  path: '/ws' 
});

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// In-memory storage for strokes and user sessions
const strokes = [];
const users = {};

// Brush type definitions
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

// Helper function to generate random color
function getRandomColor() {
  const colors = ['#FF5733', '#33FF57', '#3357FF', '#FF33F5', '#F5FF33', '#33FFF5'];
  return colors[Math.floor(Math.random() * colors.length)];
}

// Helper function to get random brush type
function getRandomBrushType() {
  const types = Object.keys(brushTypes);
  return types[Math.floor(Math.random() * types.length)];
}

// Helper to get a brush distinct from a provided set
function getRandomBrushTypeDistinct(excludeSet) {
  const types = Object.keys(brushTypes).filter(t => !excludeSet.has(t));
  if (types.length === 0) return getRandomBrushType();
  return types[Math.floor(Math.random() * types.length)];
}

// WebSocket connection handler
wss.on('connection', (ws) => {
  console.log('New client connected');
  
  // Generate unique user ID
  const userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  
  // Initialize user session with distinct brush
  const usedBrushes = new Set(Object.values(users).map(u => u.currentBrush));
  users[userId] = {
    ws: ws,
    currentBrush: getRandomBrushTypeDistinct(usedBrushes),
    currentColor: getRandomColor(),
    lastBrushChange: Date.now(),
    brushChangeTimer: 10000 // 10 seconds
  };
  
  // Send initial user data
  ws.send(JSON.stringify({
    type: 'user_join',
    userId: userId,
    existingStrokes: strokes,
    currentBrush: users[userId].currentBrush,
    currentColor: users[userId].currentColor,
    nextChangeIn: users[userId].brushChangeTimer
  }));
  
  // Handle incoming messages
  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      
      switch (data.type) {
        case 'stroke_data':
          // Store stroke data
          const strokeData = {
            strokeId: 'stroke_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
            userId: userId,
            brushType: users[userId].currentBrush,
            color: users[userId].currentColor,
            positions: data.positions,
            brushParams: data.brushParams,
            createdAt: Date.now()
          };
          
          strokes.push(strokeData);
          
          // Broadcast stroke to all other clients
          wss.clients.forEach(client => {
            if (client !== ws && client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: 'stroke_data',
                strokeData: strokeData
              }));
            }
          });
          break;
          
        case 'brush_change_request':
          // Change user's brush
          users[userId].currentBrush = getRandomBrushType();
          users[userId].currentColor = getRandomColor();
          users[userId].lastBrushChange = Date.now();
          
          // Send brush change confirmation
          ws.send(JSON.stringify({
            type: 'brush_change',
            userId: userId,
            brushType: users[userId].currentBrush,
            color: users[userId].currentColor,
            nextChangeIn: users[userId].brushChangeTimer
          }));
          break;

        case 'clear_canvas':
          strokes.length = 0;
          wss.clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({ type: 'clear_canvas' }));
            }
          });
          break;
      }
    } catch (error) {
      console.error('Error processing message:', error);
    }
  });
  
  // Handle client disconnect
  ws.on('close', () => {
    console.log('Client disconnected:', userId);
    delete users[userId];
  });
  
  // Handle errors
  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

// Periodic brush change check
setInterval(() => {
  const now = Date.now();
  
  Object.keys(users).forEach(userId => {
    const user = users[userId];
    
    if (now - user.lastBrushChange >= user.brushChangeTimer) {
      // Change brush
      const otherBrushes = new Set(Object.keys(users)
        .filter(id => id !== userId)
        .map(id => users[id].currentBrush));
      user.currentBrush = getRandomBrushTypeDistinct(otherBrushes);
      user.currentColor = getRandomColor();
      user.lastBrushChange = now;
      
      // Send brush change notification
      if (user.ws.readyState === WebSocket.OPEN) {
        user.ws.send(JSON.stringify({
          type: 'brush_change',
          userId: userId,
          brushType: user.currentBrush,
          color: user.currentColor,
          nextChangeIn: user.brushChangeTimer
        }));
      }
    }
  });
}, 1000); // Check every second

// Serve the main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
