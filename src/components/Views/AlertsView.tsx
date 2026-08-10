import React, { useState } from 'react';
import { 
  Bell, 
  MapPin, 
  Home, 
  Briefcase, 
  GraduationCap, 
  Heart, 
  Plus, 
  Sliders, 
  AlertTriangle, 
  Check, 
  Trash2,
  ShieldAlert
} from 'lucide-react';
import { FavoritePlace, NotificationItem, CityPreset } from '../../types';
import { getStoredFavorites, saveFavorites, getStoredNotifications, saveNotifications } from '../../utils/storage';

interface AlertsViewProps {
  selectedCity: CityPreset;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ selectedCity }) => {
  const [favorites, setFavorites] = useState<FavoritePlace[]>(getStoredFavorites());
  const [notifications, setNotifications] = useState<NotificationItem[]>(getStoredNotifications());
  const [activeTab, setActiveTab] = useState<'notifs' | 'favorites'>('notifs');
  const [showAddFavModal, setShowAddFavModal] = useState(false);

  // New favorite form state
  const [newFavLabel, setNewFavLabel] = useState<FavoritePlace['label']>('Maison');
  const [newFavName, setNewFavName] = useState('');
  const [newFavAddress, setNewFavAddress] = useState('');
  const [newFavRadius, setNewFavRadius] = useState(2);

  const toggleFavActive = (id: string) => {
    const updated = favorites.map(f => f.id === id ? { ...f, active: !f.active } : f);
    setFavorites(updated);
    saveFavorites(updated);
  };

  const updateFavRadius = (id: string, radius: number) => {
    const updated = favorites.map(f => f.id === id ? { ...f, alertRadiusKm: radius } : f);
    setFavorites(updated);
    saveFavorites(updated);
  };

  const deleteFav = (id: string) => {
    const updated = favorites.filter(f => f.id !== id);
    setFavorites(updated);
    saveFavorites(updated);
  };

  const handleAddFavorite = (e: React.FormEvent) => {
    e.preventDefault();
    const newFav: FavoritePlace = {
      id: `fav_${Date.now()}`,
      label: newFavLabel,
      customName: newFavName || newFavLabel,
      address: newFavAddress || `${selectedCity.districts[0]}, ${selectedCity.name}`,
      lat: selectedCity.lat,
      lng: selectedCity.lng,
      city: selectedCity.name,
      alertRadiusKm: newFavRadius,
      active: true
    };
    const updated = [...favorites, newFav];
    setFavorites(updated);
    saveFavorites(updated);
    setShowAddFavModal(false);
    setNewFavName('');
    setNewFavAddress('');
  };

  const getFavIcon = (label: FavoritePlace['label']) => {
    switch (label) {
      case 'Maison': return <Home className="w-4 h-4 text-[#D4AF37]" />;
      case 'Travail': return <Briefcase className="w-4 h-4 text-sky-400" />;
      case 'École': return <GraduationCap className="w-4 h-4 text-emerald-400" />;
      default: return <Heart className="w-[#D4AF37] h-4 text-rose-400" />;
    }
  };

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* Top Toggle Pills */}
      <div className="flex p-1 rounded-2xl bg-[#121212] border border-gray-800">
        <button
          onClick={() => setActiveTab('notifs')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition-all ${
            activeTab === 'notifs'
              ? 'bg-[#D4AF37] text-black shadow'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          🔔 Notifications & Alertes
        </button>

        <button
          onClick={() => setActiveTab('favorites')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition-all ${
            activeTab === 'favorites'
              ? 'bg-[#D4AF37] text-black shadow'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          📍 Mes Lieux Favoris ({favorites.length})
        </button>
      </div>

      {/* Tab 1: Notifications */}
      {activeTab === 'notifs' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-white tracking-wide font-serif">
              Alertes de Proximité ({selectedCity.name})
            </h2>
            <button
              onClick={() => {
                const cleared = notifications.map(n => ({ ...n, read: true }));
                setNotifications(cleared);
                saveNotifications(cleared);
              }}
              className="text-[11px] text-[#D4AF37] hover:underline"
            >
              Tout marquer comme lu
            </button>
          </div>

          <div className="space-y-2">
            {notifications.map((notif) => (
              <div
                key={notif.id}
                className={`p-3.5 rounded-2xl border transition-all ${
                  notif.read
                    ? 'bg-[#121212]/60 border-gray-800/80'
                    : 'bg-[#1A1A1A] border-[#D4AF37]/40 ring-1 ring-[#D4AF37]/20'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-gray-800 border border-gray-700 shrink-0 text-[#D4AF37]">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-white leading-snug">
                        {notif.title}
                      </h3>
                      <span className="text-[10px] text-gray-400">{notif.timeAgo}</span>
                    </div>
                    <p className="text-xs text-gray-300 mt-1">
                      {notif.message}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Favorites & Radius Config */}
      {activeTab === 'favorites' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div>
              <h2 className="text-sm font-extrabold text-white tracking-wide font-serif">
                Lieux Surveillés
              </h2>
              <p className="text-[11px] text-gray-400">Recevez des alertes si un incident survient dans votre rayon.</p>
            </div>

            <button
              onClick={() => setShowAddFavModal(true)}
              className="flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black hover:bg-[#F3C649]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          <div className="space-y-3">
            {favorites.map((fav) => (
              <div
                key={fav.id}
                className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-gray-800 border border-gray-700">
                      {getFavIcon(fav.label)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        {fav.customName}
                        <span className="text-[10px] font-mono px-2 py-0.2 rounded-full bg-gray-800 text-gray-400">
                          {fav.label}
                        </span>
                      </h3>
                      <p className="text-[11px] text-gray-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-[#D4AF37]" />
                        <span>{fav.address}</span>
                      </p>
                    </div>
                  </div>

                  {/* Active Toggle Switch */}
                  <button
                    onClick={() => toggleFavActive(fav.id)}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                      fav.active ? 'bg-emerald-500' : 'bg-gray-800'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      fav.active ? 'translate-x-5' : 'translate-x-0'
                    }`} />
                  </button>
                </div>

                {/* Radius Slider */}
                <div className="pt-2 border-t border-gray-800 flex items-center justify-between text-xs text-gray-300">
                  <span className="text-[11px]">Rayon d'alerte : <strong>{fav.alertRadiusKm} km</strong></span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 5].map((r) => (
                      <button
                        key={r}
                        onClick={() => updateFavRadius(fav.id, r)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                          fav.alertRadiusKm === r
                            ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                            : 'bg-gray-800 text-gray-400 border-gray-700'
                        }`}
                      >
                        {r}km
                      </button>
                    ))}
                    <button
                      onClick={() => deleteFav(fav.id)}
                      className="p-1 text-gray-500 hover:text-red-400 ml-2"
                      title="Supprimer lieu"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Favorite Modal */}
      {showAddFavModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#121212] border border-[#D4AF37]/50 rounded-3xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white font-serif">Ajouter un Lieu Favori</h3>
            
            <form onSubmit={handleAddFavorite} className="space-y-3">
              <div>
                <label className="text-[11px] text-gray-400 block mb-1">Type de lieu</label>
                <select
                  value={newFavLabel}
                  onChange={(e) => setNewFavLabel(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white"
                >
                  <option value="Maison">Maison</option>
                  <option value="Travail">Travail</option>
                  <option value="École">École</option>
                  <option value="Famille">Famille</option>
                  <option value="Autre">Autre Lieu</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-gray-400 block mb-1">Nom personnalisé</label>
                <input
                  type="text"
                  placeholder="Ex: Maison de Campagne..."
                  value={newFavName}
                  onChange={(e) => setNewFavName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-[11px] text-gray-400 block mb-1">Adresse / Quartier</label>
                <input
                  type="text"
                  placeholder="Ex: Cocody Angré 8è Tranche..."
                  value={newFavAddress}
                  onChange={(e) => setNewFavAddress(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddFavModal(false)}
                  className="px-4 py-2 rounded-xl bg-gray-800 text-gray-300 text-xs font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-bold hover:bg-[#F3C649]"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
