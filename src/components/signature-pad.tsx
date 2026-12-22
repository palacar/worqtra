"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SignaturePad({
  onChange,
}: {
  onChange: (dataUrl: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [typed, setTyped] = useState("");

  function context() {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    return { canvas, ctx };
  }

  function paintBlank() {
    const ready = context();
    if (!ready) return;
    ready.ctx.fillStyle = "#ffffff";
    ready.ctx.fillRect(0, 0, ready.canvas.width, ready.canvas.height);
    ready.ctx.strokeStyle = "#0f172a";
    ready.ctx.lineWidth = 2.4;
    ready.ctx.lineCap = "round";
    ready.ctx.lineJoin = "round";
  }

  function emit() {
    const canvas = canvasRef.current;
    if (canvas) onChange(canvas.toDataURL("image/png"));
  }

  useEffect(() => {
    paintBlank();
    onChange("");
    // The pad starts empty; parent state is updated after the first stroke or typed name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function drawTyped(name: string) {
    paintBlank();
    const ready = context();
    if (!ready || !name.trim()) {
      onChange("");
      return;
    }
    ready.ctx.fillStyle = "#0f172a";
    ready.ctx.font = "42px 'Segoe Script', 'Brush Script MT', cursive";
    ready.ctx.fillText(name.trim(), 24, 92);
    emit();
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant={mode === "draw" ? "default" : "outline"} onClick={() => setMode("draw")}>
          Draw signature
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "type" ? "default" : "outline"}
          onClick={() => {
            setMode("type");
            drawTyped(typed);
          }}
        >
          Type signature
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setTyped("");
            paintBlank();
            onChange("");
          }}
        >
          Clear
        </Button>
      </div>
      {mode === "type" ? (
        <div>
          <Label htmlFor="typed-signature">Typed signature</Label>
          <Input
            id="typed-signature"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              drawTyped(event.target.value);
            }}
            placeholder="Type your name"
          />
        </div>
      ) : null}
      <canvas
        ref={canvasRef}
        width={640}
        height={160}
        aria-label="Signature pad"
        className="h-36 w-full touch-none rounded-lg border border-[#e2e8f0] bg-white"
        onPointerDown={(event) => {
          if (mode !== "draw") return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drawing.current = true;
          const ready = context();
          if (!ready) return;
          const start = point(event);
          ready.ctx.beginPath();
          ready.ctx.moveTo(start.x, start.y);
        }}
        onPointerMove={(event) => {
          if (!drawing.current || mode !== "draw") return;
          const ready = context();
          if (!ready) return;
          const next = point(event);
          ready.ctx.lineTo(next.x, next.y);
          ready.ctx.stroke();
        }}
        onPointerUp={() => {
          if (!drawing.current) return;
          drawing.current = false;
          emit();
        }}
      />
      <p className="text-xs text-[#64748b]">Sign with a mouse or finger, or type your name and we will place it on the quote.</p>
    </div>
  );
}
