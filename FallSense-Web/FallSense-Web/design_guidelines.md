# FallSense Mobile PWA - Design Guidelines

## Design Approach
**System:** Custom Mobile-First Design System with Material Design principles for critical safety feedback
**Rationale:** This is a safety-critical utility application requiring immediate comprehension, real-time data clarity, and mobile optimization. The glassmorphism aesthetic enhances the modern feel while maintaining functional hierarchy.

---

## Core Design Elements

### A. Typography
- **Primary Font:** Inter (Google Fonts) - excellent mobile readability
- **Hierarchy:**
  - Status/Verdict Headlines: 32px, bold (font-bold)
  - Section Headers: 18px, semibold (font-semibold)
  - Body Text/Logs: 14px, normal (font-normal)
  - Data Values: 16px, medium (font-medium), monospace for numbers
  - Button Text: 16px, semibold

### B. Layout System
- **Spacing Scale:** Tailwind units of 2, 4, 6, 8, 12, 16 (e.g., p-4, m-8, gap-6)
- **Mobile Container:** Full viewport width with px-4 side padding
- **Vertical Rhythm:** py-6 between major sections, py-4 for component internal spacing
- **Status Ring:** Centered, occupies 60% of viewport width, maintains 1:1 aspect ratio
- **Graph Height:** Fixed 200px for consistent real-time visualization

### B. Glassmorphism Implementation
- **Glass Cards:** `backdrop-blur-xl bg-white/10 border border-white/20 rounded-2xl`
- **Elevated Elements:** Add subtle shadow `shadow-2xl shadow-black/50`
- **Interactive Elements:** `backdrop-blur-md bg-white/5 hover:bg-white/10 transition-all`

### C. Color System (Safety-Critical)
**Background:**
- Base: Deep navy/black gradient `from-slate-900 via-gray-900 to-slate-900`
- Glass overlays: `bg-white/10` with `backdrop-blur`

**Status Colors (Semantic):**
- Monitoring (Safe): Emerald green `#10b981`
- Activity Detected: Amber yellow `#f59e0b`
- Fall Confirmed: Crimson red `#ef4444`
- Neutral/Inactive: Slate gray `#64748b`

**Text:**
- Primary: White `#ffffff`
- Secondary: Slate-200 `#e2e8f0`
- Muted: Slate-400 `#94a3b8`

### D. Component Library

**Primary Button (Start Monitoring):**
- Large rounded-full button with gradient `from-emerald-500 to-green-600`
- py-4 px-8, text-lg font-semibold
- Pulsing animation when inactive (animate-pulse)
- Solid state when active, no pulse

**Status Ring:**
- Circular SVG-based ring with animated stroke
- Stroke width: 8px
- Smooth color transitions (transition-colors duration-500)
- Inner circle displays current state text
- Outer glow effect matching ring color

**Real-time Graph (Canvas):**
- Dark background `bg-black/40`
- Grid lines in `stroke-white/10`
- G-force line in bright cyan `#06b6d4` with 2px stroke
- Threshold indicators as dashed red lines
- X-axis labels showing time range, Y-axis showing G-force values

**Event Log:**
- Scrollable container, max-h-48
- Individual log entries as small glass cards (p-3 rounded-lg)
- Timestamp in muted text (text-xs text-slate-400)
- Event descriptions color-coded to severity
- Auto-scroll to latest entry

**Full-Screen Verdict Overlay:**
- Fixed full-viewport overlay `fixed inset-0 z-50`
- Red blur backdrop for fall `bg-red-500/20 backdrop-blur-2xl`
- Large centered verdict text with icon (Lucide alert-triangle)
- "I am okay" button: Large, white, rounded-full, prominent

**Control Panel:**
- Sensitivity Slider: Custom range input with three detent points
  - Track: `bg-white/10 h-2 rounded-full`
  - Thumb: `bg-emerald-500 w-6 h-6 rounded-full shadow-lg`
  - Labels below: Low | Medium | High
- Debug Toggle: Switch-style toggle with smooth slide animation
  - Background changes emerald when active

**Debug Panel (Conditional):**
- Grid layout (grid-cols-3 gap-4)
- X, Y, Z values in separate glass cards
- Monospace font for numbers
- Live updating with smooth number transitions

---

## Layout Structure (Single Page)

1. **Header** (py-6)
   - App title "FallSense" with pulse icon
   - Status badge (small, top-right corner)

2. **Status Ring Section** (py-8)
   - Centered circular status indicator
   - Current state text inside ring
   - Start/Stop monitoring button below

3. **Graph Section** (py-6)
   - Section header "G-Force Activity"
   - Canvas graph with labeled axes
   - Current G-force value display

4. **Event Log Section** (py-6)
   - "Event Log" header with clear icon
   - Scrollable log container
   - Recent 5-8 events visible

5. **Controls Section** (py-6)
   - Sensitivity slider with labels
   - Debug mode toggle
   - Settings arranged in vertical stack (gap-4)

6. **Debug Panel** (conditional, py-4)
   - Only visible when debug mode active
   - Raw X/Y/Z acceleration values

---

## Critical Mobile Optimizations
- Single-column layout, no multi-column needed
- Touch-friendly targets (minimum 44px tap areas)
- No hover states (mobile-first)
- Prevent zoom: `user-scalable=no` in viewport
- Safe area padding for notched devices
- Landscape support: Condense vertical spacing to py-3/py-4

## Animations (Minimal, Purposeful)
- Status ring: Smooth color transitions (500ms)
- Graph: RequestAnimationFrame for smooth line drawing
- Verdict overlay: Fade in with scale (300ms)
- Button states: Quick feedback (150ms)
- Pulse effect on inactive monitoring button

---

**No Images Required:** This is a utility application with real-time data visualization - no hero images or photography needed. All visual elements are functional components (graphs, status indicators, controls).