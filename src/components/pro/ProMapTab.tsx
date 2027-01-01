import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, Shield, Power, RefreshCw, Car, AlertTriangle, Clock } from 'lucide-react';
import { FleetLivePosition, FleetAlert, MemberRole, Incident } from '../../types';
import { ProButton } from './ProButton';
import { withinRadiusOfAny } from '../../utils/proRiskRadius';
import { escapeHtml } from '../../utils/escapeHtml';
import { useProLanguage } from '../../context/ProLanguageContext';

interface ProMapTabProps {
  positions: FleetLivePosition[];
  alerts: FleetAlert[];
  /** Incidents citoyens (zones à risque avancées, plans Pro/Ultra/Chauffeur). Absent = couche masquée. */
  riskIncidents?: Incident[];
  /** Signalements citoyens en direct (mêmes que la carte de l'application). */
  liveIncidents?: Incident[];
  /** Rayon du forfait : seuls les incidents à moins de ce rayon d'un agent en service ou d'une alerte sont montrés. */
  radiusKm?: number;
  myRole: MemberRole;
  isOnDuty: boolean;
  isSubmittingDuty?: boolean;
  onToggleDuty: () => void;
  onRefresh: () => void;
}

const LIVE_TYPES: Record<string, { emoji: string; label: string; labelEn: string; color: string }> = {
  incendie: { emoji: '🔥', label: 'Incendies', labelEn: 'Fires', color: '#DC2626' },
  accident: { emoji: '🚗', label: 'Accidents', labelEn: 'Accidents', color: '#EA580C' },
  inondation: { emoji: '🌧️', label: 'Inondations', labelEn: 'Floods', color: '#2563EB' },
  route_bloquee: { emoji: '🚧', label: 'Routes bloquées', labelEn: 'Blocked roads', color: '#CA8A04' },
  autre: { emoji: '⚡', label: 'Autres', labelEn: 'Other', color: '#7C3AED' }
};
const liveTypeOf = (t: string) => (LIVE_TYPES[t] ? t : 'autre');

