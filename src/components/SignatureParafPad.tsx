import React, { useRef, useEffect, useState } from 'react';
import { Eraser, PenTool, Sparkles } from 'lucide-react';

interface SignatureParafPadProps {
  value?: string;
  onChange: (dataUrl: string) => void;
  signerName?: string;
  label?: string;
  height?: number;
}

export function generateQuickInitialParaf(fullName: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 220;
  canvas.height = 90;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0] || 'DR').slice(0, 2).toUpperCase();

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(110, 48);
  ctx.rotate(-0.12);

  // Handwritten flourish stroke
  ctx.strokeStyle = '#0B2545';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.font = 'italic 700 34px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#0B2545';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, 0, -4);

  ctx.beginPath();
  ctx.moveTo(-48, 16);
  ctx.quadraticCurveTo(0, 6, 52, 13);
  ctx.quadraticCurveTo(22, 22, -24, 21);
  ctx.stroke();

  ctx.restore();
  return canvas.toDataURL('image/png');
}

export const SignatureParafPad: React.FC<SignatureParafPadProps> = ({
  value,
  onChange,
  signerName = 'Driver',
  label = 'Tanda Tangan / Paraf',
  height = 100,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(Boolean(value));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (value && value.startsWith('data:image/')) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value;
      setHasStroke(true);
    } else {
      setHasStroke(false);
    }
  }, [value]);

  const getCoords = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    if ('touches' in e) {
      const t = e.touches[0] || e.changedTouches[0];
      return {
        x: (t.clientX - rect.left) * scaleX,
        y: (t.clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const { x, y } = getCoords(e);
    ctx.strokeStyle = '#0B2545';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const moveDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawing) return;
    if ('touches' in e) {
      e.preventDefault();
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const endDraw = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange(canvas.toDataURL('image/png'));
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    onChange('');
  };

  const handleQuickParaf = () => {
    const generated = generateQuickInitialParaf(signerName);
    setHasStroke(true);
    onChange(generated);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#0B2545] flex items-center gap-1.5">
          <PenTool className="w-3.5 h-3.5 text-blue-600" />
          <span>{label}</span>
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleQuickParaf}
            className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[11px] font-semibold text-[#0B2545] transition-colors cursor-pointer inline-flex items-center gap-1"
            title="Buat paraf inisial cepat otomatis"
          >
            <Sparkles className="w-3 h-3 text-blue-600" />
            <span>Paraf Cepat</span>
          </button>
          {hasStroke && (
            <button
              type="button"
              onClick={handleClear}
              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-[11px] font-semibold text-slate-600 hover:text-rose-700 transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <Eraser className="w-3 h-3" />
              <span>Hapus</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative rounded-xl border border-slate-300 bg-white overflow-hidden">
        <canvas
          ref={canvasRef}
          width={260}
          height={105}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={moveDraw}
          onTouchEnd={endDraw}
          className="w-full touch-none cursor-crosshair block bg-white"
          style={{ height: `${height}px` }}
        />
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-slate-400 select-none">
            Goreskan paraf di sini dengan jari / mouse
          </div>
        )}
      </div>
    </div>
  );
};
