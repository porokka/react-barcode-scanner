// EAN-13 Barcode Decoder
// EAN-13 consists of 13 digits encoded in 95 modules (bars)

import type { DecoderResult } from '../types';

// L-code patterns (odd parity, used for left side)
const L_PATTERNS: number[][] = [
  [3, 2, 1, 1], // 0
  [2, 2, 2, 1], // 1
  [2, 1, 2, 2], // 2
  [1, 4, 1, 1], // 3
  [1, 1, 3, 2], // 4
  [1, 2, 3, 1], // 5
  [1, 1, 1, 4], // 6
  [1, 3, 1, 2], // 7
  [1, 2, 1, 3], // 8
  [3, 1, 1, 2], // 9
];

// G-code patterns (even parity, used for left side based on first digit)
const G_PATTERNS: number[][] = [
  [1, 1, 2, 3], // 0
  [1, 2, 2, 2], // 1
  [2, 2, 1, 2], // 2
  [1, 1, 4, 1], // 3
  [2, 3, 1, 1], // 4
  [1, 3, 2, 1], // 5
  [4, 1, 1, 1], // 6
  [2, 1, 3, 1], // 7
  [3, 1, 2, 1], // 8
  [2, 1, 1, 3], // 9
];

// R-code patterns (right side, mirror of L-codes)
const R_PATTERNS: number[][] = [
  [3, 2, 1, 1], // 0
  [2, 2, 2, 1], // 1
  [2, 1, 2, 2], // 2
  [1, 4, 1, 1], // 3
  [1, 1, 3, 2], // 4
  [1, 2, 3, 1], // 5
  [1, 1, 1, 4], // 6
  [1, 3, 1, 2], // 7
  [1, 2, 1, 3], // 8
  [3, 1, 1, 2], // 9
];

// First digit encoding (which pattern to use for left digits 2-7)
// L = 0, G = 1
const FIRST_DIGIT_PATTERNS: number[][] = [
  [0, 0, 0, 0, 0, 0], // 0
  [0, 0, 1, 0, 1, 1], // 1
  [0, 0, 1, 1, 0, 1], // 2
  [0, 0, 1, 1, 1, 0], // 3
  [0, 1, 0, 0, 1, 1], // 4
  [0, 1, 1, 0, 0, 1], // 5
  [0, 1, 1, 1, 0, 0], // 6
  [0, 1, 0, 1, 0, 1], // 7
  [0, 1, 0, 1, 1, 0], // 8
  [0, 1, 1, 0, 1, 0], // 9
];

// Guard patterns
const START_GUARD = [1, 1, 1]; // bar-space-bar
const CENTER_GUARD = [1, 1, 1, 1, 1]; // space-bar-space-bar-space
const END_GUARD = [1, 1, 1]; // bar-space-bar

/**
 * Decode EAN-13 from run-length encoded scanline
 * @param runs Array of bar/space widths (starting with a space or quiet zone)
 */
export function decodeEAN13(runs: number[]): DecoderResult {
  // Skip leading quiet zone (should be at least 9 modules)
  let pos = 0;
  
  // Find start guard pattern
  const startPos = findStartGuard(runs);
  if (startPos === -1) {
    return { success: false, error: 'Start guard not found' };
  }
  pos = startPos;
  
  // Calculate module width from start guard
  const moduleWidth = (runs[pos] + runs[pos + 1] + runs[pos + 2]) / 3;
  pos += 3;
  
  // Decode left side (6 digits, patterns determined by first digit)
  const leftDigits: number[] = [];
  const leftPatternTypes: number[] = []; // 0 = L, 1 = G
  
  for (let i = 0; i < 6; i++) {
    const result = decodeDigit(runs, pos, moduleWidth, true);
    if (!result.success) {
      return { success: false, error: `Failed to decode left digit ${i + 1}` };
    }
    leftDigits.push(result.digit!);
    leftPatternTypes.push(result.patternType!);
    pos += 4;
  }
  
  // Determine first digit from pattern types
  const firstDigit = determineFirstDigit(leftPatternTypes);
  if (firstDigit === -1) {
    return { success: false, error: 'Invalid pattern combination for first digit' };
  }
  
  // Verify and skip center guard
  if (!verifyCenterGuard(runs, pos, moduleWidth)) {
    return { success: false, error: 'Center guard pattern invalid' };
  }
  pos += 5;
  
  // Decode right side (6 digits, all R-patterns)
  const rightDigits: number[] = [];
  
  for (let i = 0; i < 6; i++) {
    const result = decodeDigit(runs, pos, moduleWidth, false);
    if (!result.success) {
      return { success: false, error: `Failed to decode right digit ${i + 1}` };
    }
    rightDigits.push(result.digit!);
    pos += 4;
  }
  
  // Verify end guard
  if (!verifyEndGuard(runs, pos, moduleWidth)) {
    return { success: false, error: 'End guard pattern invalid' };
  }
  
  // Combine digits
  const digits = [firstDigit, ...leftDigits, ...rightDigits];
  
  // Verify checksum
  if (!verifyChecksum(digits)) {
    return { 
      success: false, 
      error: 'Checksum verification failed',
      data: digits.join('') // Still return data for debugging
    };
  }
  
  return {
    success: true,
    data: digits.join(''),
    confidence: 1.0
  };
}

