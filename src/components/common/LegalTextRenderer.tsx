import React from 'react';
import { AppContactSettings } from '../../services/contactConfigService';

interface LegalTextRendererProps {
  content: string;
  contactSettings?: AppContactSettings | null;
  className?: string;
}

export const LegalTextRenderer: React.FC<LegalTextRendererProps> = ({
  content,
  contactSettings,
  className = ''
}) => {
  const email = contactSettings?.email || 'contact@afrisos.org';
  const whatsapp = contactSettings?.whatsapp || contactSettings?.phone || '+225 00 00 00 00';
  const facebook = contactSettings?.facebookUrl || 'https://facebook.com/afrisos';

  let processed = content
    .replace(/\{\{EMAIL\}\}/g, email)
    .replace(/\{\{WHATSAPP\}\}/g, whatsapp)
    .replace(/\{\{FACEBOOK\}\}/g, facebook);

  const lines = processed.split('\n');

  return (
    <div className={`space-y-3 text-sm sm:text-base leading-relaxed text-slate-200 ${className}`}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-2" />;
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={idx} className="text-lg sm:text-xl font-bold text-[#D4AF37] mt-4 mb-2 tracking-wide">
              {trimmed.replace(/^#\s*/, '')}
            </h2>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-base sm:text-lg font-semibold text-amber-300 mt-3 mb-1">
              {trimmed.replace(/^##\s*/, '')}
            </h3>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start space-x-2 pl-3">
              <span className="text-[#D4AF37] font-bold">•</span>
              <span>{trimmed.replace(/^[-*]\s*/, '')}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="text-slate-300">
            {trimmed}
          </p>
        );
      })}
    </div>
  );
};
