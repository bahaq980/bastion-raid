import React, { useEffect, useRef } from 'react';
import { renderBoard, type RenderState } from '../game/renderer';
import { GRID_SIZE } from '../game/types';

interface GameCanvasProps {
  getRenderState: (timeSec: number) => RenderState;
  onCellClick: (x: number, y: number) => void;
  onCellHover: (cell: { x: number; y: number } | null) => void;
  onCellPointerDown?: (x: number, y: number) => void;
  onCellDragMove?: (x: number, y: number) => void;
  onCellPointerUp?: (dragged: boolean) => void;
  onGridPointerDown?: (gx: number, gy: number, cellX: number, cellY: number) => void;
  onGridPointerMove?: (gx: number, gy: number, cellX: number, cellY: number, isDragging: boolean) => void;
  onGridPointerUp?: (gx: number, gy: number, cellX: number, cellY: number, dragged: boolean) => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = React.memo(({
  getRenderState,
  onCellClick,
  onCellHover,
  onCellPointerDown,
  onCellDragMove,
  onCellPointerUp,
  onGridPointerDown,
  onGridPointerMove,
  onGridPointerUp,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerDownCellRef = useRef<{ x: number; y: number } | null>(null);
  const pointerDownClientRef = useRef<{ x: number; y: number } | null>(null);
  const lastCellRef = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    const loop = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          renderBoard(ctx, rect.width, rect.height, getRenderState(now / 1000));
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [getRenderState]);

  const mapPointerToGrid = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { gx: number; gy: number; x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cellSize = Math.min(rect.width, rect.height) / GRID_SIZE;
    const offsetX = (rect.width - cellSize * GRID_SIZE) / 2;
    const offsetY = (rect.height - cellSize * GRID_SIZE) / 2;
    const rawX = (e.clientX - rect.left - offsetX) / cellSize;
    const rawY = (e.clientY - rect.top - offsetY) / cellSize;
    const cx = Math.floor(rawX);
    const cy = Math.floor(rawY);
    if (cx < 0 || cx >= GRID_SIZE || cy < 0 || cy >= GRID_SIZE) {
      return null;
    }
    return { gx: rawX, gy: rawY, x: cx, y: cy };
  };

  const mapPointerToGridClamped = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { gx: number; gy: number; x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cellSize = Math.min(rect.width, rect.height) / GRID_SIZE;
    const offsetX = (rect.width - cellSize * GRID_SIZE) / 2;
    const offsetY = (rect.height - cellSize * GRID_SIZE) / 2;
    const gx = Math.max(0, Math.min(GRID_SIZE, (e.clientX - rect.left - offsetX) / cellSize));
    const gy = Math.max(0, Math.min(GRID_SIZE, (e.clientY - rect.top - offsetY) / cellSize));
    const x = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(gx)));
    const y = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(gy)));
    return { gx, gy, x, y };
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const pos = mapPointerToGrid(e);
        if (!pos) return;
        pointerDownCellRef.current = { x: pos.x, y: pos.y };
        pointerDownClientRef.current = { x: e.clientX, y: e.clientY };
        lastCellRef.current = { x: pos.x, y: pos.y };
        didDragRef.current = false;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        if (onGridPointerDown) onGridPointerDown(pos.gx, pos.gy, pos.x, pos.y);
        if (onCellPointerDown) onCellPointerDown(pos.x, pos.y);
        else if (!onGridPointerDown) onCellClick(pos.x, pos.y);
      }}
      onPointerMove={(e) => {
        const hoverPos = mapPointerToGrid(e);
        onCellHover(hoverPos ? { x: hoverPos.x, y: hoverPos.y } : null);
        if (pointerDownCellRef.current && pointerDownClientRef.current) {
          const clamped = mapPointerToGridClamped(e);
          if (!clamped) return;
          const distPx = Math.hypot(
            e.clientX - pointerDownClientRef.current.x,
            e.clientY - pointerDownClientRef.current.y
          );
          if (distPx >= 8) {
            didDragRef.current = true;
          }
          onGridPointerMove?.(clamped.gx, clamped.gy, clamped.x, clamped.y, didDragRef.current);

          const prev = lastCellRef.current;
          if (!prev || prev.x !== clamped.x || prev.y !== clamped.y) {
            lastCellRef.current = { x: clamped.x, y: clamped.y };
            onCellDragMove?.(clamped.x, clamped.y);
          }
        }
      }}
      onPointerUp={(e) => {
        if (pointerDownCellRef.current) {
          const clamped = mapPointerToGridClamped(e) ?? {
            gx: pointerDownCellRef.current.x + 0.5,
            gy: pointerDownCellRef.current.y + 0.5,
            x: pointerDownCellRef.current.x,
            y: pointerDownCellRef.current.y,
          };
          const dragged = didDragRef.current;
          pointerDownCellRef.current = null;
          pointerDownClientRef.current = null;
          lastCellRef.current = null;
          didDragRef.current = false;
          e.currentTarget.releasePointerCapture?.(e.pointerId);
          onGridPointerUp?.(clamped.gx, clamped.gy, clamped.x, clamped.y, dragged);
          onCellPointerUp?.(dragged);
        }
      }}
      onPointerCancel={() => {
        pointerDownCellRef.current = null;
        pointerDownClientRef.current = null;
        lastCellRef.current = null;
        didDragRef.current = false;
        onGridPointerUp?.(0, 0, 0, 0, false);
        onCellPointerUp?.(false);
      }}
      onPointerLeave={() => {
        onCellHover(null);
      }}
      className="h-full w-full cursor-crosshair touch-none select-none rounded-xl border border-slate-800 bg-[#0b0f17]"
    />
  );
});
