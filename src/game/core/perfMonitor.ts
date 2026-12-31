/**
 * Zero-allocation rolling FPS / frame-time telemetry sampler for dev panel & baseline recording.
 */

export interface PerfSnapshot {
  fps: number;
  frameMs: number;
  minFps: number;
  drawCalls: number;
  triangles: number;
  rendererLabel: string;
}

export interface PerfMonitor {
  recordFrame: (frameMs: number, drawCalls: number, triangles: number, rendererLabel: string) => boolean;
  snapshot: PerfSnapshot;
  reset: () => void;
}

export function createPerfMonitor(reportIntervalMs = 400): PerfMonitor {
  let accumMs = 0;
  let frameCount = 0;
  let maxFrameMs = 0;

  const snapshot: PerfSnapshot = {
    fps: 0,
    frameMs: 0,
    minFps: 0,
    drawCalls: 0,
    triangles: 0,
    rendererLabel: 'WebGL',
  };

  return {
    snapshot,
    recordFrame(frameMs, drawCalls, triangles, rendererLabel) {
      accumMs += Math.max(0.1, frameMs);
      frameCount++;
      if (frameMs > maxFrameMs) maxFrameMs = frameMs;

      if (accumMs >= reportIntervalMs && frameCount > 0) {
        const avgMs = accumMs / frameCount;
        snapshot.frameMs = avgMs;
        snapshot.fps = Math.round(1000 / Math.max(0.1, avgMs));
        snapshot.minFps = Math.round(1000 / Math.max(0.1, maxFrameMs));
        snapshot.drawCalls = drawCalls;
        snapshot.triangles = triangles;
        snapshot.rendererLabel = rendererLabel;
        accumMs = 0;
        frameCount = 0;
        maxFrameMs = 0;
        return true;
      }
      return false;
    },
    reset() {
      accumMs = 0;
      frameCount = 0;
      maxFrameMs = 0;
    },
  };
}
