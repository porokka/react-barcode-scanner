// Code 128 Barcode Decoder
// Variable-length, high-density barcode supporting full ASCII

import type { DecoderResult } from '../types';

// Code 128 patterns - each character is 6 bars (3 black, 3 white)
// Values represent relative bar widths: [bar, space, bar, space, bar, space]
const CODE_128_PATTERNS: number[][] = [
  [2, 1, 2, 2, 2, 2], // 0
  [2, 2, 2, 1, 2, 2], // 1
  [2, 2, 2, 2, 2, 1], // 2
  [1, 2, 1, 2, 2, 3], // 3
  [1, 2, 1, 3, 2, 2], // 4
  [1, 3, 1, 2, 2, 2], // 5
  [1, 2, 2, 2, 1, 3], // 6
  [1, 2, 2, 3, 1, 2], // 7
  [1, 3, 2, 2, 1, 2], // 8
  [2, 2, 1, 2, 1, 3], // 9
  [2, 2, 1, 3, 1, 2], // 10
  [2, 3, 1, 2, 1, 2], // 11
  [1, 1, 2, 2, 3, 2], // 12
  [1, 2, 2, 1, 3, 2], // 13
  [1, 2, 2, 2, 3, 1], // 14
  [1, 1, 3, 2, 2, 2], // 15
  [1, 2, 3, 1, 2, 2], // 16
  [1, 2, 3, 2, 2, 1], // 17
  [2, 2, 3, 2, 1, 1], // 18
  [2, 2, 1, 1, 3, 2], // 19
  [2, 2, 1, 2, 3, 1], // 20
  [2, 1, 3, 2, 1, 2], // 21
  [2, 2, 3, 1, 1, 2], // 22
  [3, 1, 2, 1, 3, 1], // 23
  [3, 1, 1, 2, 2, 2], // 24
  [3, 2, 1, 1, 2, 2], // 25
  [3, 2, 1, 2, 2, 1], // 26
  [3, 1, 2, 2, 1, 2], // 27
  [3, 2, 2, 1, 1, 2], // 28
  [3, 2, 2, 2, 1, 1], // 29
  [2, 1, 2, 1, 2, 3], // 30
  [2, 1, 2, 3, 2, 1], // 31
  [2, 3, 2, 1, 2, 1], // 32
  [1, 1, 1, 3, 2, 3], // 33
  [1, 3, 1, 1, 2, 3], // 34
  [1, 3, 1, 3, 2, 1], // 35
  [1, 1, 2, 3, 1, 3], // 36
  [1, 3, 2, 1, 1, 3], // 37
  [1, 3, 2, 3, 1, 1], // 38
  [2, 1, 1, 3, 1, 3], // 39
  [2, 3, 1, 1, 1, 3], // 40
  [2, 3, 1, 3, 1, 1], // 41
  [1, 1, 2, 1, 3, 3], // 42
  [1, 1, 2, 3, 3, 1], // 43
  [1, 3, 2, 1, 3, 1], // 44
  [1, 1, 3, 1, 2, 3], // 45
  [1, 1, 3, 3, 2, 1], // 46
  [1, 3, 3, 1, 2, 1], // 47
  [3, 1, 3, 1, 2, 1], // 48
  [2, 1, 1, 3, 3, 1], // 49
  [2, 3, 1, 1, 3, 1], // 50
  [2, 1, 3, 1, 1, 3], // 51
  [2, 1, 3, 3, 1, 1], // 52
  [2, 1, 3, 1, 3, 1], // 53
  [3, 1, 1, 1, 2, 3], // 54
  [3, 1, 1, 3, 2, 1], // 55
  [3, 3, 1, 1, 2, 1], // 56
  [3, 1, 2, 1, 1, 3], // 57
  [3, 1, 2, 3, 1, 1], // 58
  [3, 3, 2, 1, 1, 1], // 59
  [3, 1, 4, 1, 1, 1], // 60
  [2, 2, 1, 4, 1, 1], // 61
  [4, 3, 1, 1, 1, 1], // 62
  [1, 1, 1, 2, 2, 4], // 63
  [1, 1, 1, 4, 2, 2], // 64
  [1, 2, 1, 1, 2, 4], // 65
  [1, 2, 1, 4, 2, 1], // 66
  [1, 4, 1, 1, 2, 2], // 67
  [1, 4, 1, 2, 2, 1], // 68
  [1, 1, 2, 2, 1, 4], // 69
  [1, 1, 2, 4, 1, 2], // 70
  [1, 2, 2, 1, 1, 4], // 71
  [1, 2, 2, 4, 1, 1], // 72
  [1, 4, 2, 1, 1, 2], // 73
  [1, 4, 2, 2, 1, 1], // 74
  [2, 4, 1, 2, 1, 1], // 75
  [2, 2, 1, 1, 1, 4], // 76
  [4, 1, 3, 1, 1, 1], // 77
  [2, 4, 1, 1, 1, 2], // 78
  [1, 3, 4, 1, 1, 1], // 79
  [1, 1, 1, 2, 4, 2], // 80
  [1, 2, 1, 1, 4, 2], // 81
  [1, 2, 1, 2, 4, 1], // 82
  [1, 1, 4, 2, 1, 2], // 83
  [1, 2, 4, 1, 1, 2], // 84
  [1, 2, 4, 2, 1, 1], // 85
  [4, 1, 1, 2, 1, 2], // 86
  [4, 2, 1, 1, 1, 2], // 87
  [4, 2, 1, 2, 1, 1], // 88
  [2, 1, 2, 1, 4, 1], // 89
  [2, 1, 4, 1, 2, 1], // 90
  [4, 1, 2, 1, 2, 1], // 91
  [1, 1, 1, 1, 4, 3], // 92
  [1, 1, 1, 3, 4, 1], // 93
  [1, 3, 1, 1, 4, 1], // 94
  [1, 1, 4, 1, 1, 3], // 95
  [1, 1, 4, 3, 1, 1], // 96
  [4, 1, 1, 1, 1, 3], // 97
  [4, 1, 1, 3, 1, 1], // 98
  [1, 1, 3, 1, 4, 1], // 99
  [1, 1, 4, 1, 3, 1], // 100 (CODE B)
  [3, 1, 1, 1, 4, 1], // 101 (CODE A)
  [4, 1, 1, 1, 3, 1], // 102 (FNC1)
  [2, 1, 1, 4, 1, 2], // 103 (START A)
  [2, 1, 1, 2, 1, 4], // 104 (START B)
  [2, 1, 1, 2, 3, 2], // 105 (START C)
];

