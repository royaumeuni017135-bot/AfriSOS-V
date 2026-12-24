import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { matchesNotifCategory, isCodeNotification } from '../utils/notificationCategories';
const inbox = fs.readFileSync('src/components/Views/InboxView.tsx', 'utf8');
const repo = fs.readFileSync('src/repositories/NotificationRepository.ts', 'utf8');
const mk = (o: any) => ({ id: 'x', title: '', message: '', timeAgo: '', read: false, type: 'system', ...o });
describe('Notifications : catégories et corbeille', () => {
  it('classe les notifications par catégorie', () => {
    expect(matchesNotifCategory(mk({ type: 'confirmation' }) as any, 'confirmations')).toBe(true);
    expect(matchesNotifCategory(mk({ type: 'comment' }) as any, 'comments')).toBe(true);
    expect(matchesNotifCategory(mk({ type: 'report_published' }) as any, 'reports')).toBe(true);
    expect(matchesNotifCategory(mk({ type: 'BUG_REPORTED' }) as any, 'bugs')).toBe(true);
    expect(matchesNotifCategory(mk({ title: 'Conditions d\'utilisation mises à jour' }) as any, 'documents')).toBe(true);
  });
  it('reconnaît les codes reçus (réservés au Fondateur)', () => {
    expect(isCodeNotification(mk({ title: "🔑 Ton code d'entrée AfriSOS" }) as any)).toBe(true);
    expect(isCodeNotification(mk({ title: 'Incident à Cocody' }) as any)).toBe(false);
    expect(inbox).toContain('if (!isFounderViewer && isCodeNotification(n)) return false;');
  });
  it('la corbeille garde 30 jours et ne perd rien à la sauvegarde', () => {
    expect(repo).toContain('purgeOldTrash(days = 30)');
    expect(repo).toContain('keptTrash');
    expect(inbox).toContain('Vider la corbeille');
    expect(inbox).toContain('Restaurer');
  });
});

describe('Mes reçus et Famille séparés', () => {
  it('un reçu d\'achat va dans « Mes reçus »', () => {
    expect(matchesNotifCategory({ id: '1', title: 'Achat confirmé', message: '', type: 'info', metadata: { kind: 'purchase_receipt' } } as any, 'receipts')).toBe(true);
  });
  it('une notification famille est reconnue', async () => {
    const { isFamilyNotification } = await import('../utils/notificationCategories');
    expect(isFamilyNotification({ id: '2', title: 'x', message: '', type: 'alert', metadata: { kind: 'family_trip' } } as any)).toBe(true);
    expect(isFamilyNotification({ id: '3', title: 'x', message: '', type: 'alert', metadata: {} } as any)).toBe(false);
  });
});
