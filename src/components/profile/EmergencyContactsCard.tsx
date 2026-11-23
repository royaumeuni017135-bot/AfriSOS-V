import React, { useEffect, useState } from 'react';
import { EmergencyContactRepository } from '../../repositories/EmergencyContactRepository';
import type { EmergencyContact } from '../../types';

const RELATIONS = ['Maman', 'Papa', 'Conjoint(e)', 'Frère/Sœur', 'Proche'];
const STATUS_LABEL: Record<string, string> = { PENDING: 'En attente', VERIFIED: 'Vérifié', OPTED_OUT: 'A refusé' };

/**
 * Contacts d'urgence dans « Modifier mon profil » : même liste que dans le bouton SOS
 * (EmergencyContactRepository : enregistrement local + synchronisation serveur, invitation, vérification).
 * Privés : jamais visibles des autres citoyens.
 */
export const EmergencyContactsCard: React.FC = () => {
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState(RELATIONS[0]);
  const [msg, setMsg] = useState('');
  const [inviting, setInviting] = useState('');
  const [links, setLinks] = useState<Record<string, string>>({});

  useEffect(() => {
    setContacts(EmergencyContactRepository.getAll());
    EmergencyContactRepository.syncWithServer().then(setContacts).catch(() => {});
  }, []);

  const add = () => {
    const n = name.trim(); const p = phone.trim();
    if (n.length < 2 || p.replace(/\D/g, '').length < 8) { setMsg('Entre un nom et un numéro valide.'); return; }
    if (contacts.length >= 5) { setMsg('Maximum 5 contacts.'); return; }
    setContacts(EmergencyContactRepository.add({ name: n, relation, phone: p, whatsappEnabled: true, status: 'PENDING' }));
    setName(''); setPhone(''); setAdding(false);
    setMsg('Contact ajouté. Clique sur « Inviter » pour qu\'il confirme.');
  };

  const invite = async (c: EmergencyContact) => {
    if (inviting) return;
    setInviting(c.id); setMsg('');
    try {
      const r = await EmergencyContactRepository.inviteContact(c);
      if (!r.ok) { setMsg(r.error || 'Impossible de créer le lien.'); return; }
      setContacts(EmergencyContactRepository.getAll());
      if (r.inviteUrl) setLinks(prev => ({ ...prev, [c.id]: r.inviteUrl! }));
      setMsg(r.alreadyVerified ? 'Ce contact est déjà vérifié.' : 'Lien prêt (valable 48 h). Copie-le et envoie-le sur WhatsApp.');
    } finally { setInviting(''); }
  };

  const copy = async (id: string) => {
    try { await navigator.clipboard.writeText(links[id]); setMsg('Lien copié !'); } catch { setMsg(`Lien : ${links[id]}`); }
  };

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/25 shadow-sm space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-gray-900 dark:text-[#D4AF37] uppercase tracking-wider">Mes contacts d'urgence</h3>
        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Privé</span>
      </div>
      <p className="text-[11px] text-gray-500">Les personnes prévenues quand tu lances un SOS. Personne d'autre ne les voit.</p>

      {contacts.length === 0 && <div className="text-[11px] text-gray-500">Aucun contact pour l'instant.</div>}
      {contacts.map(c => (
        <div key={c.id} className="p-3 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-black truncate">{c.name} <span className="text-[10px] text-[#D4AF37] font-bold">({c.relation})</span></div>
              <div className="text-[10px] text-gray-500">{c.phoneMasked || c.phone} · {STATUS_LABEL[c.status || 'PENDING'] || 'En attente'}</div>
            </div>
            <button type="button" onClick={() => setContacts(EmergencyContactRepository.remove(c.id))}
              className="text-[11px] font-bold text-red-600 min-h-[36px] px-2">Retirer</button>
          </div>
          {c.status !== 'VERIFIED' && (
            <div className="flex gap-2">
              <button type="button" disabled={inviting === c.id} onClick={() => invite(c)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#D4AF37]/50 font-black disabled:opacity-50">Inviter</button>
              {links[c.id] && <button type="button" onClick={() => copy(c.id)} className="flex-1 min-h-[40px] rounded-xl bg-[#D4AF37] text-black font-black">Copier le lien</button>}
            </div>
          )}
        </div>
      ))}

      {adding ? (
        <div className="space-y-2">
          <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Nom"
            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
            className="w-full min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-sm" />
          <input value={phone} onChange={e => setPhone(e.target.value)} maxLength={20} placeholder="+225 07 00 00 00 00" type="tel"
            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
            className="w-full min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-sm" />
          <select value={relation} onChange={e => setRelation(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-sm">
            {RELATIONS.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
          <div className="flex gap-2">
            <button type="button" onClick={add} className="flex-1 min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black">Ajouter</button>
            <button type="button" onClick={() => setAdding(false)} className="flex-1 min-h-[44px] rounded-xl border border-gray-300 dark:border-gray-700 font-bold">Annuler</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => { setAdding(true); setMsg(''); }}
          className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 font-black">+ Ajouter un contact</button>
      )}
      {msg && <div className="text-[11px] font-bold text-[#D4AF37]">{msg}</div>}
    </div>
  );
};
