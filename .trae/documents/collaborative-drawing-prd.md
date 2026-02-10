## 1. Product Overview
A real-time collaborative drawing tool where two users can draw together on a shared canvas with unique, automatically-changing brushes. Each user has independent brush cycles that change every 10 seconds, with some brushes reacting to audio input and device orientation.

This tool enables creative collaboration through shared digital art creation, with dynamic brush behaviors that respond to environmental inputs like sound and device movement.

## 2. Core Features

### 2.1 User Roles
| Role | Registration Method | Core Permissions |
|------|---------------------|------------------|
| Drawing User | Automatic connection via WebSocket | Can draw on shared canvas, sees own brush timer |

### 2.2 Feature Module
Our collaborative drawing tool consists of the following main pages:
1. **Drawing Canvas**: Shared real-time drawing surface, brush visualization, timer display, audio/tilt indicators.

### 2.3 Page Details
| Page Name | Module Name | Feature description |
|-----------|-------------|---------------------|
| Drawing Canvas | Shared Canvas | Real-time WebSocket connection syncs drawing strokes between users. Shows all drawing activity from both users simultaneously. |
| Drawing Canvas | Brush System | Each user has independent brush cycles changing every 10 seconds. Brushes include: Jitter (grainy texture), Spray (soft dots), Trail (smooth ribbon), Mic (audio-reactive size), Tilt (orientation-reactive direction). |
| Drawing Canvas | Audio Reactive | Uses microphone input via p5.AudioIn() to control brush size, shake amount, and spray density. Audio levels affect visual output in real-time. |
| Drawing Canvas | Tilt Reactive | Uses device orientation (rotationX, rotationY) to influence brush direction and shape. Requests permission on iOS devices when needed. |
| Drawing Canvas | Timer Display | Shows current brush name and countdown to next brush change (resets every 10 seconds). Each user sees their own independent timer. |
| Drawing Canvas | Color System | Assigns new random solid color to each brush when it changes, ensuring visual distinction between different brush types. |

## 3. Core Process
**User Flow**: User connects to canvas → WebSocket establishes connection → User draws with current brush → Audio/tilt inputs modify brush behavior → Timer counts down → Brush automatically changes with new color → Process continues

```mermaid
graph TD
    A[User Connects] --> B[WebSocket Connection]
    B --> C[Start Drawing]
    C --> D{Audio/Tilt Input?}
    D -->|Yes| E[Modify Brush Behavior]
    D -->|No| F[Normal Drawing]
    E --> G[Send Stroke Data]
    F --> G
    G --> H[Update Other User]
    H --> I{Timer Expired?}
    I -->|Yes| J[Change Brush + Color]
    I -->|No| C
    J --> C
```

## 4. User Interface Design

### 4.1 Design Style
- **Primary Colors**: White canvas background, dark gray UI elements (#333333)
- **Brush Colors**: Random vibrant solid colors for each brush change
- **Button Style**: Minimal 2D buttons with hover states
- **Font**: Clean sans-serif (Arial/Helvetica), 14px for UI text
- **Layout Style**: Full-screen canvas with overlay UI elements
- **Icons**: Simple line icons for audio/tilt indicators

### 4.2 Page Design Overview
| Page Name | Module Name | UI Elements |
|-----------|-------------|-------------|
| Drawing Canvas | Canvas Area | Full-screen white background, smooth drawing surface, no grid or guides |
| Drawing Canvas | Timer Display | Top-left corner: "Current Brush: [name]" and "Next Brush In: Xs" in dark gray text |
| Drawing Canvas | Audio Indicator | Top-right corner: microphone icon showing active state when audio input detected |
| Drawing Canvas | Tilt Indicator | Top-right corner: device orientation icon showing when tilt input active |
| Drawing Canvas | Brush Preview | Small preview circle showing current brush color and approximate size |

### 4.3 Responsiveness
Desktop-first design with mobile adaptation. Touch interaction optimized for tablets and phones. Device orientation features require mobile device support.