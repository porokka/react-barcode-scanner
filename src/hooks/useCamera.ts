// React hook for camera access and frame capture
'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import type { CameraState, ScannerConfig } from '../types';

interface UseCameraOptions {
  facingMode?: 'user' | 'environment';
  resolution?: 'hd' | 'full-hd' | '4k';
}

interface UseCameraReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  state: CameraState;
  start: () => Promise<void>;
  stop: () => void;
  captureFrame: () => ImageData | null;
  toggleTorch: (enabled: boolean) => Promise<boolean>;
}

const RESOLUTIONS = {
  'hd': { width: 1280, height: 720 },
  'full-hd': { width: 1920, height: 1080 },
  '4k': { width: 3840, height: 2160 }
};

export function useCamera(options: UseCameraOptions = {}): UseCameraReturn {
  const { facingMode = 'environment', resolution = 'hd' } = options;
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  
  const [state, setState] = useState<CameraState>({
    isReady: false,
    isStreaming: false,
    error: null,
    capabilities: null
  });
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);
  
  const start = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, error: null }));
      
      // Check for camera API support
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera API not supported in this browser');
      }
      
      const res = RESOLUTIONS[resolution];
      
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: res.width },
          height: { ideal: res.height },
          // Request higher frame rate for smoother scanning
          frameRate: { ideal: 30 }
        },
        audio: false
      };
      
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      
      const videoTrack = stream.getVideoTracks()[0];
      trackRef.current = videoTrack;
      
      // Get capabilities
      const capabilities = videoTrack.getCapabilities?.() || null;
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        
        await new Promise<void>((resolve, reject) => {
          const video = videoRef.current!;
          
          video.onloadedmetadata = () => {
            video.play()
              .then(() => resolve())
              .catch(reject);
          };
          
          video.onerror = () => reject(new Error('Video element error'));
        });
        
        // Setup canvas to match video dimensions
        if (canvasRef.current) {
          canvasRef.current.width = videoRef.current.videoWidth;
          canvasRef.current.height = videoRef.current.videoHeight;
        }
        
        setState({
          isReady: true,
          isStreaming: true,
          error: null,
          capabilities
        });
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Failed to access camera';
      setState(prev => ({
        ...prev,
        isReady: false,
        isStreaming: false,
        error
      }));
      throw err;
    }
  }, [facingMode, resolution]);
  
  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      trackRef.current = null;
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setState({
      isReady: false,
      isStreaming: false,
      error: null,
      capabilities: null
    });
  }, []);
  
  const captureFrame = useCallback((): ImageData | null => {
    if (!videoRef.current || !canvasRef.current || !state.isStreaming) {
      return null;
    }
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    
    if (!ctx) return null;
    
    // Ensure canvas matches video
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }
    
    // Draw video frame to canvas
    ctx.drawImage(video, 0, 0);
    
    // Return image data
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }, [state.isStreaming]);
  
  const toggleTorch = useCallback(async (enabled: boolean): Promise<boolean> => {
    if (!trackRef.current) return false;
    
    try {
      // Check if torch is supported
      const capabilities = trackRef.current.getCapabilities?.() as any;
      if (!capabilities?.torch) {
        console.warn('Torch not supported on this device');
        return false;
      }
      
      await trackRef.current.applyConstraints({
        advanced: [{ torch: enabled } as any]
      });
      
      return true;
    } catch (err) {
      console.warn('Failed to toggle torch:', err);
      return false;
    }
  }, []);
  
  return {
    videoRef,
    canvasRef,
    state,
    start,
    stop,
    captureFrame,
    toggleTorch
  };
}

/**
 * Hook to check if BarcodeDetector API is available
 */
export function useBarcodeDetectorSupport(): {
  isSupported: boolean;
  supportedFormats: string[];
} {
  const [isSupported, setIsSupported] = useState(false);
  const [supportedFormats, setSupportedFormats] = useState<string[]>([]);
  
  useEffect(() => {
    if ('BarcodeDetector' in window) {
      setIsSupported(true);
      
      // @ts-ignore - BarcodeDetector is not in TypeScript types yet
      BarcodeDetector.getSupportedFormats()
        .then((formats: string[]) => setSupportedFormats(formats))
        .catch(() => setSupportedFormats([]));
    }
  }, []);
  
  return { isSupported, supportedFormats };
}