// Stop pattern
const STOP_PATTERN = [2, 3, 3, 1, 1, 1, 2]; // 7 bars including termination bar

// Character sets
const CODE_A_CHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_\x00\x01\x02\x03\x04\x05\x06\x07\x08\x09\x0a\x0b\x0c\x0d\x0e\x0f\x10\x11\x12\x13\x14\x15\x16\x17\x18\x19\x1a\x1b\x1c\x1d\x1e\x1f';
const CODE_B_CHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\x7f';

// Special codes
const CODE_A = 101;
const CODE_B = 100;
const CODE_C = 99;
const START_A = 103;
const START_B = 104;
const START_C = 105;
const STOP = 106;
const FNC1 = 102;

type CodeSet = 'A' | 'B' | 'C';

/**
 * Decode Code128 from run-length encoded scanline
 */
export function decodeCode128(runs: number[]): DecoderResult {
  // Find start pattern
  const startResult = findStartPattern(runs);
  if (!startResult.success) {
    return { success: false, error: 'Start pattern not found' };
  }
  
  let pos = startResult.position!;
  const moduleWidth = startResult.moduleWidth!;
  let codeSet: CodeSet = startResult.codeSet!;
  
  const values: number[] = [startResult.startValue!];
  let decoded = '';
  
  // Decode characters until stop pattern
  while (pos + 6 <= runs.length) {
    const charResult = decodeCharacter(runs, pos, moduleWidth);
    
    if (!charResult.success) {
      // Check if this is the stop pattern
      if (isStopPattern(runs, pos, moduleWidth)) {
        break;
      }
      return { success: false, error: `Failed to decode character at position ${pos}` };
    }
    
    const value = charResult.value!;
    values.push(value);
    
    // Handle special codes
    if (value === CODE_A) {
      codeSet = 'A';
    } else if (value === CODE_B) {
      codeSet = 'B';
    } else if (value === CODE_C) {
      codeSet = 'C';
    } else if (value === FNC1) {
      // FNC1 - typically used for GS1-128, we can skip or add special handling
    } else {
      // Decode based on current code set
      decoded += decodeValue(value, codeSet);
    }
    
    pos += 6;
  }
  
  // Verify checksum
  if (!verifyChecksum(values)) {
    return { 
      success: false, 
      error: 'Checksum verification failed',
      data: decoded
    };
  }
  
  // Remove check character from result
  // (the last decoded character before stop is the checksum)
  
  return {
    success: true,
    data: decoded,
    confidence: 1.0
  };
}

/**
 * Find and validate start pattern
 */
