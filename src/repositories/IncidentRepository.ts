import { Incident, ConfidenceStatus } from '../types';
import { INITIAL_INCIDENTS } from '../data/mockData';
import { processAndFilterIncidents } from '../services/IncidentExpirationService';

const INCIDENTS_STORAGE_KEY = 'afrisos_incidents_v1';
const DEMO_INIT_KEY = 'afrisos_demo_initialized_v1';

export class IncidentRepository {
  static getAll(): Incident[] {
    try {
      const raw = localStorage.getItem(INCIDENTS_STORAGE_KEY);
      if (!raw) {
        this.saveAll(INITIAL_INCIDENTS);
        localStorage.setItem(DEMO_INIT_KEY, 'true');
        return INITIAL_INCIDENTS;
      }
      return JSON.parse(raw);
    } catch {
      return INITIAL_INCIDENTS;
    }
  }

  static getActive(): Incident[] {
    const all = this.getAll();
    const { activeIncidents } = processAndFilterIncidents(all);
    return activeIncidents;
  }

  static saveAll(incidents: Incident[]): void {
    try {
      localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(incidents));
    } catch (e) {
      console.error('Failed to save incidents repository', e);
    }
  }

  static add(incident: Incident): Incident[] {
    const all = this.getAll();
    const updated = [incident, ...all];
    this.saveAll(updated);
    return updated;
  }

  static update(incidentId: string, updates: Partial<Incident>): Incident[] {
    const all = this.getAll();
    const updated = all.map(inc => inc.id === incidentId ? { ...inc, ...updates, updatedAt: new Date().toISOString() } : inc);
    this.saveAll(updated);
    return updated;
  }

  static resetDemoData(): Incident[] {
    this.saveAll(INITIAL_INCIDENTS);
    return INITIAL_INCIDENTS;
  }
}
