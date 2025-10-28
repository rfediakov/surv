/**
 * DiffCam Engine - Motion Detection
 * Detects motion by comparing consecutive video frames
 */

class DiffCamEngine {
  constructor() {
    this.stream = null;
    this.video = null;
    this.captureCanvas = null;
    this.captureContext = null;
    this.diffCanvas = null;
    this.diffContext = null;
    this.motionCanvas = null;
    this.motionContext = null;
    
    // Internal canvas for frame storage
    this.frameStorageCanvas = null;
    this.frameStorageContext = null;
    
    this.isReadyToDiff = false;
    this.pixelDiffThreshold = 32; // Sensitivity for pixel difference
    this.scoreThreshold = 20; // Minimum score to trigger motion
    this.showDiff = false; // Whether to show diff visualization
    
    this.callbacks = {
      onFrame: null,
      onMotion: null
    };
  }

  /**
   * Initialize the engine with video element and canvases
   */
  init(options = {}) {
    this.video = options.video;
    this.captureCanvas = options.captureCanvas;
    this.diffCanvas = options.diffCanvas;
    this.motionCanvas = options.motionCanvas;
    
    this.captureContext = this.captureCanvas.getContext('2d');
    this.diffContext = this.diffCanvas.getContext('2d');
    this.motionContext = this.motionCanvas.getContext('2d');
    
    // Create internal canvas for frame storage
    this.frameStorageCanvas = document.createElement('canvas');
    this.frameStorageCanvas.width = this.captureCanvas.width;
    this.frameStorageCanvas.height = this.captureCanvas.height;
    this.frameStorageContext = this.frameStorageCanvas.getContext('2d');
    
    this.pixelDiffThreshold = options.pixelDiffThreshold || 32;
    this.scoreThreshold = options.scoreThreshold || 20;
    this.showDiff = options.showDiff || false;
    
    this.callbacks.onFrame = options.onFrame;
    this.callbacks.onMotion = options.onMotion;
  }

  /**
   * Start capturing video from webcam
   */
  async startCamera() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment', // Use back camera on mobile if available
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });
      
      this.video.srcObject = this.stream;
      await this.video.play();
      
      return true;
    } catch (error) {
      console.error('Error accessing camera:', error);
      throw error;
    }
  }

  /**
   * Stop the camera stream
   */
  stopCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  }

  /**
   * Start motion detection loop
   */
  start() {
    this.isReadyToDiff = false;
    this.tick();
  }

  /**
   * Main processing loop
   */
  tick() {
    this.requestAnimationFrame(() => {
      this.captureFrame();
      this.tick();
    });
  }

  /**
   * Capture current frame and process motion detection
   */
  captureFrame() {
    const width = this.captureCanvas.width;
    const height = this.captureCanvas.height;
    
    // Draw current video frame to capture canvas
    this.captureContext.drawImage(this.video, 0, 0, width, height);
    
    // Get current frame data
    const currentImageData = this.captureContext.getImageData(0, 0, width, height);
    
    if (this.isReadyToDiff) {
      // Get previous frame data from internal storage
      const prevImageData = this.frameStorageContext.getImageData(0, 0, width, height);
      
      // Calculate difference and detect motion
      const diff = this.differenceImage(prevImageData, currentImageData);
      const motionData = this.processMotion(diff, width, height);
      
      // Show diff visualization if enabled
      if (this.showDiff) {
        this.diffContext.putImageData(diff, 0, 0);
      }
      
      // Trigger callbacks
      if (this.callbacks.onFrame) {
        this.callbacks.onFrame(currentImageData);
      }
      
      if (motionData.detected && this.callbacks.onMotion) {
        this.callbacks.onMotion(motionData);
      }
    }
    
    // Save current frame for next comparison in internal storage
    this.frameStorageContext.putImageData(currentImageData, 0, 0);
    this.isReadyToDiff = true;
  }

  /**
   * Calculate difference between two frames
   */
  differenceImage(prev, current) {
    const diff = this.frameStorageContext.createImageData(prev.width, prev.height);
    
    for (let i = 0; i < prev.data.length; i += 4) {
      const diffR = Math.abs(current.data[i] - prev.data[i]);
      const diffG = Math.abs(current.data[i + 1] - prev.data[i + 1]);
      const diffB = Math.abs(current.data[i + 2] - prev.data[i + 2]);
      const average = (diffR + diffG + diffB) / 3;
      
      if (average > this.pixelDiffThreshold) {
        diff.data[i] = 255;       // R
        diff.data[i + 1] = 255;   // G
        diff.data[i + 2] = 255;   // B
      } else {
        diff.data[i] = 0;
        diff.data[i + 1] = 0;
        diff.data[i + 2] = 0;
      }
      diff.data[i + 3] = 255;     // Alpha
    }
    
    return diff;
  }

  /**
   * Process motion detection and calculate bounding box
   */
  processMotion(diffImageData, width, height) {
    let motionPixels = 0;
    let minX = width, minY = height, maxX = 0, maxY = 0;
    
    // Clear motion canvas
    this.motionContext.clearRect(0, 0, width, height);
    
    // Count motion pixels and find bounds
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        
        if (diffImageData.data[index] > 0) {
          motionPixels++;
          
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    
    // Calculate motion score (percentage of changed pixels)
    const score = (motionPixels / (width * height)) * 100;
    const detected = score > this.scoreThreshold;
    
    let boundingBox = null;
    
    if (detected) {
      // Add padding to bounding box
      const padding = 20;
      minX = Math.max(0, minX - padding);
      minY = Math.max(0, minY - padding);
      maxX = Math.min(width, maxX + padding);
      maxY = Math.min(height, maxY + padding);
      
      boundingBox = { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
      
      // Draw bounding box on motion canvas
      this.motionContext.strokeStyle = '#00ff00';
      this.motionContext.lineWidth = 3;
      this.motionContext.strokeRect(minX, minY, boundingBox.width, boundingBox.height);
    }
    
    return {
      detected,
      score: score.toFixed(2),
      motionPixels,
      boundingBox
    };
  }

  /**
   * Capture current frame as data URL with bounding box overlay
   */
  captureSnapshot(boundingBox = null) {
    const canvas = document.createElement('canvas');
    canvas.width = this.captureCanvas.width;
    canvas.height = this.captureCanvas.height;
    const ctx = canvas.getContext('2d');
    
    // Draw current frame
    ctx.drawImage(this.captureCanvas, 0, 0);
    
    // Draw bounding box if provided
    if (boundingBox) {
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 3;
      ctx.strokeRect(
        boundingBox.minX,
        boundingBox.minY,
        boundingBox.width,
        boundingBox.height
      );
      
      // Add timestamp label
      ctx.fillStyle = '#00ff00';
      ctx.font = '16px Arial';
      ctx.fillText(
        new Date().toLocaleTimeString(),
        boundingBox.minX,
        boundingBox.minY - 5
      );
    }
    
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  /**
   * Cross-browser requestAnimationFrame
   */
  requestAnimationFrame(callback) {
    const raf = window.requestAnimationFrame ||
                window.webkitRequestAnimationFrame ||
                window.mozRequestAnimationFrame ||
                function(cb) { setTimeout(cb, 1000 / 60); };
    raf(callback);
  }

  /**
   * Set motion sensitivity
   */
  setSensitivity(pixelThreshold, scoreThreshold) {
    this.pixelDiffThreshold = pixelThreshold;
    this.scoreThreshold = scoreThreshold;
  }

  /**
   * Toggle diff visualization
   */
  setShowDiff(show) {
    this.showDiff = show;
  }
}

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DiffCamEngine;
}
