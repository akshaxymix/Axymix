import { useState, useRef, useEffect, useCallback } from 'react';
import { MousePointer, Pen, Highlighter, Eraser, Type, Square, Undo, Redo, Trash2, X } from 'lucide-react';
import styles from './AnnotationCanvas.module.css';

const COLORS = [
  { name: 'red', value: '#f44336' },
  { name: 'blue', value: '#2196f3' },
  { name: 'green', value: '#4caf50' },
  { name: 'yellow', value: '#ffeb3b' },
  { name: 'white', value: '#ffffff' },
];

const MAX_UNDO = 30;

export default function AnnotationCanvas({ isActive, onClose, className = '', style = {} }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#f44336');
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [textInput, setTextInput] = useState(null);

  const isDrawingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const rectStartRef = useRef({ x: 0, y: 0 });
  const rectSnapshotRef = useRef(null);

  const getCtx = useCallback(() => canvasRef.current?.getContext('2d'), []);

  const saveSnapshot = useCallback(() => {
    const ctx = getCtx();
    if (!ctx || !canvasRef.current) return;
    const snap = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
    setUndoStack((prev) => {
      const next = [...prev, snap];
      return next.length > MAX_UNDO ? next.slice(next.length - MAX_UNDO) : next;
    });
    setRedoStack([]);
  }, [getCtx]);

  const getPos = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  }, []);

  const applyToolStyle = useCallback((ctx) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    if (tool === 'pen') {
      ctx.lineWidth = 2;
    } else if (tool === 'highlighter') {
      ctx.lineWidth = 12;
      ctx.globalAlpha = 0.35;
    } else if (tool === 'eraser') {
      ctx.lineWidth = 20;
      ctx.globalCompositeOperation = 'destination-out';
    } else if (tool === 'rect') {
      ctx.lineWidth = 2;
    }
  }, [tool, color]);

  const handlePointerDown = useCallback((e) => {
    if (tool === 'select') return;
    const pos = getPos(e);

    if (tool === 'text') {
      setTextInput({ x: pos.x, y: pos.y });
      return;
    }

    saveSnapshot();
    isDrawingRef.current = true;
    lastPosRef.current = pos;

    if (tool === 'rect') {
      rectStartRef.current = pos;
      const ctx = getCtx();
      if (ctx && canvasRef.current) {
        rectSnapshotRef.current = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      return;
    }

    const ctx = getCtx();
    if (!ctx) return;
    applyToolStyle(ctx);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  }, [tool, getPos, getCtx, applyToolStyle, saveSnapshot]);

  const handlePointerMove = useCallback((e) => {
    if (!isDrawingRef.current) return;
    const pos = getPos(e);
    const ctx = getCtx();
    if (!ctx) return;

    if (tool === 'rect') {
      if (rectSnapshotRef.current) {
        ctx.putImageData(rectSnapshotRef.current, 0, 0);
      }
      applyToolStyle(ctx);
      ctx.strokeRect(
        rectStartRef.current.x,
        rectStartRef.current.y,
        pos.x - rectStartRef.current.x,
        pos.y - rectStartRef.current.y
      );
      return;
    }

    applyToolStyle(ctx);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPosRef.current = pos;
  }, [tool, getPos, getCtx, applyToolStyle]);

  const handlePointerUp = useCallback(() => {
    isDrawingRef.current = false;
    rectSnapshotRef.current = null;
    const ctx = getCtx();
    if (ctx) {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }, [getCtx]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const snap = next.pop();
      const ctx = getCtx();
      if (!ctx || !canvasRef.current) return prev;
      const current = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
      setRedoStack((r) => [...r, current]);
      if (next.length > 0) {
        ctx.putImageData(next[next.length - 1], 0, 0);
      } else {
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      return next.slice(0, -1);
    });
  }, [getCtx]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const snap = next.pop();
      const ctx = getCtx();
      if (ctx && snap) {
        const current = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
        setUndoStack((u) => [...u, current]);
        ctx.putImageData(snap, 0, 0);
      }
      return next;
    });
  }, [getCtx]);

  const handleClear = useCallback(() => {
    const ctx = getCtx();
    if (!ctx || !canvasRef.current) return;
    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    setUndoStack([]);
    setRedoStack([]);
  }, [getCtx]);

  const commitText = useCallback((text) => {
    if (!text) return;
    const ctx = getCtx();
    if (!ctx || !textInput) return;
    ctx.font = '16px sans-serif';
    ctx.fillStyle = color;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillText(text, textInput.x, textInput.y);
    setTextInput(null);
  }, [getCtx, color, textInput]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ro = new ResizeObserver(() => {
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
    });
    ro.observe(container);
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;

    return () => ro.disconnect();
  }, [isActive]);

  if (!isActive) return null;

  return (
    <div
      ref={containerRef}
      className={[styles.container, className].filter(Boolean).join(' ')}
      style={style}
    >
      <div className={styles.toolbar}>
        {[
          { id: 'select', icon: <MousePointer size={15} /> },
          { id: 'pen', icon: <Pen size={15} /> },
          { id: 'highlighter', icon: <Highlighter size={15} /> },
          { id: 'eraser', icon: <Eraser size={15} /> },
          { id: 'text', icon: <Type size={15} /> },
          { id: 'rect', icon: <Square size={15} /> },
        ].map(({ id, icon }) => (
          <button
            key={id}
            className={[styles.toolBtn, tool === id ? styles.toolBtnActive : ''].join(' ')}
            onClick={() => setTool(id)}
            title={id}
          >
            {icon}
          </button>
        ))}

        <div className={styles.divider} />

        {COLORS.map((c) => (
          <button
            key={c.name}
            className={[styles.colorBtn, color === c.value ? styles.colorBtnActive : ''].join(' ')}
            style={{ background: c.value }}
            onClick={() => setColor(c.value)}
            title={c.name}
          />
        ))}

        <div className={styles.divider} />

        <button
          className={styles.toolBtn}
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          title="Undo"
        >
          <Undo size={15} />
        </button>
        <button
          className={styles.toolBtn}
          onClick={handleRedo}
          disabled={redoStack.length === 0}
          title="Redo"
        >
          <Redo size={15} />
        </button>
        <button className={styles.toolBtn} onClick={handleClear} title="Clear all">
          <Trash2 size={15} />
        </button>

        <div className={styles.divider} />

        <button className={styles.toolBtn} onClick={onClose} title="Close annotations">
          <X size={15} />
        </button>
      </div>

      <canvas
        ref={canvasRef}
        className={styles.canvas}
        style={{ cursor: tool === 'select' ? 'default' : tool === 'text' ? 'text' : tool === 'eraser' ? 'cell' : 'crosshair' }}
        onMouseDown={handlePointerDown}
        onMouseMove={handlePointerMove}
        onMouseUp={handlePointerUp}
        onMouseLeave={handlePointerUp}
        onTouchStart={handlePointerDown}
        onTouchMove={handlePointerMove}
        onTouchEnd={handlePointerUp}
      />

      {textInput && (
        <input
          autoFocus
          className={styles.textInput}
          style={{
            left: textInput.x,
            top: textInput.y - 16,
          }}
          onBlur={(e) => commitText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitText(e.target.value);
            if (e.key === 'Escape') setTextInput(null);
          }}
        />
      )}
    </div>
  );
}
