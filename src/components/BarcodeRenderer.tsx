import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';

interface BarcodeRendererProps {
  value: string;
  format?: 'CODE128' | 'QR';
  width?: number;
  height?: number;
  displayValue?: boolean;
  className?: string;
}

export const BarcodeRenderer: React.FC<BarcodeRendererProps> = ({
  value,
  format = 'CODE128',
  width = 1.8,
  height = 48,
  displayValue = true,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (!value) return;

    if (format === 'CODE128') {
      if (svgRef.current) {
        try {
          JsBarcode(svgRef.current, value, {
            format: 'CODE128',
            width: width,
            height: height,
            displayValue: displayValue,
            font: 'monospace',
            fontSize: 12,
            textMargin: 2,
            margin: 4,
            background: 'transparent',
            lineColor: '#0f172a',
          });
        } catch (err: unknown) {
          setError((err as Error).message || 'Gagal membuat barcode');
        }
      }
    } else if (format === 'QR') {
      if (canvasRef.current) {
        QRCode.toCanvas(
          canvasRef.current,
          value,
          {
            width: height * 2 || 96,
            margin: 1,
            color: {
              dark: '#0f172a',
              light: '#ffffff',
            },
          },
          (err) => {
            if (err) setError(err.message);
          }
        );
      }
    }
  }, [value, format, width, height, displayValue]);

  if (error) {
    return (
      <div className={`text-xs text-rose-500 font-mono p-1 border border-rose-200 rounded ${className}`}>
        {value}
      </div>
    );
  }

  if (format === 'QR') {
    return (
      <div className={`inline-flex flex-col items-center ${className}`}>
        <canvas ref={canvasRef} className="rounded-md border border-slate-200" />
        {displayValue && (
          <span className="text-[10px] font-mono text-slate-600 mt-0.5">{value}</span>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex justify-center ${className}`}>
      <svg ref={svgRef} className="max-w-full h-auto" />
    </div>
  );
};

interface PrintableProductLabelProps {
  sku: string;
  name: string;
  category: string;
  unit: string;
  rackLocation: string;
}

export const PrintableProductLabel: React.FC<PrintableProductLabelProps> = ({
  sku,
  name,
  category,
  unit,
  rackLocation,
}) => {
  return (
    <div className="w-72 bg-white border-2 border-slate-900 rounded-lg p-3 text-slate-900 shadow-sm flex flex-col justify-between print:w-72 print:m-1">
      {/* Header Kop */}
      <div className="flex items-center justify-between border-b border-slate-900 pb-1.5 mb-2">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-[#0B2545]">
            PT SEIKOU SEAT COVER
          </div>
          <div className="text-[8px] text-slate-500 font-semibold tracking-tight">
            SISTEM INVENTARIS & LOGISTIK OTOMATIS
          </div>
        </div>
        <div className="text-right">
          <span className="inline-block px-1.5 py-0.5 bg-slate-900 text-white text-[9px] font-bold rounded">
            {rackLocation || 'GUDANG'}
          </span>
        </div>
      </div>

      {/* Item Info */}
      <div className="mb-2">
        <h4 className="text-xs font-bold leading-tight line-clamp-2 text-slate-900 mb-0.5">
          {name}
        </h4>
        <div className="flex justify-between items-center text-[10px] text-slate-600 font-medium">
          <span>Kategori: {category}</span>
          <span>Satuan: <strong className="text-slate-900">{unit}</strong></span>
        </div>
      </div>

      {/* Barcode & SKU */}
      <div className="bg-slate-50 border border-slate-200 rounded p-1.5 flex flex-col items-center justify-center">
        <BarcodeRenderer value={sku} width={1.6} height={36} displayValue={true} />
      </div>

      <div className="flex justify-between items-center text-[8px] text-slate-400 mt-1.5 pt-1 border-t border-slate-200">
        <span>Scan via Camera / Laser Scanner</span>
        <span className="font-mono">#SEIKOU-INV</span>
      </div>
    </div>
  );
};
