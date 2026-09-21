import { EmergencyContact } from '../types';
import { UserRepository } from './UserRepository';

const CONTACTS_STORAGE_KEY = 'afrisos_emergency_contacts_v1';

export class EmergencyContactRepository {
  static getAll(): EmergencyContact[] {
    try {
      const user = UserRepository.get();
      if (user.emergencyContacts && user.emergencyContacts.length > 0) {
        return user.emergencyContacts;
      }
      
      const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
      if (!raw) {
        return [];
      }
      return JSON.parse(raw);
    } catch {
      return [];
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
