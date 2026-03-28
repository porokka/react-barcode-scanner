// QR Code Decoder
// ISO/IEC 18004 implementation

import type { DecoderResult, Point, FinderPattern, QRCodeData } from '../types';

// QR Code constants
const FINDER_PATTERN_RATIO = [1, 1, 3, 1, 1]; // Black, White, Black, White, Black

/**
 * Main QR Code decoder function
 */
export function decodeQRCode(
  binary: Uint8Array,
  width: number,
  height: number
): DecoderResult {
  // Step 1: Find finder patterns (the three big squares)
  const finders = findFinderPatterns(binary, width, height);
  
  if (finders.length < 3) {
    return { success: false, error: `Found only ${finders.length} finder patterns, need 3` };
  }
  
  // Step 2: Identify the three corners
  const corners = identifyCorners(finders);
  if (!corners) {
    return { success: false, error: 'Could not identify corner arrangement' };
  }
  
  // Step 3: Determine module size and version
  const moduleSize = estimateModuleSize(corners);
  const version = estimateVersion(corners, moduleSize);
  
  if (version < 1 || version > 40) {
    return { success: false, error: `Invalid QR version: ${version}` };
  }
  
  // Step 4: Extract the bit matrix
  const dimension = 17 + version * 4;
  const matrix = extractMatrix(binary, width, corners, moduleSize, dimension);
  
  if (!matrix) {
    return { success: false, error: 'Failed to extract bit matrix' };
  }
  
  // Step 5: Read format information
  const formatInfo = readFormatInformation(matrix, dimension);
  if (!formatInfo) {
    return { success: false, error: 'Could not read format information' };
  }
  
  // Step 6: Unmask the data
  const unmasked = applyMask(matrix, dimension, formatInfo.maskPattern);
  
  // Step 7: Read data codewords
  const codewords = readCodewords(unmasked, dimension, version);
  
  // Step 8: Error correction
  const corrected = applyErrorCorrection(
    codewords,
    version,
    formatInfo.errorCorrectionLevel
  );
  
  if (!corrected) {
    return { success: false, error: 'Error correction failed' };
  }
  
  // Step 9: Decode the data
  const decoded = decodeData(corrected, version);
  
  if (!decoded) {
    return { success: false, error: 'Data decoding failed' };
  }
  
  return {
    success: true,
    data: decoded.data,
    confidence: 1.0
  };
}

/**
 * Find finder patterns in the binary image
 */
function findFinderPatterns(
  binary: Uint8Array,
  width: number,
  height: number
): FinderPattern[] {
  const patterns: FinderPattern[] = [];
  const checked = new Set<string>();
  
  // Scan horizontally for finder pattern signature
  for (let y = 0; y < height; y++) {
    let state = 0;
    const counts = [0, 0, 0, 0, 0];
    let currentColor = binary[y * width] > 127;
    
    for (let x = 0; x < width; x++) {
      const isWhite = binary[y * width + x] > 127;
      
      if (isWhite === currentColor) {
        counts[state]++;
      } else {
        if (state === 4) {
          // Check if this is a finder pattern
          if (isFinderPattern(counts)) {
            const centerX = getCenterFromCounts(x, counts);
            const centerY = y;
            const moduleSize = getModuleSizeFromCounts(counts);
            
            // Verify vertically
            const verified = verifyFinderVertically(
              binary, width, height,
              Math.round(centerX), centerY, moduleSize
            );
            
            if (verified) {
              const key = `${Math.round(centerX / moduleSize)},${Math.round(centerY / moduleSize)}`;
              if (!checked.has(key)) {
                checked.add(key);
                patterns.push({
                  center: { x: centerX, y: centerY },
                  moduleSize
                });
              }
            }
          }
          
          // Shift counts
          counts[0] = counts[2];
          counts[1] = counts[3];
          counts[2] = counts[4];
          counts[3] = 1;
          counts[4] = 0;
          state = 3;
        } else {
          state++;
          counts[state] = 1;
        }
        currentColor = isWhite;
      }
    }
  }
  
  return patterns;
}

/**
 * Check if counts match finder pattern ratio 1:1:3:1:1
 */
function isFinderPattern(counts: number[]): boolean {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total < 7) return false;
  
  const moduleSize = total / 7;
  const tolerance = moduleSize * 0.5;
  
  return (
    Math.abs(counts[0] - moduleSize) < tolerance &&
    Math.abs(counts[1] - moduleSize) < tolerance &&
    Math.abs(counts[2] - moduleSize * 3) < tolerance * 3 &&
    Math.abs(counts[3] - moduleSize) < tolerance &&
    Math.abs(counts[4] - moduleSize) < tolerance
  );
}

