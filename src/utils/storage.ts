import { Incident, SentinelleUser, FavoritePlace, NotificationItem, RiskLevel } from '../types';
import { INITIAL_INCIDENTS, CURRENT_USER, INITIAL_FAVORITES, INITIAL_NOTIFICATIONS } from '../data/mockData';

const INCIDENTS_KEY = 'afrisos_incidents_v1';
const USER_KEY = 'afrisos_user_v1';
const FAVORITES_KEY = 'afrisos_favorites_v1';
const NOTIFS_KEY = 'afrisos_notifs_v1';
const THEME_KEY = 'afrisos_theme_v1';

export function getStoredIncidents(): Incident[] {
  try {
    const raw = localStorage.getItem(INCIDENTS_KEY);
    if (!raw) {
      localStorage.setItem(INCIDENTS_KEY, JSON.stringify(INITIAL_INCIDENTS));
      return INITIAL_INCIDENTS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_INCIDENTS;
  }
}

export function saveIncidents(incidents: Incident[]): void {
  try {
    localStorage.setItem(INCIDENTS_KEY, JSON.stringify(incidents));
  } catch (e) {
    console.error('Failed to save incidents', e);
  }
}

export function getStoredUser(): SentinelleUser {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) {
      localStorage.setItem(USER_KEY, JSON.stringify(CURRENT_USER));
      return CURRENT_USER;
    }
    return JSON.parse(raw);
  } catch {
    return CURRENT_USER;
  }
}

export function saveUser(user: SentinelleUser): void {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch (e) {
    console.error('Failed to save user', e);
  }
}

export function getStoredFavorites(): FavoritePlace[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(INITIAL_FAVORITES));
      return INITIAL_FAVORITES;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_FAVORITES;
  }
}

export function saveFavorites(favs: FavoritePlace[]): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs));
  } catch (e) {
    console.error('Failed to save favorites', e);
  }
}

