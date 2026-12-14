import { useMemo } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
}

/**
 * Pure React SVG QR renderer built from `QRCode.create` module matrix
 * (avoids data: image URIs and raw HTML injection under strict CSP).
 */
export function QrCodeSvg({ value, size = 168, label = 'Authenticator QR Code' }: QrCodeSvgProps) {
  const { modules, count } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const cells: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (qr.modules.get(y, x)) {
          cells.push({ x, y });
        }
      }
    }
    return { modules: cells, count: n };
  }, [value]);

  const quietZone = 2;
  const viewSize = count + quietZone * 2;

  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      className="rounded-lg border border-border bg-white p-1.5 shadow-2xs shrink-0"
      shapeRendering="crispEdges"
    >
      <rect width={viewSize} height={viewSize} fill="#ffffff" />
      {modules.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x + quietZone}
          y={cell.y + quietZone}
          width={1}
          height={1}
          fill="#0f172a"
        />
      ))}
    </svg>
  );
}