/**
 * Calculate center X from counts
 */
function getCenterFromCounts(endX: number, counts: number[]): number {
  return endX - counts[4] - counts[3] - counts[2] / 2;
}

/**
 * Get module size from finder pattern counts
 */
function getModuleSizeFromCounts(counts: number[]): number {
  return counts.reduce((a, b) => a + b, 0) / 7;
}

/**
 * Verify finder pattern exists vertically at this position
 */
function verifyFinderVertically(
  binary: Uint8Array,
  width: number,
  height: number,
  x: number,
  centerY: number,
  moduleSize: number
): boolean {
  const maxRange = Math.round(moduleSize * 5);
  let startY = Math.max(0, centerY - maxRange);
  let endY = Math.min(height - 1, centerY + maxRange);
  
  const counts = [0, 0, 0, 0, 0];
  let state = 0;
  let currentColor = binary[startY * width + x] > 127;
  
  for (let y = startY; y <= endY; y++) {
    const isWhite = binary[y * width + x] > 127;
    
    if (isWhite === currentColor) {
      counts[state]++;
    } else {
      if (state === 4) {
        return isFinderPattern(counts);
      }
      state++;
      counts[state] = 1;
      currentColor = isWhite;
    }
  }
  
  return state === 4 && isFinderPattern(counts);
}

/**
 * Identify which finder pattern is which corner
 * Returns: { topLeft, topRight, bottomLeft }
 */
function identifyCorners(patterns: FinderPattern[]): {
  topLeft: FinderPattern;
  topRight: FinderPattern;
  bottomLeft: FinderPattern;
} | null {
  if (patterns.length < 3) return null;
  
  // Find the three patterns that form the largest valid configuration
  // The top-left is the one that forms a right angle
  
  let bestConfig = null;
  let bestArea = 0;
  
  for (let i = 0; i < patterns.length - 2; i++) {
    for (let j = i + 1; j < patterns.length - 1; j++) {
      for (let k = j + 1; k < patterns.length; k++) {
        const [a, b, c] = [patterns[i], patterns[j], patterns[k]];
        
        // Calculate distances between each pair
        const dAB = distance(a.center, b.center);
        const dBC = distance(b.center, c.center);
        const dAC = distance(a.center, c.center);
        
        // Find which point is the corner (has two shorter distances)
        let corner: FinderPattern;
        let side1: FinderPattern;
        let side2: FinderPattern;
        
        if (dAB < dAC && dAB < dBC) {
          // C is opposite, so A or B is corner
          if (dAC > dBC) {
            corner = b; side1 = a; side2 = c;
          } else {
            corner = a; side1 = b; side2 = c;
          }
        } else if (dBC < dAB && dBC < dAC) {
          // A is opposite
          if (dAB > dAC) {
            corner = c; side1 = a; side2 = b;
          } else {
            corner = b; side1 = a; side2 = c;
          }
        } else {
          // B is opposite
          if (dAB > dBC) {
            corner = a; side1 = b; side2 = c;
          } else {
            corner = c; side1 = a; side2 = b;
          }
        }
        
        // Calculate area
        const area = Math.abs(
          (side1.center.x - corner.center.x) * (side2.center.y - corner.center.y) -
          (side2.center.x - corner.center.x) * (side1.center.y - corner.center.y)
        );
        
        if (area > bestArea) {
          // Determine which is topRight and which is bottomLeft
          // based on cross product
          const cross = crossProduct(
            corner.center,
            side1.center,
            side2.center
          );
          
          bestArea = area;
          if (cross > 0) {
            bestConfig = {
              topLeft: corner,
              topRight: side1,
              bottomLeft: side2
            };
          } else {
            bestConfig = {
              topLeft: corner,
              topRight: side2,
              bottomLeft: side1
            };
          }
        }
      }
    }
  }
  
  return bestConfig;
}

