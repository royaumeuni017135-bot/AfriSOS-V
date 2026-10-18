import React from 'react';
import { INITIAL_AVATAR_CATALOG } from '../../config/avatarShop';

interface UserAvatarProps {
  src: string;
  frameId?: string;
  auraId?: string;
  accessoryId?: string;
  size?: number;
  className?: string;
  priority?: boolean;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  frameId,
  auraId,
  accessoryId,
  size = 40,
  className = '',
}) => {
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [src]);

  const frame = frameId ? INITIAL_AVATAR_CATALOG.find(it => it.id === frameId) : null;
  const aura = auraId ? INITIAL_AVATAR_CATALOG.find(it => it.id === auraId) : null;
  const accessory = accessoryId ? INITIAL_AVATAR_CATALOG.find(it => it.id === accessoryId) : null;

  const containerStyle: React.CSSProperties = {
    width: size,
    height: size,
    position: 'relative',
    flexShrink: 0,
  };

  const imageSize = size * 0.85; // Leave room for frame/aura
  const offset = (size - imageSize) / 2;

  return (
    <div className={`user-avatar-container ${className}`} style={containerStyle}>
      {/* Aura Layer (Bottom) */}
      {aura && (
        <div 
          className={`absolute inset-0 z-0 pointer-events-none ${
            aura.id.includes('breath') ? 'aura-animate-breath' : 
            aura.id.includes('rotate') || aura.id.includes('halo') || aura.id.includes('glow') || aura.id.includes('embers') ? 'aura-animate-rotate' : 
            'aura-animate-breath'
          }`}
        >
          <img src={aura.previewUrl} className="w-full h-full object-contain" alt="" loading="lazy" decoding="async" />
        </div>
      )}

      {/* Main Avatar */}
      <div 
        className="relative z-10 overflow-hidden rounded-full border border-white/10 shadow-sm bg-gradient-to-br from-amber-600 to-[#D4AF37] flex items-center justify-center"
        style={{
          width: imageSize,
          height: imageSize,
          top: offset,
          left: offset,
        }}
      >
        {imgError ? (
          <span className="text-black font-black text-xs uppercase select-none">
            🛡️
          </span>
        ) : (
          <img 
            key={src}
            src={src || 'https://api.dicebear.com/7.x/adventurer/svg?seed=Guest'} 
            className="w-full h-full object-cover" 
            alt="Avatar"
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
          />
        )}
      </div>

      {/* Accessory Layer (Above Avatar) */}
      {accessory && (
        <div 
          className="absolute z-15 pointer-events-none"
          style={{
            width: imageSize,
            height: imageSize,
            top: offset,
            left: offset,
          }}
        >
          <img src={accessory.previewUrl} className="w-full h-full object-contain" alt="" loading="lazy" decoding="async" />
        </div>
      )}

      {/* Frame Layer (Top) */}
      {frame && (
        <div 
          className="absolute inset-0 z-20 pointer-events-none"
        >
          <img src={frame.previewUrl} className="w-full h-full object-contain" alt="" loading="lazy" decoding="async" />
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes aura-breath {
          0%, 100% { transform: scale(1.1); opacity: 0.3; }
          50% { transform: scale(1.3); opacity: 0.6; }
        }
        @keyframes aura-rotate {
          from { transform: rotate(0deg) scale(1.2); }
          to { transform: rotate(360deg) scale(1.2); }
        }
        .aura-animate-breath {
          animation: aura-breath 3s ease-in-out infinite;
        }
        .aura-animate-rotate {
          animation: aura-rotate 10s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .user-avatar-container img, 
          .user-avatar-container div {
            animation: none !important;
            transform: scale(1.1) !important;
          }
        }
      `}} />
    </div>
  );
};
