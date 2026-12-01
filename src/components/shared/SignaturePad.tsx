"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Point = { x: number; y: number };

interface SignaturePadProps {
  /** Called with a PNG data URL after each stroke, or null when cleared. */
  onChange: (dataUrl: string | null) => void;
  label?: string;
  invalid?: boolean;
}

/**
 * Sign with a finger, stylus or mouse. Strokes are kept in CSS pixels so the
 * signature survives the pad being resized (e.g. rotating a phone).
 */
export function SignaturePad({ onChange, label = "Signature", invalid }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Point[][]>([]);
  const drawingRef = useRef(false);
  const [isEmpty, setIsEmpty] = useState(true);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1a1a1a";
    for (const stroke of strokesRef.current) {
      if (stroke.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      if (stroke.length === 1) ctx.lineTo(stroke[0].x + 0.1, stroke[0].y + 0.1);
      for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i].x, stroke[i].y);
      ctx.stroke();
    }
  }, []);

  // Match the canvas's backing store to its displayed size.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      redraw();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [redraw]);

  function pointFor(e: React.PointerEvent<HTMLCanvasElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    strokesRef.current.push([pointFor(e)]);
    redraw();
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    e.preventDefault();
    strokesRef.current[strokesRef.current.length - 1].push(pointFor(e));
    redraw();
  }

  function handlePointerUp() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setIsEmpty(false);
    onChange(canvasRef.current?.toDataURL("image/png") ?? null);
  }

  function clear() {
    strokesRef.current = [];
    redraw();
    setIsEmpty(true);
    onChange(null);
  }

  return (
    <div>
      <div
        className="relative rounded-xl bg-white"
        style={{ border: `1.5px ${isEmpty ? "dashed" : "solid"} ${invalid ? "#c0392b" : "rgba(0,0,0,0.2)"}` }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={isEmpty ? `${label}: empty. Draw your signature here.` : `${label}: signed.`}
          className="block w-full h-44 sm:h-48 cursor-crosshair rounded-xl"
          style={{ touchAction: "none" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
        {/* Signing line */}
        <div className="pointer-events-none absolute left-5 right-5 bottom-10 flex items-end gap-2" aria-hidden="true">
          <span className="text-lg leading-none" style={{ color: "#bbb" }}>×</span>
          <span className="flex-1" style={{ borderBottom: "1px solid #ddd" }} />
        </div>
        {isEmpty && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 -mt-3 text-center text-sm" style={{ color: "#aaa" }}>
            Sign here with your finger or mouse
          </p>
        )}
      </div>
      <div className="flex justify-end mt-1.5">
        <button
          type="button"
          onClick={clear}
          disabled={isEmpty}
          className="text-xs font-semibold px-2 py-1.5 rounded disabled:opacity-40"
          style={{ color: "#114E3B" }}
        >
          Clear signature
        </button>
      </div>
    </div>
  );
}
