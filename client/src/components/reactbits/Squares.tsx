import { useEffect, useRef } from 'react';

/**
 * React Bits — Squares
 * Animated interactive grid canvas background with cursor-highlighted cells.
 */
export function Squares({
  direction = 'diagonal',
  speed = 0.35,
  squareSize = 44,
  borderColor = 'rgba(120, 113, 108, 0.14)',
  hoverFillColor = 'rgba(255, 77, 45, 0.16)',
  className = '',
}: {
  direction?: 'right' | 'left' | 'up' | 'down' | 'diagonal';
  speed?: number;
  squareSize?: number;
  borderColor?: string;
  hoverFillColor?: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoveredRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let offsetX = 0;
    let offsetY = 0;
    let rafId = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (mx < 0 || my < 0 || mx > rect.width || my > rect.height) {
        hoveredRef.current = null;
        return;
      }
      const startX = Math.floor(offsetX / squareSize) * squareSize;
      const startY = Math.floor(offsetY / squareSize) * squareSize;
      const col = Math.floor((mx + offsetX - startX) / squareSize);
      const row = Math.floor((my + offsetY - startY) / squareSize);
      hoveredRef.current = { x: col, y: row };
    };

    window.addEventListener('mousemove', handleMouseMove);

    const render = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const startX = Math.floor(offsetX / squareSize) * squareSize;
      const startY = Math.floor(offsetY / squareSize) * squareSize;

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1;

      for (let x = startX; x < w + squareSize; x += squareSize) {
        for (let y = startY; y < h + squareSize; y += squareSize) {
          const sx = x - (offsetX % squareSize);
          const sy = y - (offsetY % squareSize);
          const col = Math.floor((x - startX) / squareSize);
          const row = Math.floor((y - startY) / squareSize);

          if (hoveredRef.current && hoveredRef.current.x === col && hoveredRef.current.y === row) {
            ctx.fillStyle = hoverFillColor;
            ctx.fillRect(sx, sy, squareSize, squareSize);
          }
          ctx.strokeRect(sx, sy, squareSize, squareSize);
        }
      }

      if (!reducedMotion) {
        const effSpeed = Math.max(speed, 0.08);
        if (direction === 'right') offsetX = (offsetX - effSpeed + squareSize) % squareSize;
        else if (direction === 'left') offsetX = (offsetX + effSpeed + squareSize) % squareSize;
        else if (direction === 'up') offsetY = (offsetY + effSpeed + squareSize) % squareSize;
        else if (direction === 'down') offsetY = (offsetY - effSpeed + squareSize) % squareSize;
        else {
          offsetX = (offsetX - effSpeed + squareSize) % squareSize;
          offsetY = (offsetY - effSpeed + squareSize) % squareSize;
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(rafId);
    };
  }, [borderColor, direction, hoverFillColor, speed, squareSize]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      aria-hidden="true"
    />
  );
}
