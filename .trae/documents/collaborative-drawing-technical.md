## 1. Architecture design

```mermaid
graph TD
    A[User Browser 1] --> B[p5.js Frontend]
    B --> C[WebSocket Server]
    C --> D[User Browser 2]
    
    B --> E[Audio Input]
    B --> F[Device Orientation]
    
    subgraph "Frontend Layer"
        B
        E
        F
    end
    
    subgraph "Real-time Communication"
        C
    end
```

## 2. Technology Description
- Frontend: p5.js + WebSocket client + JavaScript
- Backend: Node.js WebSocket server (ws library)
- Initialization Tool: npm init
- Real-time Communication: WebSocket protocol

## 3. Route definitions
| Route | Purpose |
|-------|---------|
| / | Main drawing canvas page |
| /ws | WebSocket connection endpoint for real-time drawing data sync |

## 4. API definitions

### 4.1 WebSocket Message Types

**Stroke Data Message**
```javascript
{
  type: 'stroke_data',
  userId: 'user_123',
  brushType: 'jitter',
  color: '#FF5733',
  positions: [
    {x: 100, y: 150},
    {x: 105, y: 155}
  ],
  brushParams: {
    size: 10,
    jitter: 5,
    density: 0.8
  },
  timestamp: Date.now()
}
```

**Brush Change Message**
```javascript
{
  type: 'brush_change',
  userId: 'user_123',
  brushType: 'spray',
  color: '#33FF57',
  nextChangeIn: 10000
}
```

**User Join Message**
```javascript
{
  type: 'user_join',
  userId: 'user_123',
  existingStrokes: [...]
}
```

## 5. Server architecture diagram

```mermaid
graph TD
    A[WebSocket Client 1] --> B[WebSocket Server]
    C[WebSocket Client 2] --> B
    B --> D[Message Handler]
    D --> E[Broadcast Manager]
    D --> F[Stroke Storage]
    
    subgraph "Server Layer"
        B
        D
        E
        F
    end
```

## 6. Data model

### 6.1 Data model definition
```mermaid
erDiagram
    USER ||--o{ STROKE : creates
    
    USER {
        string userId PK
        string currentBrush
        string currentColor
        number brushChangeTimer
    }
    
    STROKE {
        string strokeId PK
        string userId FK
        string brushType
        string color
        array positions
        object brushParams
        timestamp createdAt
    }
```

### 6.2 Data Definition Language

**Stroke Storage (in-memory array)**
```javascript
// Server-side stroke storage structure
const strokes = [
  {
    strokeId: 'stroke_123',
    userId: 'user_456',
    brushType: 'jitter',
    color: '#FF5733',
    positions: [{x: 100, y: 150}, {x: 105, y: 155}],
    brushParams: {
      size: 10,
      jitter: 5,
      density: 0.8
    },
    createdAt: 1640000000000
  }
];

// User session tracking
const users = {
  'user_123': {
    currentBrush: 'spray',
    currentColor: '#33FF57',
    brushChangeTimer: 5000,
    lastBrushChange: 1640000000000
  }
};
```

**Brush Type Definitions**
```javascript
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
  }
};
```