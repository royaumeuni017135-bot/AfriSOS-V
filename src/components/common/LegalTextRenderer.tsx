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
  const email = contactSettings?.email?.trim() || "l'adresse de contact indiquée dans l'application (Aide & Assistance)";
  const whatsapp = contactSettings?.whatsapp?.trim() || contactSettings?.phone?.trim() || "le numéro WhatsApp indiqué dans l'application";
  const facebook = contactSettings?.facebookUrl?.trim() || "notre page Facebook officielle";

  let processed = content
    .replace(/\{\{EMAIL\}\}/g, email)
    .replace(/\{\{WHATSAPP\}\}/g, whatsapp)
    .replace(/\{\{FACEBOOK\}\}/g, facebook);

  const lines = processed.split('\n');

  const renderInlineLinks = (text: string) => {
    const urlOrEmailRegex = /(https?:\/\/[^\s)]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
    const parts = text.split(urlOrEmailRegex);
    return parts.map((part, i) => {
      if (/^https?:\/\//i.test(part)) {
        return (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#8A6A12] dark:text-[#D4AF37] underline font-semibold break-all"
          >
            {part}
          </a>
        );
      }
      if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(part)) {
        return (
          <a
            key={i}
            href={`mailto:${part}`}
            className="text-[#8A6A12] dark:text-[#D4AF37] underline font-semibold"
          >
            {part}
          </a>
        );
      }
      return part;
    });
  };

  return (
    <div className={`space-y-3 text-[15px] leading-[1.6] text-[#2B2723] dark:text-slate-200 ${className}`}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-2" />;
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={idx} className="text-lg sm:text-xl font-bold font-serif text-[#8A6A12] dark:text-[#D4AF37] mt-5 mb-2 tracking-wide">
              {trimmed.replace(/^#\s*/, '')}
            </h2>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-base sm:text-lg font-bold text-[#8A6A12] dark:text-[#D4AF37] mt-4 mb-1">
              {trimmed.replace(/^##\s*/, '')}
            </h3>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start space-x-2 pl-3 text-[15px] leading-[1.6] text-[#2B2723] dark:text-slate-200">
              <span className="text-[#2B2723] dark:text-slate-200 font-bold select-none">•</span>
              <span className="text-[#2B2723] dark:text-slate-200">{renderInlineLinks(trimmed.replace(/^[-*]\s*/, ''))}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="text-[15px] leading-[1.6] text-[#2B2723] dark:text-slate-200">
            {renderInlineLinks(trimmed)}
          </p>
        );
      })}
    </div>
  );
};
