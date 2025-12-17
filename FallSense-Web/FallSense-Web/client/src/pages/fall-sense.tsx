import { useState, useEffect, useRef, useCallback } from "react";
import { Activity, AlertTriangle, Check, Settings, Bug, Trash2, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";

type DetectionStage = "idle" | "freefall" | "impact" | "stasis" | "fall_confirmed" | "non_fall";
type MonitoringStatus = "inactive" | "monitoring" | "activity" | "fall";

interface LogEntry {
  id: number;
  timestamp: Date;
  message: string;
  type: "info" | "warning" | "danger" | "success";
}

interface SensitivityConfig {
  freefallThreshold: number;
  freefallDuration: number;
  impactThreshold: number;
  impactWindow: number;
  stasisThreshold: number;
  stasisDuration: number;
}

const SENSITIVITY_PRESETS: Record<string, SensitivityConfig> = {
  low: {
    freefallThreshold: 2.5,
    freefallDuration: 150,
    impactThreshold: 30,
    impactWindow: 600,
    stasisThreshold: 2.5,
    stasisDuration: 2500,
  },
  medium: {
    freefallThreshold: 3.5,
    freefallDuration: 100,
    impactThreshold: 25,
    impactWindow: 500,
    stasisThreshold: 2.0,
    stasisDuration: 2000,
  },
  high: {
    freefallThreshold: 4.5,
    freefallDuration: 80,
    impactThreshold: 20,
    impactWindow: 400,
    stasisThreshold: 1.5,
    stasisDuration: 1500,
  },
};

export default function FallSense() {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [status, setStatus] = useState<MonitoringStatus>("inactive");
  const [detectionStage, setDetectionStage] = useState<DetectionStage>("idle");
  const [sensitivity, setSensitivity] = useState<number>(1);
  const [debugMode, setDebugMode] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [currentG, setCurrentG] = useState(9.8);
  const [rawAccel, setRawAccel] = useState({ x: 0, y: 0, z: 9.8 });
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [showVerdictOverlay, setShowVerdictOverlay] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gForceHistory = useRef<number[]>([]);
  const animationFrameRef = useRef<number>();
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const beepIntervalRef = useRef<number | null>(null);
  const freefallStartRef = useRef<number | null>(null);
  const impactTimeRef = useRef<number | null>(null);
  const stasisStartRef = useRef<number | null>(null);
  const stasisValuesRef = useRef<number[]>([]);
  const logIdRef = useRef(0);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const listenerRegisteredRef = useRef(false);
  
  const isMonitoringRef = useRef(isMonitoring);
  const showVerdictOverlayRef = useRef(showVerdictOverlay);
  const detectionStageRef = useRef(detectionStage);
  const sensitivityRef = useRef(sensitivity);

  useEffect(() => {
    isMonitoringRef.current = isMonitoring;
  }, [isMonitoring]);

  useEffect(() => {
    showVerdictOverlayRef.current = showVerdictOverlay;
  }, [showVerdictOverlay]);

  useEffect(() => {
    detectionStageRef.current = detectionStage;
  }, [detectionStage]);

  useEffect(() => {
    sensitivityRef.current = sensitivity;
  }, [sensitivity]);

  const getSensitivityKey = (sens: number): string => {
    if (sens === 0) return "low";
    if (sens === 1) return "medium";
    return "high";
  };

  const getConfig = useCallback((sens: number): SensitivityConfig => {
    return SENSITIVITY_PRESETS[getSensitivityKey(sens)];
  }, []);

  const addLogEntry = useCallback((message: string, type: LogEntry["type"] = "info") => {
    const entry: LogEntry = {
      id: logIdRef.current++,
      timestamp: new Date(),
      message,
      type,
    };
    setLogs((prev) => [...prev.slice(-50), entry]);
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const triggerHapticFeedback = useCallback(() => {
    if ("vibrate" in navigator) {
      navigator.vibrate([200, 100, 200, 100, 500]);
    }
  }, []);

  const startAlarm = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    }

    const ctx = audioContextRef.current;
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.type = "square";
    oscillator.frequency.setValueAtTime(880, ctx.currentTime);
    gainNode.gain.setValueAtTime(0.3, ctx.currentTime);

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    const beepPattern = () => {
      const now = ctx.currentTime;
      oscillator.frequency.setValueAtTime(880, now);
      oscillator.frequency.setValueAtTime(660, now + 0.15);
      oscillator.frequency.setValueAtTime(880, now + 0.3);
    };

    oscillator.start();
    beepPattern();
    beepIntervalRef.current = window.setInterval(beepPattern, 500);
    oscillatorRef.current = oscillator;
  }, []);

  const stopAlarm = useCallback(() => {
    if (beepIntervalRef.current) {
      clearInterval(beepIntervalRef.current);
      beepIntervalRef.current = null;
    }
    if (oscillatorRef.current) {
      try {
        oscillatorRef.current.stop();
      } catch {
      }
      oscillatorRef.current = null;
    }
  }, []);

  const resetDetectionState = useCallback(() => {
    freefallStartRef.current = null;
    impactTimeRef.current = null;
    stasisStartRef.current = null;
    stasisValuesRef.current = [];
  }, []);

  const handleMotionEvent = useCallback((event: DeviceMotionEvent) => {
    if (!isMonitoringRef.current || showVerdictOverlayRef.current) return;

    const accel = event.accelerationIncludingGravity;
    if (!accel || accel.x === null || accel.y === null || accel.z === null) return;

    const x = accel.x || 0;
    const y = accel.y || 0;
    const z = accel.z || 0;
    const totalG = Math.sqrt(x * x + y * y + z * z);

    setRawAccel({ x, y, z });
    setCurrentG(totalG);

    gForceHistory.current.push(totalG);
    if (gForceHistory.current.length > 100) {
      gForceHistory.current.shift();
    }

    const config = getConfig(sensitivityRef.current);
    const now = Date.now();
    const currentStage = detectionStageRef.current;

    if (currentStage === "idle" || currentStage === "non_fall") {
      if (totalG < config.freefallThreshold) {
        if (!freefallStartRef.current) {
          freefallStartRef.current = now;
          addLogEntry("Freefall detected - Monitoring for impact...", "warning");
          setStatus("activity");
        } else if (now - freefallStartRef.current >= config.freefallDuration) {
          setDetectionStage("freefall");
          addLogEntry(`Freefall confirmed (${config.freefallDuration}ms threshold met)`, "warning");
        }
      } else {
        freefallStartRef.current = null;
      }
    }

    if (currentStage === "freefall") {
      if (totalG > config.impactThreshold) {
        impactTimeRef.current = now;
        setDetectionStage("impact");
        addLogEntry(`High impact detected (${totalG.toFixed(1)} m/s²)`, "warning");
      } else if (freefallStartRef.current && now - freefallStartRef.current > config.impactWindow) {
        setDetectionStage("non_fall");
        setStatus("activity");
        addLogEntry("Sudden movement detected - No fall confirmed", "warning");
        freefallStartRef.current = null;
        setTimeout(() => {
          if (isMonitoringRef.current && !showVerdictOverlayRef.current) {
            setDetectionStage("idle");
            setStatus("monitoring");
          }
        }, 2000);
      }
    }

    if (currentStage === "impact") {
      if (!stasisStartRef.current) {
        stasisStartRef.current = now;
        stasisValuesRef.current = [totalG];
        addLogEntry("Analyzing post-impact stability...", "info");
      } else {
        stasisValuesRef.current.push(totalG);

        const avgG = stasisValuesRef.current.reduce((a, b) => a + b, 0) / stasisValuesRef.current.length;
        const maxDeviation = Math.max(...stasisValuesRef.current.map((g) => Math.abs(g - avgG)));

        if (maxDeviation > config.stasisThreshold) {
          setDetectionStage("non_fall");
          setStatus("activity");
          addLogEntry("Sudden movement detected - No fall confirmed", "warning");
          freefallStartRef.current = null;
          impactTimeRef.current = null;
          stasisStartRef.current = null;
          stasisValuesRef.current = [];
          setTimeout(() => {
            if (isMonitoringRef.current && !showVerdictOverlayRef.current) {
              setDetectionStage("idle");
              setStatus("monitoring");
            }
          }, 2000);
        } else if (now - stasisStartRef.current >= config.stasisDuration) {
          setDetectionStage("fall_confirmed");
          setStatus("fall");
          setShowVerdictOverlay(true);
        }
      }
    }
  }, [getConfig, addLogEntry]);

  useEffect(() => {
    if (showVerdictOverlay && status === "fall") {
      triggerHapticFeedback();
      startAlarm();
      addLogEntry("FALL CONFIRMED - Emergency alert triggered!", "danger");
    }
  }, [showVerdictOverlay, status, triggerHapticFeedback, startAlarm, addLogEntry]);

  const resetDetection = useCallback(() => {
    setDetectionStage("idle");
    setStatus("monitoring");
    setShowVerdictOverlay(false);
    stopAlarm();
    resetDetectionState();
    addLogEntry("Detection reset - Monitoring resumed", "info");
  }, [stopAlarm, resetDetectionState, addLogEntry]);

  const requestMotionPermission = async (): Promise<boolean> => {
    if (typeof (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission === "function") {
      try {
        const permission = await (DeviceMotionEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission();
        return permission === "granted";
      } catch {
        return false;
      }
    }
    return true;
  };

  const startMonitoring = async () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    }

    const hasPermission = await requestMotionPermission();
    setPermissionGranted(hasPermission);

    if (!hasPermission) {
      addLogEntry("Motion sensor permission denied", "danger");
      return;
    }

    setIsMonitoring(true);
    setStatus("monitoring");
    setDetectionStage("idle");
    gForceHistory.current = [];
    resetDetectionState();
    addLogEntry("Fall detection monitoring started", "success");
  };

  const stopMonitoring = useCallback(() => {
    setIsMonitoring(false);
    setStatus("inactive");
    setDetectionStage("idle");
    stopAlarm();
    setShowVerdictOverlay(false);
    resetDetectionState();
    addLogEntry("Monitoring stopped", "info");
  }, [stopAlarm, resetDetectionState, addLogEntry]);

  useEffect(() => {
    if (isMonitoring && !listenerRegisteredRef.current) {
      window.addEventListener("devicemotion", handleMotionEvent);
      listenerRegisteredRef.current = true;
    }
    
    return () => {
      if (listenerRegisteredRef.current) {
        window.removeEventListener("devicemotion", handleMotionEvent);
        listenerRegisteredRef.current = false;
      }
    };
  }, [isMonitoring, handleMotionEvent]);

  useEffect(() => {
    if (!isMonitoring && listenerRegisteredRef.current) {
      window.removeEventListener("devicemotion", handleMotionEvent);
      listenerRegisteredRef.current = false;
    }
  }, [isMonitoring, handleMotionEvent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);

      const width = rect.width;
      const height = rect.height;

      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = (height / 4) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const config = getConfig(sensitivity);
      const maxG = 40;

      ctx.strokeStyle = "rgba(239, 68, 68, 0.5)";
      ctx.setLineDash([5, 5]);
      const thresholdY = height - (config.impactThreshold / maxG) * height;
      ctx.beginPath();
      ctx.moveTo(0, thresholdY);
      ctx.lineTo(width, thresholdY);
      ctx.stroke();
      ctx.setLineDash([]);

      if (gForceHistory.current.length > 1) {
        ctx.strokeStyle = "#06b6d4";
        ctx.lineWidth = 2;
        ctx.beginPath();

        const history = gForceHistory.current;
        const step = width / (100 - 1);

        for (let i = 0; i < history.length; i++) {
          const x = i * step;
          const normalizedG = Math.min(history[i] / maxG, 1);
          const y = height - normalizedG * height;

          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }

      animationFrameRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [sensitivity, getConfig]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const getStatusColor = () => {
    switch (status) {
      case "monitoring":
        return "#10b981";
      case "activity":
        return "#f59e0b";
      case "fall":
        return "#ef4444";
      default:
        return "#64748b";
    }
  };

  const getStatusText = () => {
    switch (status) {
      case "monitoring":
        return "Monitoring";
      case "activity":
        return "Activity Detected";
      case "fall":
        return "FALL DETECTED";
      default:
        return "Inactive";
    }
  };

  const getLogColor = (type: LogEntry["type"]) => {
    switch (type) {
      case "danger":
        return "text-red-400";
      case "warning":
        return "text-amber-400";
      case "success":
        return "text-emerald-400";
      default:
        return "text-slate-300";
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-gray-900 to-slate-900 text-white font-sans">
      <div className="max-w-md mx-auto px-4 py-6 pb-safe">
        <header className="flex items-center justify-between py-4" data-testid="header">
          <div className="flex items-center gap-3">
            <div className="relative">
              <Activity className="w-8 h-8 text-emerald-500" />
              {isMonitoring && (
                <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-500 rounded-full animate-pulse" />
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight" data-testid="text-app-title">FallSense</h1>
          </div>
          <div
            className={`px-3 py-1 rounded-full text-xs font-medium backdrop-blur-md ${
              status === "monitoring"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : status === "activity"
                ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                : status === "fall"
                ? "bg-red-500/20 text-red-400 border border-red-500/30"
                : "bg-slate-500/20 text-slate-400 border border-slate-500/30"
            }`}
            data-testid="badge-status"
          >
            {status === "monitoring" ? "Active" : status === "inactive" ? "Standby" : status.toUpperCase()}
          </div>
        </header>

        <section className="py-8 flex flex-col items-center" data-testid="section-status-ring">
          <div className="relative w-48 h-48">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke={getStatusColor()}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={isMonitoring ? "283" : "0"}
                strokeDashoffset="0"
                className="transition-all duration-500"
                style={{
                  filter: `drop-shadow(0 0 10px ${getStatusColor()})`,
                }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="text-3xl font-bold transition-colors duration-500"
                style={{ color: getStatusColor() }}
                data-testid="text-status"
              >
                {currentG.toFixed(1)}
              </span>
              <span className="text-sm text-slate-400 font-medium">m/s²</span>
              <span
                className="text-xs mt-2 font-semibold uppercase tracking-wider"
                style={{ color: getStatusColor() }}
              >
                {getStatusText()}
              </span>
            </div>
          </div>

          <Button
            onClick={isMonitoring ? stopMonitoring : startMonitoring}
            className={`mt-6 px-8 py-6 text-lg font-semibold rounded-full transition-all duration-300 ${
              isMonitoring
                ? "bg-red-500/90 text-white border border-red-400/50"
                : "bg-gradient-to-r from-emerald-500 to-green-600 text-white border border-emerald-400/50 animate-pulse"
            }`}
            data-testid="button-toggle-monitoring"
          >
            {isMonitoring ? "Stop Monitoring" : "Start Monitoring"}
          </Button>

          {permissionGranted === false && (
            <p className="mt-4 text-sm text-red-400 text-center" data-testid="text-permission-error">
              Motion sensor access denied. Please enable in settings.
            </p>
          )}
        </section>

        <section className="py-6" data-testid="section-graph">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-slate-200">G-Force Activity</h2>
            <span className="text-sm font-mono text-cyan-400" data-testid="text-current-g">
              {currentG.toFixed(2)} m/s²
            </span>
          </div>
          <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-4 shadow-2xl shadow-black/50">
            <canvas
              ref={canvasRef}
              className="w-full h-48 rounded-lg"
              data-testid="canvas-gforce"
            />
            <div className="flex justify-between mt-2 text-xs text-slate-500">
              <span>0</span>
              <span>Time</span>
              <span>Now</span>
            </div>
          </div>
        </section>

        <section className="py-6" data-testid="section-event-log">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-slate-200">Event Log</h2>
            <Button
              variant="ghost"
              size="icon"
              onClick={clearLogs}
              className="text-slate-400"
              data-testid="button-clear-logs"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
          <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl shadow-2xl shadow-black/50">
            <ScrollArea className="h-48 p-4">
              {logs.length === 0 ? (
                <p className="text-slate-500 text-sm text-center py-8" data-testid="text-no-logs">
                  No events recorded yet
                </p>
              ) : (
                <div className="space-y-2">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className="backdrop-blur-md bg-white/5 p-3 rounded-lg border border-white/5"
                      data-testid={`log-entry-${log.id}`}
                    >
                      <span className="text-xs text-slate-500 font-mono">
                        {log.timestamp.toLocaleTimeString()}
                      </span>
                      <p className={`text-sm mt-1 ${getLogColor(log.type)}`}>{log.message}</p>
                    </div>
                  ))}
                  <div ref={logsEndRef} />
                </div>
              )}
            </ScrollArea>
          </div>
        </section>

        <section className="py-6" data-testid="section-controls">
          <div className="flex items-center gap-2 mb-4">
            <Settings className="w-5 h-5 text-slate-400" />
            <h2 className="text-lg font-semibold text-slate-200">Settings</h2>
          </div>
          <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-6 shadow-2xl shadow-black/50 space-y-6">
            <div>
              <div className="flex items-center justify-between mb-3">
                <Label className="text-slate-300">Sensitivity</Label>
                <span className="text-sm font-medium text-emerald-400 capitalize">
                  {getSensitivityKey(sensitivity)}
                </span>
              </div>
              <Slider
                value={[sensitivity]}
                onValueChange={(value) => setSensitivity(value[0])}
                min={0}
                max={2}
                step={1}
                className="w-full"
                data-testid="slider-sensitivity"
              />
              <div className="flex justify-between mt-2 text-xs text-slate-500">
                <span>Low</span>
                <span>Medium</span>
                <span>High</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bug className="w-4 h-4 text-slate-400" />
                <Label htmlFor="debug-mode" className="text-slate-300">
                  Debug Mode
                </Label>
              </div>
              <Switch
                id="debug-mode"
                checked={debugMode}
                onCheckedChange={setDebugMode}
                data-testid="switch-debug-mode"
              />
            </div>
          </div>
        </section>

        {debugMode && (
          <section className="py-4" data-testid="section-debug">
            <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-4 shadow-2xl shadow-black/50">
              <h3 className="text-sm font-semibold text-slate-400 mb-3">Raw Accelerometer Data</h3>
              <div className="grid grid-cols-3 gap-4">
                {["x", "y", "z"].map((axis) => (
                  <div
                    key={axis}
                    className="backdrop-blur-md bg-white/5 p-3 rounded-lg text-center border border-white/5"
                  >
                    <span className="text-xs text-slate-500 uppercase font-semibold">{axis}</span>
                    <p className="text-lg font-mono text-cyan-400 mt-1" data-testid={`text-raw-${axis}`}>
                      {rawAccel[axis as keyof typeof rawAccel].toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-4 p-3 bg-black/30 rounded-lg">
                <p className="text-xs text-slate-500">
                  Stage: <span className="text-slate-300">{detectionStage}</span>
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Config: Freefall &lt;{getConfig(sensitivity).freefallThreshold}m/s², Impact &gt;{getConfig(sensitivity).impactThreshold}m/s²
                </p>
              </div>
            </div>
          </section>
        )}

        {showVerdictOverlay && (
          <div
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-red-500/20 backdrop-blur-2xl"
            data-testid="overlay-verdict"
          >
            <div className="text-center px-8">
              <div className="mb-6 relative">
                <div className="absolute inset-0 bg-red-500 rounded-full blur-3xl opacity-50 animate-pulse" />
                <AlertTriangle className="w-24 h-24 text-red-500 mx-auto relative z-10" />
              </div>
              <h2 className="text-4xl font-bold text-white mb-2" data-testid="text-verdict-title">
                FALL CONFIRMED
              </h2>
              <p className="text-lg text-red-200 mb-8">
                Emergency alert has been triggered
              </p>
              <div className="flex items-center justify-center gap-2 mb-8 text-red-300">
                <Volume2 className="w-5 h-5 animate-pulse" />
                <span className="text-sm">Alarm sounding...</span>
              </div>
              <Button
                onClick={resetDetection}
                className="px-12 py-6 text-xl font-bold rounded-full bg-white text-slate-900 border-2 border-white/80"
                data-testid="button-im-okay"
              >
                <Check className="w-6 h-6 mr-2" />
                I am okay
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