function distance(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function crossProduct(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/**
 * Estimate module size from finder patterns
 */
function estimateModuleSize(corners: {
  topLeft: FinderPattern;
  topRight: FinderPattern;
  bottomLeft: FinderPattern;
}): number {
  return (
    corners.topLeft.moduleSize +
    corners.topRight.moduleSize +
    corners.bottomLeft.moduleSize
  ) / 3;
}

/**
 * Estimate QR version from the distance between finder patterns
 */
function estimateVersion(
  corners: {
    topLeft: FinderPattern;
    topRight: FinderPattern;
    bottomLeft: FinderPattern;
  },
  moduleSize: number
): number {
  const dist1 = distance(corners.topLeft.center, corners.topRight.center);
  const dist2 = distance(corners.topLeft.center, corners.bottomLeft.center);
  const avgDist = (dist1 + dist2) / 2;
  
  // Distance in modules (finder centers are 7 modules from edge, 
  // plus the dimension minus 7 on the other side)
  const modulesAcross = avgDist / moduleSize;
  
  // dimension = 17 + 4 * version
  // modulesAcross ≈ dimension - 7 (accounting for finder pattern offset)
  const version = Math.round((modulesAcross - 10) / 4);
  
  return Math.max(1, Math.min(40, version));
}

/**
 * Extract bit matrix from image using perspective transform
 */
function extractMatrix(
  binary: Uint8Array,
  imageWidth: number,
  corners: {
    topLeft: FinderPattern;
    topRight: FinderPattern;
    bottomLeft: FinderPattern;
  },
  moduleSize: number,
  dimension: number
): Uint8Array | null {
  const matrix = new Uint8Array(dimension * dimension);
  
  // Simple sampling (no perspective correction for now)
  // For a production implementation, you'd want proper perspective transform
  
  const tlx = corners.topLeft.center.x - 3.5 * moduleSize;
  const tly = corners.topLeft.center.y - 3.5 * moduleSize;
  
  for (let y = 0; y < dimension; y++) {
    for (let x = 0; x < dimension; x++) {
      const imgX = Math.round(tlx + x * moduleSize + moduleSize / 2);
      const imgY = Math.round(tly + y * moduleSize + moduleSize / 2);
      
      if (imgX >= 0 && imgX < imageWidth && imgY >= 0) {
        const idx = imgY * imageWidth + imgX;
        if (idx < binary.length) {
          matrix[y * dimension + x] = binary[idx] > 127 ? 0 : 1;
        }
      }
    }
  }
  
  return matrix;
}

/**
 * Read format information from the QR code
 */
function readFormatInformation(
  matrix: Uint8Array,
  dimension: number
): { errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H'; maskPattern: number } | null {
  // Format info is stored around the top-left finder pattern
  // and duplicated around top-right and bottom-left
  
  // Read format bits from around top-left finder
  let formatBits = 0;
  
  // Bits 0-5: above top-left finder (row 8, cols 0-5, skip col 6)
  for (let x = 0; x < 6; x++) {
    formatBits |= (matrix[8 * dimension + x] & 1) << x;
  }
  // Bits 6-7: positions 7,8 (skip timing pattern at col 6)
  formatBits |= (matrix[8 * dimension + 7] & 1) << 6;
  formatBits |= (matrix[8 * dimension + 8] & 1) << 7;
  // Bits 8-14: to the left of top-left finder (col 8, rows 7 down to 0)
  for (let y = 7; y >= 0; y--) {
    if (y === 6) continue; // Skip timing pattern
    const bitPos = y < 6 ? 8 + (5 - y) : 8 + (6 - y);
    formatBits |= (matrix[y * dimension + 8] & 1) << bitPos;
  }
  
  // XOR with mask pattern
  formatBits ^= 0x5412;
  
  // Extract error correction level (bits 13-14)
  const ecLevel = (formatBits >> 13) & 0x3;
  const ecLevels: ('L' | 'M' | 'Q' | 'H')[] = ['M', 'L', 'H', 'Q'];
  
  // Extract mask pattern (bits 10-12)
  const maskPattern = (formatBits >> 10) & 0x7;
  
  return {
    errorCorrectionLevel: ecLevels[ecLevel],
    maskPattern
  };
}

/**
 * Apply mask pattern to the matrix
 */
function applyMask(
  matrix: Uint8Array,
  dimension: number,
  maskPattern: number
): Uint8Array {
  const result = new Uint8Array(matrix);
  
  const maskFn = getMaskFunction(maskPattern);
  
  for (let y = 0; y < dimension; y++) {
    for (let x = 0; x < dimension; x++) {
      // Skip function patterns (finder, timing, alignment, format, version)
      if (!isDataModule(x, y, dimension)) continue;
      
      if (maskFn(y, x)) {
        result[y * dimension + x] ^= 1;
      }
    }
  }
  
  return result;
}

/**
 * Get mask function for given pattern number
 */
function getMaskFunction(pattern: number): (row: number, col: number) => boolean {
  switch (pattern) {
    case 0: return (r, c) => ((r + c) % 2) === 0;
    case 1: return (r, c) => (r % 2) === 0;
    case 2: return (r, c) => (c % 3) === 0;
    case 3: return (r, c) => ((r + c) % 3) === 0;
    case 4: return (r, c) => ((Math.floor(r / 2) + Math.floor(c / 3)) % 2) === 0;
    case 5: return (r, c) => ((r * c) % 2 + (r * c) % 3) === 0;
    case 6: return (r, c) => (((r * c) % 2 + (r * c) % 3) % 2) === 0;
    case 7: return (r, c) => (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    default: return () => false;
  }
}

/**
 * Check if a module is a data module (not function pattern)
 */
function isDataModule(x: number, y: number, dimension: number): boolean {
  // Finder patterns (7x7 at corners)
  if (x < 9 && y < 9) return false; // Top-left
  if (x > dimension - 9 && y < 9) return false; // Top-right
  if (x < 9 && y > dimension - 9) return false; // Bottom-left
  
  // Timing patterns
  if (x === 6 || y === 6) return false;
  
  // Format information
  if (x === 8 && (y < 9 || y > dimension - 9)) return false;
  if (y === 8 && (x < 9 || x > dimension - 9)) return false;
  
  return true;
}

/**
 * Read data codewords from the unmasked matrix
 */
function readCodewords(
  matrix: Uint8Array,
  dimension: number,
  version: number
): number[] {
  const codewords: number[] = [];
  let currentByte = 0;
  let bitsRead = 0;
  
  // Start from bottom-right, go up in a zigzag pattern
  let x = dimension - 1;
  let upward = true;
  
  while (x >= 0) {
    // Skip timing pattern column
    if (x === 6) x--;
    
    const start = upward ? dimension - 1 : 0;
    const end = upward ? -1 : dimension;
    const step = upward ? -1 : 1;
    
    for (let y = start; y !== end; y += step) {
      for (let dx = 0; dx >= -1; dx--) {
        const col = x + dx;
        if (col < 0) continue;
        
        if (!isDataModule(col, y, dimension)) continue;
        
        currentByte = (currentByte << 1) | (matrix[y * dimension + col] & 1);
        bitsRead++;
        
        if (bitsRead === 8) {
          codewords.push(currentByte);
          currentByte = 0;
          bitsRead = 0;
        }
      }
    }
    
    x -= 2;
    upward = !upward;
  }
  
  return codewords;
}

/**
 * Apply Reed-Solomon error correction
 * (Simplified - full implementation requires GF(256) arithmetic)
 */
function applyErrorCorrection(
  codewords: number[],
  version: number,
  ecLevel: 'L' | 'M' | 'Q' | 'H'
): number[] | null {
  // For a complete implementation, you'd need Reed-Solomon decoding
  // This is a simplified version that assumes no errors
  
  // Get data codeword count for this version/EC level
  const dataCodewords = getDataCodewordCount(version, ecLevel);
  
  if (codewords.length < dataCodewords) {
    return null;
  }
  
  return codewords.slice(0, dataCodewords);
}

/**
 * Get number of data codewords for version and EC level
 */
function getDataCodewordCount(version: number, ecLevel: 'L' | 'M' | 'Q' | 'H'): number {
  // Lookup table for versions 1-7 (extend for full implementation)
  const table: Record<number, Record<string, number>> = {
    1: { L: 19, M: 16, Q: 13, H: 9 },
    2: { L: 34, M: 28, Q: 22, H: 16 },
    3: { L: 55, M: 44, Q: 34, H: 26 },
    4: { L: 80, M: 64, Q: 48, H: 36 },
    5: { L: 108, M: 86, Q: 62, H: 46 },
    6: { L: 136, M: 108, Q: 76, H: 60 },
    7: { L: 156, M: 124, Q: 88, H: 66 },
  };
  
  if (version <= 7 && table[version]) {
    return table[version][ecLevel];
  }
  
  // Estimate for higher versions
  return Math.floor((17 + version * 4) ** 2 / 8);
}

/**
 * Decode data from codewords
 */
function decodeData(
  codewords: number[],
  version: number
): QRCodeData | null {
  if (codewords.length === 0) return null;
  
  let bitIndex = 0;
  
  // Read mode indicator (4 bits)
  const mode = (codewords[0] >> 4) & 0xF;
  bitIndex = 4;
  
  // Character count indicator length depends on version and mode
  const countBits = getCharacterCountBits(version, mode);
  
  // Read character count
  let count = readBits(codewords, bitIndex, countBits);
  bitIndex += countBits;
  
  let data = '';
  
  switch (mode) {
    case 1: // Numeric
      data = decodeNumeric(codewords, bitIndex, count);
      break;
    case 2: // Alphanumeric
      data = decodeAlphanumeric(codewords, bitIndex, count);
      break;
    case 4: // Byte
      data = decodeByte(codewords, bitIndex, count);
      break;
    case 8: // Kanji
      data = decodeKanji(codewords, bitIndex, count);
      break;
    default:
      return null;
  }
  
  const modeNames: Record<number, 'numeric' | 'alphanumeric' | 'byte' | 'kanji'> = {
    1: 'numeric',
    2: 'alphanumeric',
    4: 'byte',
    8: 'kanji'
  };
  
  return {
    version,
    errorCorrectionLevel: 'M', // Would come from format info
    mode: modeNames[mode] || 'byte',
    data
  };
}

/**
 * Get character count indicator bits for version and mode
 */
function getCharacterCountBits(version: number, mode: number): number {
  if (version <= 9) {
    switch (mode) {
      case 1: return 10; // Numeric
      case 2: return 9;  // Alphanumeric
      case 4: return 8;  // Byte
      case 8: return 8;  // Kanji
    }
  } else if (version <= 26) {
    switch (mode) {
      case 1: return 12;
      case 2: return 11;
      case 4: return 16;
      case 8: return 10;
    }
  } else {
    switch (mode) {
      case 1: return 14;
      case 2: return 13;
      case 4: return 16;
      case 8: return 12;
    }
  }
  return 8;
}

/**
 * Read bits from codewords array
 */
function readBits(codewords: number[], bitIndex: number, count: number): number {
  let result = 0;
  for (let i = 0; i < count; i++) {
    const byteIndex = Math.floor((bitIndex + i) / 8);
    const bitOffset = 7 - ((bitIndex + i) % 8);
    if (byteIndex < codewords.length) {
      result = (result << 1) | ((codewords[byteIndex] >> bitOffset) & 1);
    }
  }
  return result;
}

/**
 * Decode numeric data
 */
function decodeNumeric(codewords: number[], bitIndex: number, count: number): string {
  let result = '';
  let remaining = count;
  
  while (remaining >= 3) {
    const value = readBits(codewords, bitIndex, 10);
    result += value.toString().padStart(3, '0');
    bitIndex += 10;
    remaining -= 3;
  }
  
  if (remaining === 2) {
    const value = readBits(codewords, bitIndex, 7);
    result += value.toString().padStart(2, '0');
  } else if (remaining === 1) {
    const value = readBits(codewords, bitIndex, 4);
    result += value.toString();
  }
  
  return result;
}

/**
 * Decode alphanumeric data
 */
function decodeAlphanumeric(codewords: number[], bitIndex: number, count: number): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  let result = '';
  let remaining = count;
  
  while (remaining >= 2) {
    const value = readBits(codewords, bitIndex, 11);
    const c1 = Math.floor(value / 45);
    const c2 = value % 45;
    result += chars[c1] + chars[c2];
    bitIndex += 11;
    remaining -= 2;
  }
  
  if (remaining === 1) {
    const value = readBits(codewords, bitIndex, 6);
    result += chars[value];
  }
  
  return result;
}

/**
 * Decode byte data (ISO-8859-1 or UTF-8)
 */
function decodeByte(codewords: number[], bitIndex: number, count: number): string {
  const bytes: number[] = [];
  for (let i = 0; i < count; i++) {
    bytes.push(readBits(codewords, bitIndex + i * 8, 8));
  }
  
  // Try UTF-8 first, fall back to ISO-8859-1
  try {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  } catch {
    return String.fromCharCode(...bytes);
  }
}

/**
 * Decode Kanji data
 */
function decodeKanji(codewords: number[], bitIndex: number, count: number): string {
  // Simplified Kanji decoding
  let result = '';
  for (let i = 0; i < count; i++) {
    const value = readBits(codewords, bitIndex + i * 13, 13);
    // Convert to Shift JIS and then to Unicode
    // This is simplified - full implementation needs proper conversion
    const sjis = value + (value < 0x1F00 ? 0x8140 : 0xC140);
    result += String.fromCharCode(sjis);
  }
  return result;
}
