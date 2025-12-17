# FallSense Mobile PWA

## Overview
FallSense is a high-performance, mobile-first Progressive Web Application that uses the browser's DeviceMotion API to detect human fall events. The app implements a sophisticated 3-stage detection algorithm to provide accurate fall verdicts.

## Current State
- **Status**: Complete MVP
- **Last Updated**: December 17, 2025

## Features
- **3-Stage Fall Detection Algorithm**:
  1. Freefall detection (acceleration < 3.5 m/s² for 100ms)
  2. Impact detection (spike > 25 m/s² within 500ms)
  3. Post-impact stasis analysis (< 2 m/s² fluctuation for 2s)

- **Real-time G-Force Visualization**: Canvas-based graph with smooth animations
- **Status Ring**: Color-coded circular indicator (Green/Yellow/Red)
- **Event Log**: Timestamped detection events with auto-scroll
- **Sensitivity Control**: Low/Medium/High presets
- **Debug Mode**: Raw X/Y/Z accelerometer values
- **Emergency Alert**: Haptic vibration + synthesized alarm on fall confirmation
- **Verdict Overlay**: Full-screen alert with "I am okay" reset button

## Tech Stack
- **Frontend**: React + TypeScript + Vite
- **Styling**: Tailwind CSS (Glassmorphism dark-mode UI)
- **Icons**: Lucide React
- **State Management**: React hooks + refs
- **Audio**: Web Audio API (synthesized alarm)
- **Motion**: DeviceMotion API with iOS/Android permission handling

## Project Structure
```
client/
  src/
    pages/
      fall-sense.tsx    # Main fall detection component
    App.tsx             # Router configuration
    index.css           # Tailwind + custom status colors
  index.html            # PWA meta tags + mobile optimization
```

## Architecture Decisions
- **Client-side only**: No backend required for fall detection
- **Ref-based state access**: Stable event handlers without dependency churn
- **Single listener pattern**: Prevents duplicate devicemotion registrations
- **Configurable sensitivity**: Preset thresholds for different use cases

## User Preferences
- Dark mode only (safety-critical visibility)
- Mobile-first responsive design
- No emoji usage (icon library only)
