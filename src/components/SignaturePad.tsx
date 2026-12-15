import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

export interface SignaturePadHandle {
  clear: () => void;
}

interface SignaturePadProps {
  onChange: (dataUrl: string) => void;
  className?: string;
}

export const SignaturePad = forwardRef<SignaturePadHandle, SignaturePadProps>(
  function SignaturePad({ onChange, className }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawing = useRef(false);
    const last = useRef<{ x: number; y: number } | null>(null);
    const ink = useRef(false);

    function configure(): CanvasRenderingContext2D | null {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#17251F";
      ctx.fillStyle = "#17251F";
      return ctx;
    }

    useEffect(() => {
      configure();
      const handleResize = () => {
        if (!ink.current) configure();
      };
      window.addEventListener("resize", handleResize);
      return () => window.removeEventListener("resize", handleResize);
    }, []);

    useImperativeHandle(ref, () => ({
      clear() {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (canvas && ctx) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.restore();
        }
        ink.current = false;
        drawing.current = false;
        last.current = null;
        onChange("");
      },
    }));

    function point(event: ReactPointerEvent<HTMLCanvasElement>) {
      const rect = event.currentTarget.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function handleDown(event: ReactPointerEvent<HTMLCanvasElement>) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Some browsers do not support pointer capture here.
      }
      const ctx = configure();
      if (!ctx) return;
      const p = point(event);
      drawing.current = true;
      last.current = p;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    function handleMove(event: ReactPointerEvent<HTMLCanvasElement>) {
      if (!drawing.current || !last.current) return;
      event.preventDefault();
      const ctx = configure();
      if (!ctx) return;
      const p = point(event);
      ctx.beginPath();
      ctx.moveTo(last.current.x, last.current.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last.current = p;
      ink.current = true;
    }

    function handleUp(event: ReactPointerEvent<HTMLCanvasElement>) {
      if (!drawing.current) return;
      drawing.current = false;
      last.current = null;
      if (ink.current) {
        onChange(event.currentTarget.toDataURL("image/png"));
      }
    }

    return (
      <div className={`sig-pad-wrap ${className ?? ""}`}>
        <canvas
          ref={canvasRef}
          className="sig-pad-canvas"
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          aria-label="Signature drawing pad"
        />
        <span className="sig-pad-baseline" aria-hidden="true" />
        <span className="sig-pad-hint" aria-hidden="true">
          Draw your signature above
        </span>
      </div>
    );
  },
);
