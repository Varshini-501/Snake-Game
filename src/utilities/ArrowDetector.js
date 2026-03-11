// src/utilities/ArrowDetector.js — v3 OpenCV.js
// Uses adaptive threshold + contour analysis
// Works in ANY lighting — dim, bright, shadows, glare

export class ArrowDetector {
  constructor(videoElement, onDirectionDetected) {
    this.video         = videoElement;
    this.onDirection   = onDirectionDetected;
    this.canvas        = document.createElement("canvas");
    this.ctx           = this.canvas.getContext("2d");
    this.running       = false;
    this.lastDirection = null;
    this.debounceTime  = 400;
    this.lastSentTime  = 0;

    // Require 3 consecutive frames to agree before firing
    this.consecutiveCount    = 0;
    this.consecutiveRequired = 3;
    this.pendingDirection    = null;

    // OpenCV ready flag
    this.cvReady = false;
    this._waitForCV();
  }

  _waitForCV() {
    if (typeof cv !== "undefined" && cv.Mat) {
      this.cvReady = true;
    } else {
      setTimeout(() => this._waitForCV(), 200);
    }
  }

  async start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: "user" }
      });
      this.video.srcObject = stream;
      await this.video.play();
      this.canvas.width  = 320;
      this.canvas.height = 240;
      this.running = true;
      this.detect();
      return true;
    } catch (err) {
      console.error("Webcam error:", err);
      return false;
    }
  }

  stop() {
    this.running = false;
    if (this.video.srcObject) {
      this.video.srcObject.getTracks().forEach(t => t.stop());
    }
  }

  detect() {
    if (!this.running) return;

    // Wait for OpenCV to load before processing
    if (!this.cvReady) {
      if (typeof cv !== "undefined" && cv.Mat) {
        this.cvReady = true;
      } else {
        requestAnimationFrame(() => this.detect());
        return;
      }
    }

    this.ctx.drawImage(this.video, 0, 0, 320, 240);

    // Try OpenCV first, fall back to adaptive pixel method
    let direction = null;
    try {
      direction = this._detectOpenCV();
    } catch (e) {
      direction = this._detectAdaptivePixel();
    }

    // Consecutive frame agreement check
    if (direction === null) {
      this.consecutiveCount = 0;
      this.pendingDirection = null;
    } else if (direction === this.pendingDirection) {
      this.consecutiveCount++;
      if (this.consecutiveCount >= this.consecutiveRequired) {
        const now = Date.now();
        if (
          direction !== this.lastDirection ||
          now - this.lastSentTime > this.debounceTime
        ) {
          this.lastDirection = direction;
          this.lastSentTime  = now;
          this.onDirection(direction);
        }
      }
    } else {
      this.pendingDirection = direction;
      this.consecutiveCount = 1;
    }

    requestAnimationFrame(() => this.detect());
  }

  // ── PRIMARY: OpenCV adaptive threshold + contour ─────────────
  _detectOpenCV() {
    const cvLib = window.cv;
    const imgData = this.ctx.getImageData(0, 0, 320, 240);

    // Load frame into OpenCV Mat
    const src   = cvLib.matFromImageData(imgData);
    const gray  = new cvLib.Mat();
    const blur  = new cvLib.Mat();
    const thresh = new cvLib.Mat();
    const contours = new cvLib.MatVector();
    const hierarchy = new cvLib.Mat();

    try {
      // 1. Grayscale
      cvLib.cvtColor(src, gray, cvLib.COLOR_RGBA2GRAY);

      // 2. Gaussian blur — removes noise and small shadows
      cvLib.GaussianBlur(gray, blur, new cvLib.Size(5, 5), 0);

      // 3. Adaptive threshold — KEY IMPROVEMENT
      // Instead of one fixed value for the whole image,
      // it calculates a threshold for each small region separately.
      // This handles uneven lighting, shadows, glare perfectly.
      cvLib.adaptiveThreshold(
        blur,
        thresh,
        255,
        cvLib.ADAPTIVE_THRESH_GAUSSIAN_C,
        cvLib.THRESH_BINARY_INV,
        11,  // block size: each 11x11 region gets its own threshold
        2    // subtract constant: fine-tunes sensitivity
      );

      // 4. Find contours — outlines of dark shapes
      cvLib.findContours(
        thresh,
        contours,
        hierarchy,
        cvLib.RETR_EXTERNAL,     // only outer contours
        cvLib.CHAIN_APPROX_SIMPLE
      );

      // 5. Find the largest contour — that's our arrow
      let maxArea  = 0;
      let bestIdx  = -1;
      const totalPixels = 320 * 240;

      for (let i = 0; i < contours.size(); i++) {
        const area = cvLib.contourArea(contours.get(i));
        // Must be at least 1% of frame and less than 40%
        if (area > totalPixels * 0.01 && area < totalPixels * 0.40) {
          if (area > maxArea) {
            maxArea = area;
            bestIdx = i;
          }
        }
      }

      if (bestIdx === -1) return null;

      // 6. Get bounding rect of the arrow contour
      const rect = cvLib.boundingRect(contours.get(bestIdx));
      const { x, y, width, height } = rect;

      // 7. Get the contour moments — gives us the centroid
      const M = cvLib.moments(contours.get(bestIdx));
      if (M.m00 === 0) return null;

      const centroidX = M.m10 / M.m00;
      const centroidY = M.m01 / M.m00;

      // 8. Bounding box center
      const boxCenterX = x + width  / 2;
      const boxCenterY = y + height / 2;

      // 9. Direction from aspect ratio + centroid offset
      const aspectRatio = width / height;
      const offsetX = centroidX - boxCenterX;
      const offsetY = centroidY - boxCenterY;

      let direction = null;

      if (aspectRatio > 1.2) {
        // Horizontal arrow — centroid toward the tail (heavier end)
        if      (offsetX >  8) direction = "LEFT";   // tail on right → tip points left
        else if (offsetX < -8) direction = "RIGHT";  // tail on left  → tip points right
        else {
          direction = this._halfCountDirection(thresh, x, y, width, height, "horizontal");
        }
      } else if (aspectRatio < 0.83) {
        // Vertical arrow
        if      (offsetY >  8) direction = "DOWN";   // tail on bottom → tip points down
        else if (offsetY < -8) direction = "UP";     // tail on top    → tip points up
        else {
          direction = this._halfCountDirection(thresh, x, y, width, height, "vertical");
        }
      } else {
        // Square-ish bounding box — use pure centroid offset
        const minOff = Math.min(width, height) * 0.08;
        if (Math.abs(offsetX) > Math.abs(offsetY) && Math.abs(offsetX) > minOff) {
          direction = offsetX > 0 ? "LEFT" : "RIGHT";
        } else if (Math.abs(offsetY) > minOff) {
          direction = offsetY > 0 ? "DOWN" : "UP";
        }
      }

      return direction;

    } finally {
      // Always release OpenCV memory — prevents memory leak
      src.delete();
      gray.delete();
      blur.delete();
      thresh.delete();
      contours.delete();
      hierarchy.delete();
    }
  }

  // Count pixels in each half of the bounding box
  _halfCountDirection(thresh, x, y, w, h, axis) {
    let firstHalf = 0, secondHalf = 0;
    const midX = x + w / 2;
    const midY = y + h / 2;

    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        const pixel = thresh.ucharAt(row, col);
        if (pixel > 0) {
          if (axis === "horizontal") {
            if (col < midX) firstHalf++; else secondHalf++;
          } else {
            if (row < midY) firstHalf++; else secondHalf++;
          }
        }
      }
    }

    const ratio = firstHalf / (secondHalf || 1);
    if (axis === "horizontal") {
      if (ratio < 0.75) return "RIGHT";
      if (ratio > 1.33) return "LEFT";
    } else {
      if (ratio < 0.75) return "UP";
      if (ratio > 1.33) return "DOWN";
    }
    return null;
  }

  // ── FALLBACK: Adaptive pixel method (no OpenCV) ──────────────
  _detectAdaptivePixel() {
    const imgData = this.ctx.getImageData(0, 0, 320, 240);
    const { data, width, height } = imgData;

    // Calculate average brightness for adaptive threshold
    let totalBrightness = 0;
    for (let i = 0; i < data.length; i += 4) {
      totalBrightness += 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
    }
    const avg       = totalBrightness / (data.length / 4);
    const threshold = Math.max(40, Math.min(avg * 0.55, 130));

    const binary = new Uint8Array(width * height);
    let darkCount = 0;
    let minX = width, maxX = 0, minY = height, maxY = 0;

    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
      if (gray < threshold) {
        const idx = i / 4;
        const x   = idx % width;
        const y   = Math.floor(idx / width);
        binary[idx] = 1;
        darkCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    const totalPixels = width * height;
    if (darkCount < totalPixels * 0.008) return null;
    if (darkCount > totalPixels * 0.35)  return null;

    const bw = maxX - minX;
    const bh = maxY - minY;
    if (bw < width * 0.12 || bh < height * 0.12) return null;

    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    let topC = 0, botC = 0, lefC = 0, rigC = 0;
    let sumX = 0, sumY = 0, total = 0;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (binary[y * width + x]) {
          if (y < midY) topC++; else botC++;
          if (x < midX) lefC++; else rigC++;
          sumX += x; sumY += y; total++;
        }
      }
    }

    const ar = bw / bh;
    if (ar > 1.2) {
      if (rigC < lefC * 0.75) return "LEFT";
      if (lefC < rigC * 0.75) return "RIGHT";
    } else if (ar < 0.83) {
      if (botC < topC * 0.75) return "DOWN";
      if (topC < botC * 0.75) return "UP";
    }

    if (total === 0) return null;
    const cx = sumX / total - midX;
    const cy = sumY / total - midY;
    const minOff = Math.min(bw, bh) * 0.08;

    if (Math.abs(cx) > Math.abs(cy) && Math.abs(cx) > minOff)
      return cx > 0 ? "LEFT" : "RIGHT";
    if (Math.abs(cy) > minOff)
      return cy > 0 ? "DOWN" : "UP";

    return null;
  }
}