export const ProMapTab: React.FC<ProMapTabProps> = ({
  positions,
  alerts,
  riskIncidents,
  liveIncidents,
  radiusKm,
  myRole,
  isOnDuty,
  isSubmittingDuty = false,
  onToggleDuty,
  onRefresh
}) => {
  const { t, lang } = useProLanguage();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const radiusCenters = [
    ...positions.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)).map((p) => ({ lat: p.lat, lng: p.lng })),
    ...alerts
      .filter((a) => a.status !== 'CLOSED' && typeof a.lat === 'number' && typeof a.lng === 'number')
      .map((a) => ({ lat: a.lat as number, lng: a.lng as number }))
  ];
  const scopedIncidents = radiusKm && radiusKm > 0 && riskIncidents
    ? withinRadiusOfAny(riskIncidents as any[], radiusCenters, radiusKm) as Incident[]
    : riskIncidents;
  const riskZones = (scopedIncidents || [])
    .filter((i) => {
      if (!i || !i.location || !Number.isFinite(i.location.lat) || !Number.isFinite(i.location.lng)) return false;
      if (i.severity !== 'eleve' && i.severity !== 'critique') return false;
      const t = Date.parse(i.createdAt);
      return Number.isFinite(t) && Date.now() - t < 48 * 3600 * 1000;
    })
    .slice(0, 40);
  const riskZonesKey = riskZones.map((z) => z.id).join(',');

  const [liveFilter, setLiveFilter] = useState<string>('all');
  const liveAll = (liveIncidents || [])
    .filter((i) => {
      if (!i || !i.location || !Number.isFinite(i.location.lat) || !Number.isFinite(i.location.lng)) return false;
      if ((i as any).status === 'rejected' || (i as any).status === 'resolved') return false;
      const t = Date.parse(i.createdAt);
      return Number.isFinite(t) && Date.now() - t < 48 * 3600 * 1000;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 150);
  const liveShown = liveFilter === 'all' ? liveAll : liveAll.filter((i) => liveTypeOf(i.type) === liveFilter);
  const liveKey = liveShown.map((i) => `${i.id}:${i.type}:${i.location.lat}:${i.location.lng}`).join(',');
  const liveCounts: Record<string, number> = {};
  liveAll.forEach((i) => { const k = liveTypeOf(i.type); liveCounts[k] = (liveCounts[k] || 0) + 1; });

  const isManager = myRole === 'OWNER' || myRole === 'ADMIN' || myRole === 'FIELD_ORGANIZER';
  const openAlertsWithCoords = alerts.filter(
    (a) => a.status !== 'CLOSED' && typeof a.lat === 'number' && typeof a.lng === 'number'
  );

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const defaultCenter: [number, number] =
      positions.length > 0
        ? [positions[0].lat, positions[0].lng]
        : openAlertsWithCoords.length > 0
        ? [openAlertsWithCoords[0].lat!, openAlertsWithCoords[0].lng!]
        : [5.3484, -4.0197]; // Abidjan par défaut

    if (!mapInstanceRef.current) {
      try {
        const map = L.map(mapContainerRef.current, {
          center: defaultCenter,
          zoom: 13,
          zoomControl: true,
          scrollWheelZoom: false
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19
        }).addTo(map);
        const layerGroup = L.layerGroup().addTo(map);
        mapInstanceRef.current = map;
        markersLayerRef.current = layerGroup;
      } catch {
        // Ignore map init errors in test environments without full DOM layout
      }
    }

    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    try {
      layer.clearLayers();

      riskZones.forEach((z) => {
        const critical = z.severity === 'critique';
        const circle = L.circle([z.location.lat, z.location.lng], {
          radius: critical ? 500 : 350,
          color: critical ? '#DC2626' : '#F59E0B',
          fillColor: critical ? '#DC2626' : '#F59E0B',
          fillOpacity: 0.18,
          weight: 2
        });
        circle.bindPopup(`<div style="font-family: sans-serif; font-size: 12px; color: #171513;"><strong>${t('Zone à risque', 'Risk zone')} ${critical ? t('(critique)', '(critical)') : t('(élevé)', '(high)')}</strong><br/>${escapeHtml(z.title || '')}</div>`);
        circle.addTo(layer);
      });

      liveShown.forEach((inc) => {
        const meta = LIVE_TYPES[liveTypeOf(inc.type)];
        const fire = inc.type === 'incendie';
        const size = fire ? 38 : 30;
        const icon = L.divIcon({
          className: 'afrisos-pro-live-marker',
          html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${meta.color};border:2px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;font-size:${fire ? 18 : 14}px;">${meta.emoji}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2]
        });
        const marker = L.marker([inc.location.lat, inc.location.lng], { icon, zIndexOffset: fire ? 500 : 0 });
        marker.bindPopup(`<div style="font-family: sans-serif; font-size: 12px; color: #171513;"><strong>${meta.emoji} ${escapeHtml(inc.title || (lang === 'en' ? meta.labelEn : meta.label))}</strong><br/><span style="font-size:10px;color:#57524D;">${new Date(inc.createdAt).toLocaleString(lang === 'en' ? 'en-GB' : 'fr-FR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</span></div>`);
        marker.addTo(layer);
      });

      positions.forEach((pos) => {
        const icon = L.divIcon({
          className: 'afrisos-pro-agent-marker',
          html: `
            <div style="width: 34px; height: 34px; border-radius: 50%; background: #D4AF37; border: 3px solid #0A0D14; box-shadow: 0 4px 12px rgba(0,0,0,0.45); display: flex; align-items: center; justify-content: center; font-size: 15px;">
              🚕
            </div>
          `,
          iconSize: [34, 34],
          iconAnchor: [17, 17]
        });

        const marker = L.marker([pos.lat, pos.lng], { icon });
        marker.bindPopup(`
          <div style="font-family: sans-serif; font-size: 12px; color: #171513;">
            <strong style="color: #8A6A12;">${escapeHtml(pos.memberName)}</strong><br/>
            ${pos.vehicleName ? `<span>${t('Véhicule', 'Vehicle')} : <b>${escapeHtml(pos.vehicleName)}</b></span><br/>` : ''}
            <span style="font-size: 10px; color: #57524D;">${t('En service', 'On duty')} • ${new Date(pos.updatedAt).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        `);
        marker.addTo(layer);
      });

      openAlertsWithCoords.forEach((alertItem) => {
        const icon = L.divIcon({
          className: 'afrisos-pro-alert-marker',
          html: `
            <div style="width: 36px; height: 36px; border-radius: 50%; background: #DC2626; border: 3px solid #FFFFFF; box-shadow: 0 4px 14px rgba(220,38,38,0.6); display: flex; align-items: center; justify-content: center; font-size: 16px;">
              🚨
            </div>
          `,
          iconSize: [36, 36],
          iconAnchor: [18, 18]
        });

        const marker = L.marker([alertItem.lat!, alertItem.lng!], { icon });
        marker.bindPopup(`
          <div style="font-family: sans-serif; font-size: 12px; color: #171513;">
            <strong style="color: #DC2626;">${t('Alerte', 'Alert')} ${escapeHtml(alertItem.type)} — ${escapeHtml(alertItem.triggeredByName)}</strong><br/>
            <span>${escapeHtml(alertItem.message)}</span>
          </div>
        `);
        marker.addTo(layer);
      });

      if (positions.length > 0) {
        map.panTo([positions[0].lat, positions[0].lng]);
      }
    } catch {
      // Ignore marker layer errors in JSDOM
    }
  }, [positions, openAlertsWithCoords, riskZonesKey, liveKey, lang]);

  useEffect(() => {
    return () => {
      try {
        mapInstanceRef.current?.remove();
      } catch {}
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  return (
    <div className="space-y-4" data-testid="pro-map-tab">
      {/* Privacy & Duty Control Card */}
      <div className="p-4 rounded-3xl bg-[#0F141F] text-white border border-[#D4AF37]/40 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-3 h-3 rounded-full ${
                isOnDuty ? 'bg-emerald-400 animate-pulse' : 'bg-gray-500'
              }`}
            />
            <div>
              <h3 className="text-sm font-bold text-white">
                {t('Mon statut terrain', 'My field status')} : {isOnDuty ? t('EN SERVICE', 'ON DUTY') : t('HORS SERVICE', 'OFF DUTY')}
              </h3>
              <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
                {isOnDuty
                  ? t('Votre position est partagée avec le Patron et les Chefs de terrain.', 'Your position is shared with the Owner and Field leads.')
                  : t('Aucune position envoyée. Votre position est effacée dès que vous êtes Hors service.', 'No position sent. Your position is erased as soon as you go off duty.')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ProButton
              variant={isOnDuty ? 'danger' : 'primary'}
              onClick={() => onToggleDuty()}
              isLoading={isSubmittingDuty}
              leftIcon={<Power className="w-4 h-4" />}
              className="min-h-[44px] text-xs px-3"
              data-testid="pro-map-toggle-duty-btn"
            >
              <span>{isOnDuty ? t('Passer Hors service', 'Go off duty') : t('Passer En service', 'Go on duty')}</span>
            </ProButton>
            <button
              onClick={onRefresh}
              className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center cursor-pointer"
              title={t('Actualiser la carte', 'Refresh the map')}
              aria-label={t('Actualiser la carte', 'Refresh the map')}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-2xl bg-black/5 dark:bg-white/5 border border-gray-300 dark:border-white/10 flex items-start gap-2 text-xs text-[#57524D] dark:text-[#CBD5E1]">
          <Shield className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <span>
            {isManager
              ? t(
                  "Vue Supervision (Patron / Chef de terrain) : vous voyez uniquement les agents actuellement En service. Dès qu'un agent passe Hors service, sa position disparaît immédiatement.",
                  'Supervision view (Owner / Field lead): you only see agents currently on duty. As soon as an agent goes off duty, their position disappears immediately.'
                )
              : t(
                  'Protection de la vie privée : en tant que membre/chauffeur, vous ne voyez que votre propre position. Seuls le Patron et les Chefs de terrain supervisent la flotte en service.',
                  'Privacy protection: as a member/driver, you only see your own position. Only the Owner and Field leads supervise the on-duty fleet.'
                )}
          </span>
        </div>
      </div>

      {/* Leaflet Map Container */}
      <div className="rounded-3xl overflow-hidden border border-[#D4AF37]/40 bg-gray-100 dark:bg-[#121620] shadow-xs">
        <div
          ref={mapContainerRef}
          className="w-full h-72 sm:h-80 z-0"
          data-testid="pro-leaflet-map"
        />
        {liveIncidents && (
          <div className="px-3 py-2 bg-white dark:bg-[#0A0D14] space-y-2" data-testid="pro-live-incidents">
            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
              {t('Signalements citoyens en direct (48 h)', 'Live citizen reports (48h)')} : <strong>{liveAll.length}</strong>{liveCounts.incendie ? t(` dont ${liveCounts.incendie} incendie(s)`, ` including ${liveCounts.incendie} fire(s)`) : ''}.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[['all', t('Tous', 'All'), liveAll.length] as const, ...Object.keys(LIVE_TYPES).filter((k) => liveCounts[k]).map((k) => [k, `${LIVE_TYPES[k].emoji} ${lang === 'en' ? LIVE_TYPES[k].labelEn : LIVE_TYPES[k].label}`, liveCounts[k]] as const)].map(([k, label, n]) => (
                <button key={k} type="button" onClick={() => setLiveFilter(k)} aria-pressed={liveFilter === k}
                  className={`min-h-[36px] px-3 rounded-full text-xs font-bold border cursor-pointer ${liveFilter === k ? 'bg-[#D4AF37] text-[#171513] border-[#D4AF37]' : 'bg-white dark:bg-[#121620] text-[#171513] dark:text-white border-gray-300 dark:border-gray-700'}`}>
                  {label} ({n})
                </button>
              ))}
            </div>
          </div>
        )}
        {riskIncidents && (
          <p className="px-3 py-2 text-xs text-[#57524D] dark:text-[#CBD5E1] bg-white dark:bg-[#0A0D14]" data-testid="pro-risk-zones-legend">
            {t('Zones à risque', 'Risk zones')}{radiusKm ? t(` (à moins de ${radiusKm} km de vos agents en service)`, ` (within ${radiusKm} km of your on-duty agents)`) : ''} : {riskZones.length > 0
              ? t(
                  `${riskZones.length} signalement(s) élevés ou critiques des dernières 48 h (orange = élevé, rouge = critique).`,
                  `${riskZones.length} high or critical report(s) from the last 48h (orange = high, red = critical).`
                )
              : t('aucun signalement élevé ou critique ces dernières 48 h.', 'no high or critical report in the last 48h.')}
          </p>
        )}
      </div>

      {/* Active On-Duty Agents List */}
      <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
            <h4 className="text-xs font-bold uppercase text-[#171513] dark:text-white">
              {t('Positions en service', 'On-duty positions')} ({positions.length})
            </h4>
          </div>
          <span className="text-xs font-mono text-[#57524D] dark:text-[#CBD5E1]">
            {t('Purge auto < 30j', 'Auto-purge < 30d')}
          </span>
        </div>

        {positions.length === 0 ? (
          <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] py-3 text-center italic">
            {t('Aucun agent en service avec position active pour le moment.', 'No on-duty agent with an active position right now.')}
          </p>
        ) : (
          <div className="space-y-2">
            {positions.map((pos) => (
              <div
                key={pos.userId}
                className="p-3 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-xs font-bold text-[#171513] dark:text-white truncate">
                      {pos.memberName}
                    </span>
                    {pos.vehicleName && (
                      <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 flex items-center gap-1">
                        <Car className="w-3 h-3" /> {pos.vehicleName}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-[#57524D] dark:text-[#CBD5E1] mt-0.5">
                    {pos.lat.toFixed(4)}, {pos.lng.toFixed(4)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-700 dark:text-emerald-300">
                    <Clock className="w-3 h-3" />
                    {new Date(pos.updatedAt).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {openAlertsWithCoords.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-500/40 flex items-center gap-2.5 text-xs text-red-800 dark:text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>
            <strong>{t(`${openAlertsWithCoords.length} alerte(s) flotte ouverte(s)`, `${openAlertsWithCoords.length} open fleet alert(s)`)}</strong> {t('affichée(s) sur la carte.', 'shown on the map.')}
          </span>
        </div>
      )}
    </div>
  );
};
