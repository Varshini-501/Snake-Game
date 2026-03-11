// src/components/WebcamController/index.jsx — v3

import { useEffect, useRef, useState } from "react";
import { ArrowDetector } from "../../utilities/ArrowDetector";
import "./WebcamController.css";

const DIRECTION_MAP = {
  UP:    { label: "↑", snakeDir: "↓ Snake moves DOWN",  color: "#4caf50" },
  DOWN:  { label: "↓", snakeDir: "↑ Snake moves UP",    color: "#2196f3" },
  LEFT:  { label: "←", snakeDir: "→ Snake moves RIGHT", color: "#ff9800" },
  RIGHT: { label: "→", snakeDir: "← Snake moves LEFT",  color: "#e91e63" },
};

function WebcamController({ onDirectionDetected, isGameStarted }) {
  const videoRef    = useRef(null);
  const detectorRef = useRef(null);

  const [active,     setActive]     = useState(false);
  const [detected,   setDetected]   = useState(null);
  const [error,      setError]      = useState(null);
  const [permission, setPermission] = useState("idle");
  const [cvStatus,   setCvStatus]   = useState("loading"); // loading | ready

  // Poll until OpenCV is ready
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof cv !== "undefined" && cv.Mat) {
        setCvStatus("ready");
        clearInterval(timer);
      }
    }, 300);
    // Give up after 15 seconds
    setTimeout(() => {
      clearInterval(timer);
      setCvStatus("ready"); // try anyway — fallback pixel method will work
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  async function startWebcam() {
    setPermission("requesting");
    setError(null);

    const detector = new ArrowDetector(videoRef.current, (direction) => {
      setDetected(direction);
      onDirectionDetected(direction);
    });

    const success = await detector.start();
    if (success) {
      detectorRef.current = detector;
      setActive(true);
      setPermission("granted");
    } else {
      setPermission("denied");
      setError("Camera permission denied or no webcam found.");
    }
  }

  function stopWebcam() {
    if (detectorRef.current) {
      detectorRef.current.stop();
      detectorRef.current = null;
    }
    setActive(false);
    setDetected(null);
    setPermission("idle");
  }

  useEffect(() => {
    if (!isGameStarted && active) stopWebcam();
  }, [isGameStarted]);

  useEffect(() => {
    return () => { if (detectorRef.current) detectorRef.current.stop(); };
  }, []);

  const info = detected ? DIRECTION_MAP[detected] : null;

  return (
    <div className="webcam-controller">

      {/* Header */}
      <div className="wc-header">
        <span className="wc-icon">📷</span>
        <span className="wc-title">Arrow Control</span>
        <span className={`wc-status ${active ? "on" : "off"}`}>
          {active ? "● LIVE" : "● OFF"}
        </span>
      </div>

      {/* OpenCV loading indicator */}
      {cvStatus === "loading" && (
        <div className="wc-cv-loading">
          ⏳ Loading detector engine...
        </div>
      )}

      {/* Video feed */}
      <div className="wc-video-wrap">
        <video
          ref={videoRef}
          className={`wc-video ${active ? "visible" : "hidden"}`}
          muted
          playsInline
        />
        {!active && (
          <div className="wc-placeholder">
            <span className="wc-placeholder-icon">🖐️</span>
            <span className="wc-placeholder-text">Camera Off</span>
          </div>
        )}
        {active && detected && (
          <div className="wc-overlay" style={{ background: info.color + "cc" }}>
            <span className="wc-overlay-arrow">{info.label}</span>
          </div>
        )}
      </div>

      {/* Direction display */}
      <div className="wc-direction-box">
        {detected ? (
          <>
            <div className="wc-paper-dir">
              Paper: <strong>{info.label} {detected}</strong>
            </div>
            <div className="wc-snake-dir" style={{ color: info.color }}>
              {info.snakeDir}
            </div>
          </>
        ) : (
          <div className="wc-waiting">
            {active ? "🔍 Show arrow to camera..." : "Start camera to play"}
          </div>
        )}
      </div>

      {error && <div className="wc-error">⚠️ {error}</div>}

      {/* Controls */}
      <div className="wc-controls">
        {!active ? (
          <button
            className="wc-btn start"
            onClick={startWebcam}
            disabled={permission === "requesting"}
          >
            {permission === "requesting" ? "⏳ Starting..." : "📷 Start Camera"}
          </button>
        ) : (
          <button className="wc-btn stop" onClick={stopWebcam}>
            ⏹ Stop Camera
          </button>
        )}
      </div>

      {/* Tips — only shown when active but nothing detected */}
      {active && !detected && (
        <div className="wc-light-tips">
          <div className="wc-tip-title">💡 Best results:</div>
          <div className="wc-tip">✅ Thick black marker on white paper</div>
          <div className="wc-tip">✅ Arrow fills most of the paper</div>
          <div className="wc-tip">✅ Hold 25–40cm from camera</div>
          <div className="wc-tip">✅ Face a light source</div>
          <div className="wc-tip">✅ Plain background behind paper</div>
        </div>
      )}

      {/* Instructions */}
      <div className="wc-instructions">
        <div className="wc-inst-title">How to play:</div>
        <div className="wc-inst-row">↑ Paper UP &nbsp;&nbsp;→ Snake ↓</div>
        <div className="wc-inst-row">↓ Paper DOWN → Snake ↑</div>
        <div className="wc-inst-row">← Paper LEFT → Snake →</div>
        <div className="wc-inst-row">→ Paper RIGHT→ Snake ←</div>
      </div>

    </div>
  );
}

export default WebcamController;