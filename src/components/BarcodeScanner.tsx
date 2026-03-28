// BarcodeScanner React Component
'use client';

import React, { useEffect, useCallback, CSSProperties } from 'react';
import { useScanner } from '../hooks/useScanner';
import type { ScanResult, BarcodeFormat, ScannerConfig } from '../types';

export interface BarcodeScannerProps extends ScannerConfig {
  /** Called when a barcode/QR is successfully scanned */
  onScan?: (result: ScanResult) => void;
  /** Called when an error occurs */
  onError?: (error: Error) => void;
  /** Auto-start scanning when component mounts */
  autoStart?: boolean;
  /** Show scan region overlay */
  showOverlay?: boolean;
  /** Custom overlay color */
  overlayColor?: string;
  /** Custom styles for the container */
  style?: CSSProperties;
  /** Custom class name */
  className?: string;
  /** Pause scanning (keep camera running) */
  paused?: boolean;
  /** Use native BarcodeDetector if available */
  preferNative?: boolean;
  /** Children to render over the video */
  children?: React.ReactNode;
}

export function BarcodeScanner({
  formats = ['ean_13', 'upc_a', 'code_128', 'qr_code'],
  facingMode = 'environment',
  scanInterval = 100,
  resolution = 'hd',
  torch = false,
  scanRegion,
  onScan,
  onError,
  autoStart = true,
  showOverlay = true,
  overlayColor = 'rgba(0, 255, 0, 0.3)',
  style,
  className,
  paused = false,
  preferNative = true,
  children
}: BarcodeScannerProps) {
  const {
    videoRef,
    canvasRef,
    isScanning,
    isReady,
    error,
    lastResult,
    start,
    stop,
    toggleTorch
  } = useScanner({
    formats,
    facingMode,
    scanInterval,
    resolution,
    scanRegion,
    onScan,
    onError,
    preferNative
  });
  
  // Auto-start
  useEffect(() => {
    if (autoStart) {
      start().catch(console.error);
    }
    
    return () => {
      stop();
    };
  }, [autoStart]); // eslint-disable-line react-hooks/exhaustive-deps
  
  // Handle torch
  useEffect(() => {
    if (isReady) {
      toggleTorch(torch);
    }
  }, [torch, isReady, toggleTorch]);
  
  // Calculate scan region overlay position
  const getOverlayStyle = useCallback((): CSSProperties => {
    if (!scanRegion) {
      // Default: center square
      return {
        position: 'absolute',
        top: '25%',
        left: '25%',
        width: '50%',
        height: '50%',
        border: `2px solid ${overlayColor}`,
        borderRadius: '8px',
        boxShadow: `0 0 0 9999px rgba(0, 0, 0, 0.5)`,
        pointerEvents: 'none'
      };
    }
    
    return {
      position: 'absolute',
      top: `${scanRegion.y * 100}%`,
      left: `${scanRegion.x * 100}%`,
      width: `${scanRegion.width * 100}%`,
      height: `${scanRegion.height * 100}%`,
      border: `2px solid ${overlayColor}`,
      borderRadius: '8px',
      boxShadow: `0 0 0 9999px rgba(0, 0, 0, 0.5)`,
      pointerEvents: 'none'
    };
  }, [scanRegion, overlayColor]);
  
  return (
    <div
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#000',
        ...style
      }}
    >
      {/* Video element */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover'
        }}
      />
      
      {/* Hidden canvas for frame capture */}
      <canvas
        ref={canvasRef}
        style={{ display: 'none' }}
      />
      
      {/* Scan region overlay */}
      {showOverlay && isScanning && (
        <div style={getOverlayStyle()}>
          {/* Corner markers */}
          <div style={{
            position: 'absolute',
            top: -2,
            left: -2,
            width: 20,
            height: 20,
            borderTop: '3px solid #fff',
            borderLeft: '3px solid #fff'
          }} />
          <div style={{
            position: 'absolute',
            top: -2,
            right: -2,
            width: 20,
            height: 20,
            borderTop: '3px solid #fff',
            borderRight: '3px solid #fff'
          }} />
          <div style={{
            position: 'absolute',
            bottom: -2,
            left: -2,
            width: 20,
            height: 20,
            borderBottom: '3px solid #fff',
            borderLeft: '3px solid #fff'
          }} />
          <div style={{
            position: 'absolute',
            bottom: -2,
            right: -2,
            width: 20,
            height: 20,
            borderBottom: '3px solid #fff',
            borderRight: '3px solid #fff'
          }} />
          
          {/* Scanning line animation */}
          <div
            style={{
              position: 'absolute',
              left: '10%',
              right: '10%',
              height: 2,
              background: 'linear-gradient(90deg, transparent, #00ff00, transparent)',
              animation: 'scanLine 2s linear infinite'
            }}
          />
        </div>
      )}
      
      {/* Error display */}
      {error && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          background: 'rgba(255, 0, 0, 0.8)',
          color: 'white',
          padding: '16px 24px',
          borderRadius: '8px',
          textAlign: 'center',
          maxWidth: '80%'
        }}>
          <p style={{ margin: 0, fontWeight: 'bold' }}>Camera Error</p>
          <p style={{ margin: '8px 0 0', fontSize: '14px' }}>{error}</p>
        </div>
      )}
      
      {/* Loading state */}
      {!isReady && !error && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          color: 'white',
          textAlign: 'center'
        }}>
          <div style={{
            width: 40,
            height: 40,
            border: '3px solid rgba(255,255,255,0.3)',
            borderTop: '3px solid white',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            margin: '0 auto 16px'
          }} />
          <p style={{ margin: 0 }}>Initializing camera...</p>
        </div>
      )}
      
      {/* Custom children */}
      {children}
      
      {/* CSS Animations */}
      <style>{`
        @keyframes scanLine {
          0% { top: 10%; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 90%; opacity: 0; }
        }
        
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

// Additional utility components

export interface ScanResultDisplayProps {
  result: ScanResult | null;
  style?: CSSProperties;
}

export function ScanResultDisplay({ result, style }: ScanResultDisplayProps) {
  if (!result) return null;
  
  return (
    <div style={{
      background: 'rgba(0, 0, 0, 0.8)',
      color: 'white',
      padding: '12px 16px',
      borderRadius: '8px',
      ...style
    }}>
      <div style={{ fontSize: '12px', opacity: 0.7, marginBottom: 4 }}>
        {result.format.toUpperCase()}
      </div>
      <div style={{ fontSize: '18px', fontWeight: 'bold', fontFamily: 'monospace' }}>
        {result.data}
      </div>
    </div>
  );
}
