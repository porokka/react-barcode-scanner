// React hook for barcode/QR scanning
'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useCamera, useBarcodeDetectorSupport } from './useCamera';
import { toGrayscale, adaptiveThreshold, extractScanline } from '../utils/imageProcessing';
import { decodeEAN13 } from '../decoders/ean13';
import { decodeUPCA } from '../decoders/upca';
import { decodeCode128 } from '../decoders/code128';
import { decodeQRCode } from '../decoders/qrcode';
import type { ScanResult, BarcodeFormat, ScannerConfig } from '../types';

interface UseScannerOptions extends ScannerConfig {
  /** Callback when a barcode/QR is detected */
  onScan?: (result: ScanResult) => void;
  /** Callback on scan error */
  onError?: (error: Error) => void;
  /** Use native BarcodeDetector API if available */
  preferNative?: boolean;
}

interface UseScannerReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  isScanning: boolean;
  isReady: boolean;
  error: string | null;
  lastResult: ScanResult | null;
  start: () => Promise<void>;
  stop: () => void;
  toggleTorch: (enabled: boolean) => Promise<boolean>;
  /** Force a single scan (useful for file uploads) */
  scanImage: (imageData: ImageData) => Promise<ScanResult | null>;
}

export function useScanner(options: UseScannerOptions = {}): UseScannerReturn {
  const {
    formats = ['ean_13', 'upc_a', 'code_128', 'qr_code'],
    facingMode = 'environment',
    scanInterval = 100,
    resolution = 'hd',
    onScan,
    onError,
    preferNative = true
  } = options;
  
  const {
    videoRef,
    canvasRef,
    state: cameraState,
    start: startCamera,
    stop: stopCamera,
    captureFrame,
    toggleTorch
  } = useCamera({ facingMode, resolution });
  
  const { isSupported: nativeSupported, supportedFormats: nativeFormats } = useBarcodeDetectorSupport();
  
  const [isScanning, setIsScanning] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  
  const scanIntervalRef = useRef<number | null>(null);
  const nativeDetectorRef = useRef<any>(null);
  const lastScanRef = useRef<string>('');
  const lastScanTimeRef = useRef<number>(0);
  
  // Initialize native detector if available and preferred
  useEffect(() => {
    if (preferNative && nativeSupported && 'BarcodeDetector' in window) {
      try {
        // Map our format names to native format names
        const formatMap: Record<string, string> = {
          'ean_13': 'ean_13',
          'ean_8': 'ean_8',
          'upc_a': 'upc_a',
          'upc_e': 'upc_e',
          'code_128': 'code_128',
          'code_39': 'code_39',
          'qr_code': 'qr_code',
          'data_matrix': 'data_matrix'
        };
        
        const nativeFormatsToUse = formats
          .map(f => formatMap[f])
          .filter(f => f && nativeFormats.includes(f));
        
        if (nativeFormatsToUse.length > 0) {
          // @ts-ignore - BarcodeDetector not in TS types
          nativeDetectorRef.current = new BarcodeDetector({
            formats: nativeFormatsToUse
          });
        }
      } catch (e) {
        console.warn('Failed to initialize native BarcodeDetector:', e);
      }
    }
  }, [preferNative, nativeSupported, nativeFormats, formats]);
  
  /**
   * Scan a single image using our decoders
   */
  const scanWithOurDecoders = useCallback((imageData: ImageData): ScanResult | null => {
    const { width, height } = imageData;
    
    // Convert to grayscale
    const gray = toGrayscale(imageData);
    
    // Apply adaptive threshold
    const binary = adaptiveThreshold(gray, width, height);
    
    // Try 1D barcodes first (scan multiple horizontal lines)
    if (formats.some(f => ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'].includes(f))) {
      // Scan middle region (most likely location for barcode)
      const scanLines = [
        Math.floor(height * 0.4),
        Math.floor(height * 0.5),
        Math.floor(height * 0.6),
        Math.floor(height * 0.45),
        Math.floor(height * 0.55)
      ];
      
      for (const y of scanLines) {
        const runs = extractScanline(binary, width, y);
        
        // Skip if too few bars
        if (runs.length < 20) continue;
        
        // Try each decoder
        if (formats.includes('ean_13')) {
          const result = decodeEAN13(runs);
          if (result.success && result.data) {
            return {
              data: result.data,
              format: 'ean_13',
              confidence: result.confidence || 1,
              timestamp: Date.now()
            };
          }
        }
        
        if (formats.includes('upc_a')) {
          const result = decodeUPCA(runs);
          if (result.success && result.data) {
            return {
              data: result.data,
              format: 'upc_a',
              confidence: result.confidence || 1,
              timestamp: Date.now()
            };
          }
        }
        
        if (formats.includes('code_128')) {
          const result = decodeCode128(runs);
          if (result.success && result.data) {
            return {
              data: result.data,
              format: 'code_128',
              confidence: result.confidence || 1,
              timestamp: Date.now()
            };
          }
        }
      }
    }
    
    // Try QR code
    if (formats.includes('qr_code')) {
      const qrResult = decodeQRCode(binary, width, height);
      if (qrResult.success && qrResult.data) {
        return {
          data: qrResult.data,
          format: 'qr_code',
          confidence: qrResult.confidence || 1,
          timestamp: Date.now()
        };
      }
    }
    
    return null;
  }, [formats]);
  
  /**
   * Scan using native BarcodeDetector API
   */
  const scanWithNative = useCallback(async (source: ImageData | HTMLVideoElement): Promise<ScanResult | null> => {
    if (!nativeDetectorRef.current) return null;
    
    try {
      const barcodes = await nativeDetectorRef.current.detect(source);
      
      if (barcodes.length > 0) {
        const barcode = barcodes[0];
        return {
          data: barcode.rawValue,
          format: barcode.format as BarcodeFormat,
          confidence: 1,
          boundingBox: barcode.boundingBox,
          timestamp: Date.now()
        };
      }
    } catch (e) {
      // Native detection failed, fall back to our decoders
    }
    
    return null;
  }, []);
  
  /**
   * Main scan function for external use
   */
  const scanImage = useCallback(async (imageData: ImageData): Promise<ScanResult | null> => {
    // Try native first if available
    if (nativeDetectorRef.current) {
      const nativeResult = await scanWithNative(imageData);
      if (nativeResult) return nativeResult;
    }
    
    // Fall back to our decoders
    return scanWithOurDecoders(imageData);
  }, [scanWithNative, scanWithOurDecoders]);
  
  /**
   * Continuous scanning loop
   */
  const performScan = useCallback(async () => {
    // Try native detection on video element directly (faster)
    if (nativeDetectorRef.current && videoRef.current) {
      try {
        const result = await scanWithNative(videoRef.current);
        if (result) {
          // Debounce: don't report same code twice within 2 seconds
          if (result.data !== lastScanRef.current || 
              Date.now() - lastScanTimeRef.current > 2000) {
            lastScanRef.current = result.data;
            lastScanTimeRef.current = Date.now();
            setLastResult(result);
            onScan?.(result);
          }
          return;
        }
      } catch (e) {
        // Continue to frame-based scanning
      }
    }
    
    // Frame-based scanning with our decoders
    const frame = captureFrame();
    if (frame) {
      const result = scanWithOurDecoders(frame);
      if (result) {
        // Debounce
        if (result.data !== lastScanRef.current || 
            Date.now() - lastScanTimeRef.current > 2000) {
          lastScanRef.current = result.data;
          lastScanTimeRef.current = Date.now();
          setLastResult(result);
          onScan?.(result);
        }
      }
    }
  }, [captureFrame, scanWithNative, scanWithOurDecoders, onScan, videoRef]);
  
  /**
   * Start scanning
   */
  const start = useCallback(async () => {
    try {
      await startCamera();
      setIsScanning(true);
      
      // Start scan loop
      scanIntervalRef.current = window.setInterval(performScan, scanInterval);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to start scanner');
      onError?.(error);
      throw error;
    }
  }, [startCamera, performScan, scanInterval, onError]);
  
  /**
   * Stop scanning
   */
  const stop = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    
    stopCamera();
    setIsScanning(false);
    lastScanRef.current = '';
  }, [stopCamera]);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current);
      }
    };
  }, []);
  
  return {
    videoRef,
    canvasRef,
    isScanning,
    isReady: cameraState.isReady,
    error: cameraState.error,
    lastResult,
    start,
    stop,
    toggleTorch,
    scanImage
  };
}