/**
 * Find start guard pattern in runs
 */
function findStartGuard(runs: number[]): number {
  // Look for bar-space-bar with roughly equal widths
  for (let i = 0; i < runs.length - 10; i++) {
    // Check if we're starting on a bar (skip spaces at beginning)
    const a = runs[i];
    const b = runs[i + 1];
    const c = runs[i + 2];
    
    // Bars should be roughly equal width
    const avg = (a + b + c) / 3;
    const tolerance = avg * 0.5;
    
    if (
      Math.abs(a - avg) < tolerance &&
      Math.abs(b - avg) < tolerance &&
      Math.abs(c - avg) < tolerance
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Decode a single digit from 4 bars/spaces
 */
function decodeDigit(
  runs: number[],
  pos: number,
  moduleWidth: number,
  isLeft: boolean
): { success: boolean; digit?: number; patternType?: number } {
  if (pos + 4 > runs.length) {
    return { success: false };
  }
  
  // Normalize widths to module counts
  const pattern = [
    Math.round(runs[pos] / moduleWidth),
    Math.round(runs[pos + 1] / moduleWidth),
    Math.round(runs[pos + 2] / moduleWidth),
    Math.round(runs[pos + 3] / moduleWidth)
  ];
  
  // Ensure pattern sums to 7 modules
  const sum = pattern.reduce((a, b) => a + b, 0);
  if (sum !== 7) {
    // Try to normalize
    const scale = 7 / sum;
    for (let i = 0; i < 4; i++) {
      pattern[i] = Math.round(pattern[i] * scale);
    }
  }
  
  if (isLeft) {
    // Try L-patterns
    for (let d = 0; d < 10; d++) {
      if (patternsMatch(pattern, L_PATTERNS[d])) {
        return { success: true, digit: d, patternType: 0 };
      }
    }
    // Try G-patterns
    for (let d = 0; d < 10; d++) {
      if (patternsMatch(pattern, G_PATTERNS[d])) {
        return { success: true, digit: d, patternType: 1 };
      }
    }
  } else {
    // Right side uses R-patterns
    for (let d = 0; d < 10; d++) {
      if (patternsMatch(pattern, R_PATTERNS[d])) {
        return { success: true, digit: d, patternType: 0 };
      }
    }
  }
  
  return { success: false };
}

/**
 * Check if two patterns match (with some tolerance)
 */
function patternsMatch(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Determine first digit from L/G pattern sequence
 */
function determineFirstDigit(patternTypes: number[]): number {
  for (let d = 0; d < 10; d++) {
    let match = true;
    for (let i = 0; i < 6; i++) {
      if (patternTypes[i] !== FIRST_DIGIT_PATTERNS[d][i]) {
        match = false;
        break;
      }
    }
    if (match) return d;
  }
  return -1;
}

/**
 * Verify center guard pattern
 */
function verifyCenterGuard(runs: number[], pos: number, moduleWidth: number): boolean {
  if (pos + 5 > runs.length) return false;
  
  const tolerance = moduleWidth * 0.5;
  for (let i = 0; i < 5; i++) {
    if (Math.abs(runs[pos + i] - moduleWidth) > tolerance) {
      return false;
    }
  }
  return true;
}

/**
 * Verify end guard pattern
 */
function verifyEndGuard(runs: number[], pos: number, moduleWidth: number): boolean {
  if (pos + 3 > runs.length) return false;
  
  const tolerance = moduleWidth * 0.5;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(runs[pos + i] - moduleWidth) > tolerance) {
      return false;
    }
  }
  return true;
}

/**
 * Verify EAN-13 checksum
 */
function verifyChecksum(digits: number[]): boolean {
  if (digits.length !== 13) return false;
  
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += digits[i] * (i % 2 === 0 ? 1 : 3);
  }
  
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === digits[12];
}

/**
 * Calculate EAN-13 checksum
 */
export function calculateEAN13Checksum(digits: number[]): number {
  if (digits.length !== 12) {
    throw new Error('Need exactly 12 digits to calculate checksum');
  }
  
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += digits[i] * (i % 2 === 0 ? 1 : 3);
  }
  
  return (10 - (sum % 10)) % 10;
}
