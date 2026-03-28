// Core types for the barcode/QR scanner library

export type BarcodeFormat =
  | 'ean_13'
  | 'ean_8'
  | 'upc_a'
  | 'upc_e'
  | 'code_128'
  | 'code_39'
  | 'qr_code'
  | 'data_matrix';

export interface ScanResult {
  /** The decoded data/content */
  data: string;
  /** The format of the detected code */
  format: BarcodeFormat;
  /** Confidence score 0-1 */
  confidence: number;
  /** Bounding box coordinates */
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Raw binary data if applicable */
  rawBytes?: Uint8Array;
  /** Timestamp of detection */
  timestamp: number;
}

export interface ScannerConfig {
  /** Which formats to scan for */
  formats?: BarcodeFormat[];
  /** Camera facing mode */
  facingMode?: 'user' | 'environment';
  /** Scanning frequency in ms */
  scanInterval?: number;
  /** Resolution preference */
  resolution?: 'hd' | 'full-hd' | '4k';
  /** Enable torch/flashlight if available */
  torch?: boolean;
  /** Region of interest (0-1 normalized coordinates) */
  scanRegion?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface DecoderResult {
  success: boolean;
  data?: string;
  confidence?: number;
  error?: string;
}

export interface CameraState {
  isReady: boolean;
  isStreaming: boolean;
  error: string | null;
  capabilities: MediaTrackCapabilities | null;
}

export interface Point {
  x: number;
  y: number;
}

export interface FinderPattern {
  center: Point;
  moduleSize: number;
}

// EAN/UPC specific
export interface BarPattern {
  bars: number[];  // widths of bars
  start: number;   // start position in image
  end: number;     // end position in image
}

// QR specific
export interface QRCodeData {
  version: number;
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H';
  mode: 'numeric' | 'alphanumeric' | 'byte' | 'kanji';
  data: string;
}
