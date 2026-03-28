// Barcode & QR Scanner Library for React/Next.js
// Pure TypeScript implementation

export { BarcodeScanner } from './components/BarcodeScanner';
export { useScanner } from './hooks/useScanner';
export { useCamera } from './hooks/useCamera';

// Decoders
export { decodeEAN13 } from './decoders/ean13';
export { decodeUPCA } from './decoders/upca';
export { decodeCode128 } from './decoders/code128';
export { decodeQRCode } from './decoders/qrcode';

// Types
export type {
  ScanResult,
  BarcodeFormat,
  ScannerConfig,
  DecoderResult,
} from './types';
