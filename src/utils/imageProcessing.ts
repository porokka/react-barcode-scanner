// Image processing utilities for barcode/QR detection

/**
 * Convert ImageData to grayscale values
 */
export function toGrayscale(imageData: ImageData): Uint8Array {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    // Luminosity method (weighted average)
    gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  
  return gray;
}

/**
 * Apply adaptive threshold to create binary image
 * Uses local mean for better results with varying lighting
 */
export function adaptiveThreshold(
  gray: Uint8Array,
  width: number,
  height: number,
  blockSize: number = 11,
  constant: number = 2
): Uint8Array {
  const binary = new Uint8Array(width * height);
  const halfBlock = Math.floor(blockSize / 2);
  
  // Compute integral image for fast local mean calculation
  const integral = new Float64Array((width + 1) * (height + 1));
  
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * (width + 1) + (x + 1)] = 
        rowSum + integral[y * (width + 1) + (x + 1)];
    }
  }
  
  // Apply threshold using local mean
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - halfBlock);
      const y1 = Math.max(0, y - halfBlock);
      const x2 = Math.min(width - 1, x + halfBlock);
      const y2 = Math.min(height - 1, y + halfBlock);
      
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      
      // Sum from integral image
      const sum = 
        integral[(y2 + 1) * (width + 1) + (x2 + 1)] -
        integral[(y2 + 1) * (width + 1) + x1] -
        integral[y1 * (width + 1) + (x2 + 1)] +
        integral[y1 * (width + 1) + x1];
      
      const mean = sum / count;
      binary[y * width + x] = gray[y * width + x] > mean - constant ? 255 : 0;
    }
  }
  
  return binary;
}

/**
 * Simple global threshold (Otsu's method)
 */
export function otsuThreshold(gray: Uint8Array): { binary: Uint8Array; threshold: number } {
  // Build histogram
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i++) {
    histogram[gray[i]]++;
  }
  
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    sum += i * histogram[i];
  }
  
  let sumB = 0;
  let wB = 0;
  let wF = 0;
  let maxVariance = 0;
  let threshold = 0;
  
  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    
    wF = total - wB;
    if (wF === 0) break;
    
    sumB += t * histogram[t];
    
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    
    const variance = wB * wF * (mB - mF) * (mB - mF);
    
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }
  
  const binary = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    binary[i] = gray[i] > threshold ? 255 : 0;
  }
  
  return { binary, threshold };
}

/**
 * Extract a horizontal scanline from binary image
 * Returns run-length encoded data (alternating black/white widths)
 */
export function extractScanline(
  binary: Uint8Array,
  width: number,
  y: number,
  startX: number = 0,
  endX?: number
): number[] {
  endX = endX ?? width;
  const runs: number[] = [];
  
  let currentColor = binary[y * width + startX] > 127;
  let runLength = 1;
  
  for (let x = startX + 1; x < endX; x++) {
    const isWhite = binary[y * width + x] > 127;
    if (isWhite === currentColor) {
      runLength++;
    } else {
      runs.push(runLength);
      runLength = 1;
      currentColor = isWhite;
    }
  }
  runs.push(runLength);
  
  return runs;
}

/**
 * Find potential barcode regions by detecting areas with many vertical edges
 */
export function findBarcodeRegions(
  gray: Uint8Array,
  width: number,
  height: number
): Array<{ x: number; y: number; w: number; h: number }> {
  const regions: Array<{ x: number; y: number; w: number; h: number }> = [];
  
  // Compute horizontal gradient (Sobel-like)
  const gradient = new Float32Array(width * height);
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const gx = 
        -gray[(y - 1) * width + (x - 1)] + gray[(y - 1) * width + (x + 1)] +
        -2 * gray[y * width + (x - 1)] + 2 * gray[y * width + (x + 1)] +
        -gray[(y + 1) * width + (x - 1)] + gray[(y + 1) * width + (x + 1)];
      
      gradient[y * width + x] = Math.abs(gx);
    }
  }
  
  // Find regions with high gradient density
  const blockSize = 32;
  const threshold = 50;
  
  for (let by = 0; by < height - blockSize; by += blockSize / 2) {
    for (let bx = 0; bx < width - blockSize; bx += blockSize / 2) {
      let sum = 0;
      for (let dy = 0; dy < blockSize; dy++) {
        for (let dx = 0; dx < blockSize; dx++) {
          sum += gradient[(by + dy) * width + (bx + dx)];
        }
      }
      
      const avg = sum / (blockSize * blockSize);
      if (avg > threshold) {
        regions.push({ x: bx, y: by, w: blockSize, h: blockSize });
      }
    }
  }
  
  // Merge overlapping regions
  return mergeRegions(regions);
}

/**
 * Merge overlapping rectangular regions
 */
function mergeRegions(
  regions: Array<{ x: number; y: number; w: number; h: number }>
): Array<{ x: number; y: number; w: number; h: number }> {
  if (regions.length === 0) return [];
  
  const merged: Array<{ x: number; y: number; w: number; h: number }> = [];
  const used = new Set<number>();
  
  for (let i = 0; i < regions.length; i++) {
    if (used.has(i)) continue;
    
    let current = { ...regions[i] };
    used.add(i);
    
    let changed = true;
    while (changed) {
      changed = false;
      for (let j = 0; j < regions.length; j++) {
        if (used.has(j)) continue;
        
        const other = regions[j];
        if (regionsOverlap(current, other)) {
          current = mergeTwo(current, other);
          used.add(j);
          changed = true;
        }
      }
    }
    
    merged.push(current);
  }
  
  return merged;
}

function regionsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return !(
    a.x + a.w < b.x ||
    b.x + b.w < a.x ||
    a.y + a.h < b.y ||
    b.y + b.h < a.y
  );
}

function mergeTwo(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): { x: number; y: number; w: number; h: number } {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.max(a.x + a.w, b.x + b.w) - x;
  const h = Math.max(a.y + a.h, b.y + b.h) - y;
  return { x, y, w, h };
}

/**
 * Rotate image data by given angle (in degrees)
 */
export function rotateImage(
  gray: Uint8Array,
  width: number,
  height: number,
  angle: number
): { data: Uint8Array; width: number; height: number } {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  
  // Calculate new dimensions
  const newWidth = Math.ceil(Math.abs(width * cos) + Math.abs(height * sin));
  const newHeight = Math.ceil(Math.abs(width * sin) + Math.abs(height * cos));
  
  const rotated = new Uint8Array(newWidth * newHeight);
  rotated.fill(255); // Fill with white
  
  const cx = width / 2;
  const cy = height / 2;
  const ncx = newWidth / 2;
  const ncy = newHeight / 2;
  
  for (let ny = 0; ny < newHeight; ny++) {
    for (let nx = 0; nx < newWidth; nx++) {
      // Reverse rotation to find source pixel
      const dx = nx - ncx;
      const dy = ny - ncy;
      const ox = Math.round(dx * cos + dy * sin + cx);
      const oy = Math.round(-dx * sin + dy * cos + cy);
      
      if (ox >= 0 && ox < width && oy >= 0 && oy < height) {
        rotated[ny * newWidth + nx] = gray[oy * width + ox];
      }
    }
  }
  
  return { data: rotated, width: newWidth, height: newHeight };
}
