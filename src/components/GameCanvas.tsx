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
}

export const GameCanvas: React.FC<GameCanvasProps> = React.memo(({
  getRenderState,
  onCellClick,
  onCellHover,
  onCellPointerDown,
  onCellDragMove,
  onCellPointerUp,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerDownCellRef = useRef<{ x: number; y: number } | null>(null);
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

  const mapPointerToCell = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cellSize = Math.min(rect.width, rect.height) / GRID_SIZE;
    const offsetX = (rect.width - cellSize * GRID_SIZE) / 2;
    const offsetY = (rect.height - cellSize * GRID_SIZE) / 2;
    const gx = Math.floor((e.clientX - rect.left - offsetX) / cellSize);
    const gy = Math.floor((e.clientY - rect.top - offsetY) / cellSize);
    if (gx < 0 || gx >= GRID_SIZE || gy < 0 || gy >= GRID_SIZE) return null;
    return { x: gx, y: gy };
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        const cell = mapPointerToCell(e);
        if (!cell) return;
        pointerDownCellRef.current = cell;
        lastCellRef.current = cell;
        didDragRef.current = false;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        if (onCellPointerDown) onCellPointerDown(cell.x, cell.y);
        else onCellClick(cell.x, cell.y);
      }}
      onPointerMove={(e) => {
        const cell = mapPointerToCell(e);
        onCellHover(cell);
        if (pointerDownCellRef.current && cell) {
          const prev = lastCellRef.current;
          if (!prev || prev.x !== cell.x || prev.y !== cell.y) {
            lastCellRef.current = cell;
            if (cell.x !== pointerDownCellRef.current.x || cell.y !== pointerDownCellRef.current.y) {
              didDragRef.current = true;
            }
            onCellDragMove?.(cell.x, cell.y);
          }
        }
      }}
      onPointerUp={(e) => {
        if (pointerDownCellRef.current) {
          const dragged = didDragRef.current;
          pointerDownCellRef.current = null;
          lastCellRef.current = null;
          didDragRef.current = false;
          e.currentTarget.releasePointerCapture?.(e.pointerId);
          onCellPointerUp?.(dragged);
        }
      }}
      onPointerCancel={() => {
        pointerDownCellRef.current = null;
        lastCellRef.current = null;
        didDragRef.current = false;
        onCellPointerUp?.(false);
      }}
      onPointerLeave={() => {
        onCellHover(null);
      }}
      className="h-full w-full cursor-crosshair touch-none select-none rounded-xl border border-slate-800 bg-[#0b0f17]"
    />
  );
});
