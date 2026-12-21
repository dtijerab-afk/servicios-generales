import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export interface SignaturePadHandle {
  clear: () => void;
  load: (src: string) => Promise<void>;
  isSigned: () => boolean;
  toDataURL: () => string;
}

interface SignaturePadProps {
  label: string;
  topSpacing?: boolean;
  onChange?: () => void;
}

export const SignaturePad = forwardRef<SignaturePadHandle, SignaturePadProps>(
  function SignaturePad({ label, topSpacing = false, onChange }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const drawingRef = useRef(false);
    const signedRef = useRef(false);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const resizeCanvas = () => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const dpr = window.devicePixelRatio || 1;
        const prevData = signedRef.current ? canvas.toDataURL() : null;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#1E1A1A";
        if (prevData) {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, 0, 0, rect.width, rect.height);
          };
          img.src = prevData;
        }
      };

      resizeCanvas();
      window.addEventListener("resize", resizeCanvas);
      return () => window.removeEventListener("resize", resizeCanvas);
    }, []);

    useImperativeHandle(ref, () => ({
      clear() {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        signedRef.current = false;
        onChange?.();
      },
      load(src: string) {
        return new Promise<void>((resolve) => {
          const canvas = canvasRef.current;
          if (!canvas || !src) {
            resolve();
            return;
          }
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve();
            return;
          }
          const img = new Image();
          img.onload = () => {
            const rect = canvas.getBoundingClientRect();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, rect.width, rect.height);
            signedRef.current = true;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = src;
        });
      },
      isSigned() {
        return signedRef.current;
      },
      toDataURL() {
        const canvas = canvasRef.current;
        return canvas ? canvas.toDataURL("image/png") : "";
      },
    }));

    const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top] as const;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawingRef.current = true;
      canvas.setPointerCapture(e.pointerId);
      const [x, y] = getPoint(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const [x, y] = getPoint(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      signedRef.current = true;
    };

    const handlePointerUp = () => {
      if (!drawingRef.current) return;
      drawingRef.current = false;
      onChange?.();
    };

    const handleClear = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      signedRef.current = false;
      onChange?.();
    };

    return (
      <div className={topSpacing ? "mt-4" : ""}>
        <label className="block text-[12px] text-[#6B6363] mt-2 mb-[3px]">
          {label}
        </label>
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block w-full h-[120px] border border-[#DCE2EC] rounded-lg bg-white touch-none cursor-crosshair"
        />
        <div className="flex justify-between items-center mt-1.5">
          <span className="text-[12px] text-[#6B6363]">Firma con el dedo</span>
          <button
            type="button"
            onClick={handleClear}
            className="text-[14px] text-[#D71920] underline bg-transparent border-0 cursor-pointer p-0"
          >
            Borrar firma
          </button>
        </div>
      </div>
    );
  }
);