export function getStoredNotifications(): NotificationItem[] {
  try {
    const raw = localStorage.getItem(NOTIFS_KEY);
    if (!raw) {
      localStorage.setItem(NOTIFS_KEY, JSON.stringify(INITIAL_NOTIFICATIONS));
      return INITIAL_NOTIFICATIONS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_NOTIFICATIONS;
  }
}

export function saveNotifications(notifs: NotificationItem[]): void {
  try {
    localStorage.setItem(NOTIFS_KEY, JSON.stringify(notifs));
  } catch (e) {
    console.error('Failed to save notifications', e);
  }
}

export function getStoredTheme(): 'dark' | 'light' {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (e) {
    console.error('Failed to save theme', e);
  }
}

export function addIncident(newIncidentData: Omit<Incident, 'id' | 'createdAt' | 'updatedAt' | 'confidenceStatus' | 'confirmationsCount' | 'contestationsCount' | 'authorName' | 'authorAvatar' | 'authorLevel'>): Incident {
  const incidents = getStoredIncidents();
  const currentUser = getStoredUser();

  const newIncident: Incident = {
    ...newIncidentData,
    id: `inc_${Date.now()}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    confidenceStatus: 'en_verification',
    confirmationsCount: 1,
    contestationsCount: 0,
    userVoted: 'confirm',
    authorName: currentUser.name,
    authorAvatar: currentUser.avatar,
    authorLevel: currentUser.level
  };

  const updatedIncidents = [newIncident, ...incidents];
  saveIncidents(updatedIncidents);

  // Update user state (+50 points, +1 report, recalculate trust score)
  const updatedUser: SentinelleUser = {
    ...currentUser,
    points: currentUser.points + 50,
    totalReports: currentUser.totalReports + 1,
    trustScore: Math.min(100, currentUser.trustScore + 1)
  };
  saveUser(updatedUser);

  // Add notification
  const notifs = getStoredNotifications();
  const newNotif: NotificationItem = {
    id: `notif_${Date.now()}`,
    title: '🎉 +50 Points ! Signalement publié',
    message: `Votre signalement "${newIncident.title}" est en cours de vérification par la communauté.`,
    timeAgo: 'À l\'instant',
    type: 'community',
    read: false,
    incidentId: newIncident.id,
    iconName: 'PlusCircle'
  };
  saveNotifications([newNotif, ...notifs]);

  return newIncident;
}

export function voteIncident(incidentId: string, voteType: 'confirm' | 'contest'): Incident[] {
  const incidents = getStoredIncidents();
  const currentUser = getStoredUser();

  const updated = incidents.map((inc) => {
    if (inc.id !== incidentId) return inc;

    let newConfirms = inc.confirmationsCount;
    let newContests = inc.contestationsCount;
    let newUserVote: 'confirm' | 'contest' | null = voteType;

    if (inc.userVoted === voteType) {
      // Toggle off
      newUserVote = null;
      if (voteType === 'confirm') newConfirms = Math.max(0, newConfirms - 1);
      else newContests = Math.max(0, newContests - 1);
    } else {
      // Switch or new vote
      if (inc.userVoted === 'confirm') newConfirms = Math.max(0, newConfirms - 1);
      if (inc.userVoted === 'contest') newContests = Math.max(0, newContests - 1);

      if (voteType === 'confirm') newConfirms += 1;
      else newContests += 1;
    }

    // Determine confidence status
    let confidence: Incident['confidenceStatus'] = 'en_verification';
    if (newConfirms >= 3 && newConfirms >= newContests * 2) {
      confidence = 'confirme';
    } else if (newContests >= 3 && newContests > newConfirms) {
      confidence = 'peu_fiable';
    }

    return {
      ...inc,
      confirmationsCount: newConfirms,
      contestationsCount: newContests,
      userVoted: newUserVote,
      confidenceStatus: confidence,
      updatedAt: new Date().toISOString()
    };
  });

  saveIncidents(updated);

  // Update user score
  if (voteType === 'confirm') {
    const updatedUser = {
      ...currentUser,
      points: currentUser.points + 10,
      totalConfirmations: currentUser.totalConfirmations + 1
    };
    saveUser(updatedUser);
  }

  return updated;
}

export function calculateGeneralRisk(incidents: Incident[]): { level: RiskLevel; label: string; color: string; countNear: number; interruptedRoutes: number; advice: string } {
  const activeIncidents = incidents.filter(i => i.confidenceStatus !== 'peu_fiable');
  const countNear = activeIncidents.length;
  const criticals = activeIncidents.filter(i => i.severity === 'critique' || i.severity === 'eleve');
  const interruptedRoutes = activeIncidents.filter(i => i.type === 'route_bloquee' || i.type === 'inondation' || i.type === 'accident').length;

  if (criticals.length >= 2 || countNear >= 6) {
    return {
      level: 'eleve',
      label: 'Risque Élevé',
      color: '#EF4444', // Red
      countNear,
      interruptedRoutes,
      advice: 'Prudence maximale requise. Évitez les déplacements non essentiels.'
    };
  } else if (criticals.length === 1 || countNear >= 3) {
    return {
      level: 'prudence',
      label: 'Prudence Recommandée',
      color: '#F97316', // Orange
      countNear,
      interruptedRoutes,
      advice: 'Plusieurs perturbations signalées. Vérifiez votre itinéraire sur la carte.'
    };
  } else if (countNear >= 1) {
    return {
      level: 'vigilance',
      label: 'Vigilance Modérée',
      color: '#EAB308', // Yellow
      countNear,
      interruptedRoutes,
      advice: 'Faible niveau d\'incident. Circulation fluide sur les axes majeurs.'
    };
  } else {
    return {
      level: 'faible',
      label: 'Risque Faible',
      color: '#10B981', // Green
      countNear: 0,
      interruptedRoutes: 0,
      advice: 'Situation calme autour de vous. Aucun danger majeur signalé.'
    };
  }
}

export function formatTimeAgo(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));

  if (diffMins < 1) return 'À l\'instant';
  if (diffMins < 60) return `Il y a ${diffMins} min`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  return `Il y a ${diffDays} j`;
}
