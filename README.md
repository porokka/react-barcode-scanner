# @porokka/react-barcode-scanner

Zero-dependency barcode & QR code scanner for React and Next.js. Pure TypeScript implementation with camera access via React hooks.

**No native modules. No WASM. No external libraries.** Just TypeScript.

## Supported Formats

| Format | Type | Status |
|--------|------|--------|
| EAN-13 | 1D Barcode | ✅ |
| UPC-A | 1D Barcode | ✅ |
| Code 128 | 1D Barcode | ✅ |
| QR Code | 2D Code | ✅ |

## Installation

```bash
# Copy src/ into your project
cp -r src/scanner lib/scanner

# Or clone this repo
git clone https://github.com/porokka/react-barcode-scanner.git
```

## Quick Start

### BarcodeScanner Component

```tsx
import { BarcodeScanner } from '@/lib/scanner'

export default function ScanPage() {
  return (
    <BarcodeScanner
      formats={['ean_13', 'qr_code']}
      onScan={(result) => {
        console.log(`Scanned: ${result.data} (${result.format})`)
      }}
      onError={(error) => console.error(error)}
    />
  )
}
```

### useScanner Hook

```tsx
import { useScanner } from '@/lib/scanner'

export default function CustomScanner() {
  const { startScanning, stopScanning, lastResult, isScanning } = useScanner({
    formats: ['ean_13', 'upc_a', 'code_128'],
    scanInterval: 200,
    facingMode: 'environment',
  })

  return (
    <div>
      <video ref={videoRef} />
      <button onClick={isScanning ? stopScanning : startScanning}>
        {isScanning ? 'Stop' : 'Scan'}
      </button>
      {lastResult && <p>Result: {lastResult.data}</p>}
    </div>
  )
}
```

### useCamera Hook

```tsx
import { useCamera } from '@/lib/scanner'

export default function CameraView() {
  const { videoRef, isReady, error, start, stop } = useCamera({
    facingMode: 'environment',
    resolution: 'hd',
  })

  return <video ref={videoRef} autoPlay playsInline />
}
```

### Individual Decoders

```tsx
import { decodeEAN13, decodeQRCode, decodeCode128, decodeUPCA } from '@/lib/scanner'

// Decode from image data
const imageData = ctx.getImageData(0, 0, width, height)
const result = decodeEAN13(imageData)

if (result.success) {
  console.log(`EAN-13: ${result.data}`)
}
```

## Architecture

```
src/
├── index.ts              # Public API exports
├── types.ts              # TypeScript types (ScanResult, ScannerConfig, etc.)
├── components/
│   └── BarcodeScanner.tsx # Ready-to-use React component
├── decoders/
│   ├── ean13.ts           # EAN-13 barcode decoder
│   ├── upca.ts            # UPC-A barcode decoder
│   ├── code128.ts         # Code 128 barcode decoder
│   └── qrcode.ts          # QR Code decoder
├── hooks/
│   ├── useScanner.ts      # Main scanning hook
│   └── useCamera.ts       # Camera access hook
└── utils/
    └── imageProcessing.ts # Image manipulation utilities
```

## Features

- **Pure TypeScript** — no native dependencies, no WASM, no external libraries
- **React hooks** — `useScanner` and `useCamera` for flexible integration
- **Ready-to-use component** — `BarcodeScanner` component for quick setup
- **Multiple formats** — EAN-13, UPC-A, Code 128, QR Code
- **Camera control** — front/back camera, torch, resolution selection
- **Scan region** — limit scanning to a specific area of the camera frame
- **Confidence scoring** — each decode result includes a confidence score
- **TypeScript types** — full type definitions for all APIs

## Requirements

- React 18+
- Browser with `getUserMedia` support (all modern browsers)
- HTTPS (required for camera access in production)

## Used In Production

This scanner library powers the inventory management system in [Caskra](https://www.caskra.com) — a craft beverage production management platform by [Poro-IT](https://www.poro-it.com).

## License

MIT — [Poro-IT OÜ](https://www.poro-it.com)
