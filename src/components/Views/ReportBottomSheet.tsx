import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertCircle } from 'lucide-react';
import { CityPreset } from '../../types';
import { ReportView } from './ReportView';
import { ModuleStatusGuard } from '../ModuleStatusGuard';

interface ReportBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCity: CityPreset;
  onReportSuccess: () => void;
  initialDescription?: string;
}

export const ReportBottomSheet: React.FC<ReportBottomSheetProps> = ({
  isOpen,
  onClose,
  selectedCity,
  onReportSuccess,
  initialDescription,
}) => {
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchCurrent, setTouchCurrent] = useState<number | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('afrisos:report-modal-toggle', { detail: { isOpen } }));
    }
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos:report-modal-toggle', { detail: { isOpen: false } }));
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.touches[0].clientY);
    setTouchCurrent(e.touches[0].clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const currentY = e.touches[0].clientY;
    if (currentY > touchStart) {
      setTouchCurrent(currentY);
    }
  };

  const handleTouchEnd = () => {
    if (touchStart !== null && touchCurrent !== null) {
      const deltaY = touchCurrent - touchStart;
      if (deltaY > 100) {
        onClose();
      }
    }
    setTouchStart(null);
    setTouchCurrent(null);
  };

  const dragOffset = touchStart && touchCurrent ? Math.max(0, touchCurrent - touchStart) : 0;

  const content = (
    <div 
      data-desktop-overlay="true"
      data-testid="report-bottom-sheet-overlay"
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/80 light:bg-black/45 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div 
        ref={sheetRef}
        data-testid="report-bottom-sheet-panel"
        className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border-t sm:border border-[#D4AF37]/30 light:border-[#D4AF37]/40 rounded-t-3xl sm:rounded-3xl shadow-2xl relative max-h-[90vh] flex flex-col font-sans overflow-hidden transition-transform duration-75"
        style={{
          transform: dragOffset > 0 ? `translateY(${dragOffset}px)` : undefined,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Android Drag Handle & Top Bar */}
        <div 
          className="pt-2 pb-2 px-4 cursor-grab active:cursor-grabbing select-none border-b border-white/10 light:border-[#E5E0D5]"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="w-12 h-1.5 bg-gray-600/70 light:bg-[#D5CEBF] rounded-full mx-auto mb-2" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] animate-pulse" />
              <h2 className="text-sm font-bold text-[#171513] dark:text-white uppercase tracking-wider font-serif">
                Signaler un incident
              </h2>
            </div>
            <button 
              onClick={onClose} 
              aria-label="Fermer le formulaire de signalement"
              className="w-8 h-8 rounded-full bg-white/5 light:bg-[#F7F4EC] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Form Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 safe-pb">
          <ModuleStatusGuard moduleId="report" onBack={onClose} onGoHome={onClose}>
            <ReportView 
              selectedCity={selectedCity}
              initialDescription={initialDescription}
              onReportSuccess={() => {
                onReportSuccess();
                onClose();
              }}
              onClose={onClose}
            />
          </ModuleStatusGuard>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(content, document.body);
  }

  return content;
};

