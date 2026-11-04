import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Corrections des 4 failles critiques (F1 à F4)', () => {
  const firestoreRules = fs.readFileSync(path.resolve(__dirname, '../../../firestore.rules'), 'utf-8');
  const serverCode = fs.readFileSync(path.resolve(__dirname, '../../../server.ts'), 'utf-8');

  it('F1 : notifications/update vérifie request.resource.data.userId == resource.data.userId', () => {
    const notifMatch = firestoreRules.match(/match\s+\/notifications\/\{notifId\}\s*\{[\s\S]*?\}/);
    expect(notifMatch).not.toBeNull();
    const block = notifMatch![0];
    expect(block).toContain(
      'allow update: if isFounder() || (isAuthenticated() && resource.data.userId == request.auth.uid && request.resource.data.userId == resource.data.userId);'
    );
  });

  it('F2 : /api/storage/presigned-url exige fileSize > 0, ajoute ContentLength: declaredSize et applique un plafond quotidien par uid', () => {
    expect(serverCode).toContain("Le paramètre 'fileSize' est obligatoire et doit être strictement positif");
    expect(serverCode).toContain('ContentLength: declaredSize');
    expect(serverCode).toContain('UPLOAD_DAILY_LIMIT_PER_UID = 50');
    expect(serverCode).toContain('uploadDailyUsageStore');
  });

  it('F3 : incidents/create borne les compteurs initiaux et isValidIncidentVoteUpdate vérifie sentinelProfiles ACTIVE', () => {
    expect(firestoreRules).toContain("request.resource.data.get('confirmationsCount', 0) <= 1");
    expect(firestoreRules).toContain("request.resource.data.get('contestationsCount', 0) == 0");
    expect(firestoreRules).toContain("request.resource.data.get('sentinelConfirmerIds', []).size() == 0");
    expect(firestoreRules).toContain("request.resource.data.get('confidenceStatus', 'en_verification') != 'CONFIRMED'");
    expect(firestoreRules).toContain('exists(/databases/$(database)/documents/sentinelProfiles/$(request.auth.uid))');
    expect(firestoreRules).toContain("get(/databases/$(database)/documents/sentinelProfiles/$(request.auth.uid)).data.get('status', '') == 'ACTIVE'");
  });

  it('F4 : sentinel_dispatches verrouille la création et mise à jour côté client (allow create, update: if isFounder())', () => {
    const dispatchMatch = firestoreRules.match(/match\s+\/sentinel_dispatches\/\{dispatchId\}\s*\{[\s\S]*?\}/);
    expect(dispatchMatch).not.toBeNull();
    const block = dispatchMatch![0];
    expect(block).toContain('allow create, update: if isFounder();');
    expect(block).not.toContain('request.resource.data.userId == request.auth.uid');
  });
});
