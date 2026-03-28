// UPC-A Barcode Decoder
// UPC-A is essentially EAN-13 with a leading 0

import { decodeEAN13, calculateEAN13Checksum } from './ean13';
import type { DecoderResult } from '../types';

/**
 * Decode UPC-A from run-length encoded scanline
 * UPC-A is EAN-13 with first digit always 0
 */
export function decodeUPCA(runs: number[]): DecoderResult {
  const result = decodeEAN13(runs);
  
  if (!result.success) {
    return result;
  }
  
  // UPC-A should have leading 0
  if (result.data && result.data.startsWith('0')) {
    return {
      success: true,
      data: result.data.substring(1), // Return 12-digit UPC-A
      confidence: result.confidence
    };
  }
  
  // It's a valid EAN-13 but not UPC-A
  return {
    success: false,
    error: 'Valid EAN-13 but not UPC-A (does not start with 0)'
  };
}

/**
 * Verify UPC-A checksum
 */
export function verifyUPCAChecksum(digits: number[]): boolean {
  if (digits.length !== 12) return false;
  
  // UPC-A checksum: odd positions * 3 + even positions, then mod 10
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    sum += digits[i] * (i % 2 === 0 ? 3 : 1);
  }
  
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === digits[11];
}

/**
 * Calculate UPC-A checksum
 */
export function calculateUPCAChecksum(digits: number[]): number {
  if (digits.length !== 11) {
    throw new Error('Need exactly 11 digits to calculate UPC-A checksum');
  }
  
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    sum += digits[i] * (i % 2 === 0 ? 3 : 1);
  }
  
  return (10 - (sum % 10)) % 10;
}

/**
 * Convert UPC-A to EAN-13
 */
export function upcaToEan13(upca: string): string {
  if (upca.length !== 12) {
    throw new Error('UPC-A must be 12 digits');
  }
  return '0' + upca;
}

/**
 * Convert EAN-13 to UPC-A (if possible)
 */
export function ean13ToUpca(ean13: string): string | null {
  if (ean13.length !== 13) {
    throw new Error('EAN-13 must be 13 digits');
  }
  if (!ean13.startsWith('0')) {
    return null; // Cannot convert, not a UPC-A compatible code
  }
  return ean13.substring(1);
}
