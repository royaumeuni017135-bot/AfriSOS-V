import { EmergencyContact } from '../types';
import { UserRepository } from './UserRepository';

const CONTACTS_STORAGE_KEY = 'afrisos_emergency_contacts_v1';

const DEFAULT_DEMO_CONTACTS: EmergencyContact[] = [
  {
    id: 'cnt_001',
    name: 'Maman',
    relation: 'Mère',
    phone: '+225 07 00 11 22 33',
    whatsappEnabled: true
  },
  {
    id: 'cnt_002',
    name: 'Papa',
    relation: 'Père',
    phone: '+225 05 44 55 66 77',
    whatsappEnabled: true
  }
];

export class EmergencyContactRepository {
  static getAll(): EmergencyContact[] {
    try {
      const user = UserRepository.get();
      if (user.emergencyContacts && user.emergencyContacts.length > 0) {
        return user.emergencyContacts;
      }
      
      const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
      if (!raw) {
        this.saveAll(DEFAULT_DEMO_CONTACTS);
        return DEFAULT_DEMO_CONTACTS;
      }
      return JSON.parse(raw);
    } catch {
      return DEFAULT_DEMO_CONTACTS;
    }
  }

  static saveAll(contacts: EmergencyContact[]): void {
    try {
      localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
      const user = UserRepository.get();
      user.emergencyContacts = contacts;
      UserRepository.save(user);
    } catch (e) {
      console.error('[EmergencyContactRepository] Failed to save contacts:', e);
    }
  }

  static add(contact: Omit<EmergencyContact, 'id'>): EmergencyContact[] {
    const contacts = this.getAll();
    const newContact: EmergencyContact = {
      ...contact,
      id: `cnt_${Date.now()}`
    };
    const updated = [newContact, ...contacts];
    this.saveAll(updated);
    return updated;
  }

  static remove(id: string): EmergencyContact[] {
    const contacts = this.getAll();
    const updated = contacts.filter(c => c.id !== id);
    this.saveAll(updated);
    return updated;
  }
}
