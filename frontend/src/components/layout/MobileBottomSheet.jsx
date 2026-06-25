import { useState } from 'react';
import { motion } from 'framer-motion';

const SHEET_HEIGHTS = {
  collapsed: 96,
  half: 0.55,
  full: 0.92,
};

export default function MobileBottomSheet({ children, isMapFullscreen, onToggleMapFullscreen, headerContent }) {
  const [snapPoint, setSnapPoint] = useState('half');

  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
  const heightPx =
    snapPoint === 'collapsed'
      ? SHEET_HEIGHTS.collapsed
      : Math.round(viewportHeight * SHEET_HEIGHTS[snapPoint]);

  function handleDragEnd(event, info) {
    const draggedUpFast = info.velocity.y < -400;
    const draggedDownFast = info.velocity.y > 400;

    if (draggedUpFast) {
      setSnapPoint(snapPoint === 'collapsed' ? 'half' : 'full');
      return;
    }
    if (draggedDownFast) {
      setSnapPoint(snapPoint === 'full' ? 'half' : 'collapsed');
      return;
    }

    if (info.offset.y < -60) {
      setSnapPoint(snapPoint === 'collapsed' ? 'half' : 'full');
    } else if (info.offset.y > 60) {
      setSnapPoint(snapPoint === 'full' ? 'half' : 'collapsed');
    }
  }

  if (isMapFullscreen) {
    return (
      <button
        onClick={onToggleMapFullscreen}
        className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-full bg-primary-900 px-5 py-3 text-sm font-semibold text-white shadow-popover lg:hidden"
      >
        Show list
      </button>
    );
  }

  return (
    <motion.div
      className="fixed bottom-0 left-0 right-0 z-30 rounded-t-2xl bg-white shadow-popover lg:hidden"
      style={{ height: heightPx }}
      animate={{ height: heightPx }}
      transition={{ type: 'spring', damping: 30, stiffness: 300 }}
    >
      <motion.div
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.15}
        onDragEnd={handleDragEnd}
        className="flex cursor-grab touch-none flex-col items-center pb-1 pt-2.5 active:cursor-grabbing"
      >
        <div className="h-1.5 w-10 rounded-full bg-primary-200" />
      </motion.div>

      <div className="flex items-center justify-between gap-2 px-4 pb-2">
        <div className="min-w-0 flex-1">{headerContent}</div>
        <button
          onClick={onToggleMapFullscreen}
          className="shrink-0 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700"
        >
          Map
        </button>
      </div>

      <div className="overflow-y-auto px-4 pb-6" style={{ height: heightPx - 76 }}>
        {children}
      </div>
    </motion.div>
  );
}
