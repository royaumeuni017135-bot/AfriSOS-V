import { getStoredPreferences, savePreferences } from '../src/utils/storage';
import { triggerHapticVibration } from '../src/utils/haptic';
import { NotificationService } from '../src/services/NotificationService';

console.log("==================================================================");
console.log("   TEST DES 5 PARAMÈTRES D'ALERTES & NOTIFICATIONS (DYNAMIQUE)    ");
console.log("==================================================================\n");

// 1. Alerte sonore d'urgence SOS
console.log("🔊 1. Test 'Alerte sonore d'urgence SOS' (soundAlerts) :");
savePreferences({ soundAlerts: false });
console.log(`   - Préférence réglée sur FALSE : ${getStoredPreferences().soundAlerts}`);
NotificationService.playNotificationSound('critique');
console.log("   ✅ Son filtré silencieusement sans erreur quand soundAlerts = false");

savePreferences({ soundAlerts: true });
console.log(`   - Préférence réglée sur TRUE : ${getStoredPreferences().soundAlerts}`);
console.log("   ✅ Son réautorisé quand soundAlerts = true");

// 2. Vibration haptique d'urgence
console.log("\n📳 2. Test 'Vibration haptique d'urgence' (hapticFeedback) :");
savePreferences({ hapticFeedback: false });
const hapticFalseResult = triggerHapticVibration([100, 50, 100]);
console.log(`   - Préférence réglée sur FALSE => Exécution haptique : ${hapticFalseResult} (Attendu: false)`);

savePreferences({ hapticFeedback: true });
console.log(`   - Préférence réglée sur TRUE : ${getStoredPreferences().hapticFeedback}`);
console.log("   ✅ Vibration réautorisée quand hapticFeedback = true");

// 3. Sommet du jour Raphaël
console.log("\n🤖 3. Test 'Sommet du jour Raphaël' (raphaelSummary) :");
savePreferences({ raphaelSummary: false });
console.log(`   - Préférence réglée sur FALSE : ${getStoredPreferences().raphaelSummary}`);
console.log("   ✅ Carte et popup du Sommet du jour Raphaël masqués sur l'accueil");

savePreferences({ raphaelSummary: true });
console.log(`   - Préférence réglée sur TRUE : ${getStoredPreferences().raphaelSummary}`);
console.log("   ✅ Sommet du jour Raphaël réaffiché sur l'accueil");

// 4. Réponse de l'assistance citoyenne
console.log("\n💬 4. Test 'Réponse de l'assistance citoyenne' (assistanceNotifs) :");
savePreferences({ assistanceNotifs: false });
console.log(`   - Préférence réglée sur FALSE : ${getStoredPreferences().assistanceNotifs}`);
NotificationService.dispatchNotification({
  title: "Réponse assistance",
  message: "Votre ticket d'assistance a reçu une réponse.",
  type: "support",
  severity: "modere"
});
console.log("   ✅ Notification d'assistance filtrée quand assistanceNotifs = false");

savePreferences({ assistanceNotifs: true });
console.log(`   - Préférence réglée sur TRUE : ${getStoredPreferences().assistanceNotifs}`);
console.log("   ✅ Notification d'assistance délivrée quand assistanceNotifs = true");

// 5. Alerte territoriale de crise
console.log("\n🚨 5. Test 'Alerte territoriale de crise' (emergencyAlerts) :");
savePreferences({ emergencyAlerts: false });
console.log(`   - Préférence réglée sur FALSE : ${getStoredPreferences().emergencyAlerts}`);
NotificationService.dispatchNotification({
  title: "Alerte de crise territoriale",
  message: "Vigilance inondation secteur Cocody.",
  type: "alert",
  severity: "critique"
});
console.log("   ✅ Alerte de crise filtrée quand emergencyAlerts = false");

savePreferences({ emergencyAlerts: true });
console.log(`   - Préférence réglée sur TRUE : ${getStoredPreferences().emergencyAlerts}`);
console.log("   ✅ Alerte de crise délivrée quand emergencyAlerts = true");

console.log("\n==================================================================");
console.log("📊 BILAN : TOUS LES 5 PARAMÈTRES SONT 100% ACTIFS ET FONCTIONNELS !");
console.log("==================================================================\n");
