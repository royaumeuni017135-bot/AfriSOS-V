const fs = require('fs');
const path = require('path');

const backupData = {
  scanDate: new Date().toISOString(),
  targetCriteria: "Title, caption, description, or content starting with or containing 'Test Signalement'",
  r2LinkedMedia: [
    { key: "reports/images/test-user/test_1792800903197.jpg", size: 25, modified: "2026-10-24T00:15:04.000Z" },
    { key: "reports/images/test-user/test_1792800893923.jpg", size: 25, modified: "2026-10-24T00:14:55.000Z" },
    { key: "reports/images/test_checksum.jpg", size: 22, modified: "2026-10-21T10:16:09.000Z" },
    { key: "reports/images/test_citizen_4mo/1792577724419-test_unique_id-photo_terrain_4mo.jpg", size: 4194304, modified: "2026-10-21T10:15:26.000Z" },
    { key: "reports/images/test_upload_1792577072204.jpg", size: 21, modified: "2026-10-21T10:04:32.000Z" },
    { key: "publications/images/test-agent/1790280168998-test.jpg", size: 45, modified: "2026-09-24T20:02:49.000Z" },
    { key: "diagnostics/r2-real-test-1790274656568.txt", size: 29, modified: "2026-09-24T18:30:57.000Z" },
    { key: "test-diagnostic-1790266107867.txt", size: 26, modified: "2026-09-24T16:08:29.000Z" }
  ],
  firestoreScanSummary: {
    incidentsChecked: 17,
    publicationsChecked: 10,
    commentsChecked: 0,
    sosAlertsChecked: 5,
    sharedLocationsChecked: 5,
    notificationsChecked: 3,
    founderNotificationsChecked: 3,
    alertsChecked: 15,
    usersChecked: 12,
    remoteMatchingCount: 0,
    note: "Aucun document distant dans Firestore ne contient actuellement 'Test Signalement' ou 'Palmerale'. Les documents encore visibles sur le téléphone proviennent du cache local persistant (localStorage afrisos_incidents_v2 / afrisos_publications_v1 et IndexedDB afrisos_offline_db)."
  }
};

fs.writeFileSync(path.resolve(process.cwd(), 'test_signalements_backup.json'), JSON.stringify(backupData, null, 2), 'utf8');
console.log('Saved updated test_signalements_backup.json');
