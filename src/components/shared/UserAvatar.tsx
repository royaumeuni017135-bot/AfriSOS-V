import React from 'react';
import { INITIAL_AVATAR_CATALOG, sanitizeAvatarSvgUri } from '../../config/avatarShop';
import { SentinelleUser } from '../../types';
import { useOptionalAuth } from '../../context/AuthContext';

interface UserAvatarProps {
  src?: string;
  user?: SentinelleUser | null;
  name?: string;
  frameId?: string;
  auraId?: string;
  accessoryId?: string;
  size?: number;
  className?: string;
  priority?: boolean;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  user,
  name,
  frameId,
  auraId,
  accessoryId,
  size = 40,
  className = '',
}) => {
  const [imgError, setImgError] = React.useState(false);

  const authCtx = useOptionalAuth();
  const me: any = authCtx?.user;
  let rawSrc = src || user?.avatar || (user as any)?.photoURL || '';
  // Affichage dans l'application, pour moi seul : si c'est MA photo de profil normal, on montre à la place
  // mon avatar de Sentinelle ou d'anonymat selon mon choix (les publications ne passent pas par ici pour ça).
  if (me?.id && (user?.id === me.id || (!user && src && src === me.avatar)) && rawSrc && rawSrc === me.avatar) {
    if (me.avatarDisplayMode === 'sentinel' && me.sentinelAvatar) rawSrc = me.sentinelAvatar;
    else if (me.avatarDisplayMode === 'anonymity' && (me.anonymousAvatar || me.publicAvatar)) rawSrc = me.anonymousAvatar || me.publicAvatar;
  }
  const effectiveSrc = sanitizeAvatarSvgUri(rawSrc);
  const effectiveName = name || user?.name || user?.email || 'Citoyen';
  const initial = effectiveName.charAt(0).toUpperCase();

  React.useEffect(() => {
    setImgError(false);
  }, [effectiveSrc]);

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
        className="relative z-10 overflow-hidden rounded-full border border-white/10 shadow-sm bg-gradient-to-br from-amber-600 via-[#D4AF37] to-amber-700 flex items-center justify-center text-white"
        style={{
          width: imageSize,
          height: imageSize,
          top: offset,
          left: offset,
        }}
      >
        {imgError || !effectiveSrc ? (
          <span className="font-black font-serif uppercase select-none" style={{ fontSize: `${imageSize * 0.45}px` }}>
            {initial}
          </span>
        ) : (
          <img 
            key={effectiveSrc}
            src={effectiveSrc} 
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