function findStartPattern(runs: number[]): {
  success: boolean;
  position?: number;
  moduleWidth?: number;
  codeSet?: CodeSet;
  startValue?: number;
} {
  for (let i = 0; i < runs.length - 6; i++) {
    // Try to match start patterns
    for (const [startValue, codeSet] of [
      [START_A, 'A'],
      [START_B, 'B'],
      [START_C, 'C']
    ] as [number, CodeSet][]) {
      const pattern = CODE_128_PATTERNS[startValue];
      const match = matchPattern(runs, i, pattern);
      
      if (match.success) {
        return {
          success: true,
          position: i + 6,
          moduleWidth: match.moduleWidth,
          codeSet,
          startValue
        };
      }
    }
  }
  
  return { success: false };
}

/**
 * Match a pattern at a given position
 */
function matchPattern(
  runs: number[],
  pos: number,
  pattern: number[]
): { success: boolean; moduleWidth?: number } {
  if (pos + pattern.length > runs.length) {
    return { success: false };
  }
  
  // Calculate total width
  let totalWidth = 0;
  let patternTotal = 0;
  for (let i = 0; i < pattern.length; i++) {
    totalWidth += runs[pos + i];
    patternTotal += pattern[i];
  }
  
  const moduleWidth = totalWidth / patternTotal;
  const tolerance = moduleWidth * 0.45;
  
  // Check each bar
  for (let i = 0; i < pattern.length; i++) {
    const expected = pattern[i] * moduleWidth;
    if (Math.abs(runs[pos + i] - expected) > tolerance) {
      return { success: false };
    }
  }
  
  return { success: true, moduleWidth };
}

/**
 * Decode a single character (6 bars)
 */
function decodeCharacter(
  runs: number[],
  pos: number,
  moduleWidth: number
): { success: boolean; value?: number } {
  if (pos + 6 > runs.length) {
    return { success: false };
  }
  
  // Normalize to pattern
  const pattern: number[] = [];
  let total = 0;
  for (let i = 0; i < 6; i++) {
    total += runs[pos + i];
  }
  
  const scale = 11 / total; // Each Code128 character is 11 modules
  for (let i = 0; i < 6; i++) {
    pattern.push(Math.round(runs[pos + i] * scale));
  }
  
  // Find matching pattern
  let bestMatch = -1;
  let bestScore = Infinity;
  
  for (let v = 0; v < CODE_128_PATTERNS.length; v++) {
    let score = 0;
    for (let i = 0; i < 6; i++) {
      score += Math.abs(pattern[i] - CODE_128_PATTERNS[v][i]);
    }
    if (score < bestScore) {
      bestScore = score;
      bestMatch = v;
    }
  }
  
  // Accept if score is low enough
  if (bestScore <= 3) {
    return { success: true, value: bestMatch };
  }
  
  return { success: false };
}

/**
 * Check if current position is stop pattern
 */
function isStopPattern(runs: number[], pos: number, moduleWidth: number): boolean {
  if (pos + 7 > runs.length) return false;
  
  const match = matchPattern(runs, pos, STOP_PATTERN);
  return match.success;
}

/**
 * Decode value to character based on code set
 */
function decodeValue(value: number, codeSet: CodeSet): string {
  if (codeSet === 'A') {
    if (value < CODE_A_CHARS.length) {
      return CODE_A_CHARS[value];
    }
  } else if (codeSet === 'B') {
    if (value < CODE_B_CHARS.length) {
      return CODE_B_CHARS[value];
    }
  } else if (codeSet === 'C') {
    // Code C encodes pairs of digits
    if (value < 100) {
      return value.toString().padStart(2, '0');
    }
  }
  return '';
}

/**
 * Verify Code128 checksum
 */
function verifyChecksum(values: number[]): boolean {
  if (values.length < 3) return false;
  
  // Checksum is second-to-last value
  const checkValue = values[values.length - 1];
  
  // Calculate expected checksum
  let sum = values[0]; // Start character value
  for (let i = 1; i < values.length - 1; i++) {
    sum += values[i] * i;
  }
  
  const expected = sum % 103;
  return expected === checkValue;
}

/**
 * Encode text to Code128 values (for testing/generation)
 */
export function encodeCode128(text: string): number[] {
  const values: number[] = [];
  
  // Simple implementation: use Code B for general ASCII
  values.push(START_B);
  let codeSet: CodeSet = 'B';
  
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const value = CODE_B_CHARS.indexOf(char);
    
    if (value === -1) {
      throw new Error(`Character '${char}' not encodable in Code B`);
    }
    
    values.push(value);
  }
  
  // Add checksum
  let sum = values[0];
  for (let i = 1; i < values.length; i++) {
    sum += values[i] * i;
  }
  values.push(sum % 103);
  
  return values;
}
