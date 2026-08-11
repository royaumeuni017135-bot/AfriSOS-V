import { ServiceModel, ServiceCategory } from '../types';

const SERVICE_CATALOG: ServiceModel[] = [
  { serviceId: 's_auto', category: 'AUTO_ASSISTANCE', name: 'Assistance Auto', description: 'Dépannage automobile rapide, batterie & carburant', icon: 'Car', status: 'ACTIVE' },
  { serviceId: 's_towing', category: 'TOWING', name: 'Remorquage Express', description: 'Remorquage plateau & treuil professionnel 24/7', icon: 'Truck', status: 'ACTIVE' },
  { serviceId: 's_mechanic', category: 'MECHANIC', name: 'Mécanicien à Domicile', description: 'Diagnostic & réparation mécanique sur place', icon: 'Wrench', status: 'ACTIVE' },
  { serviceId: 's_tire', category: 'TIRE_SERVICE', name: 'Service Pneus & Crevaison', description: 'Réparation de pneu, gonflage & changement de roue', icon: 'Disc', status: 'ACTIVE' },
  { serviceId: 's_battery', category: 'BATTERY', name: 'Remplacement Batterie', description: 'Test de charge, booster 12V/24V & remplacement', icon: 'Zap', status: 'ACTIVE' },
  { serviceId: 's_locksmith', category: 'LOCKSMITH', name: 'Serrurerie & Ouverture', description: 'Ouverture de portière de véhicule ou domicile bloqué', icon: 'Key', status: 'ACTIVE' },
  { serviceId: 's_moto', category: 'MOTO_ASSISTANCE', name: 'Assistance Deux-Roues', description: 'Dépannage & remorquage adapté aux motos et scooters', icon: 'Bike', status: 'ACTIVE' },
  { serviceId: 's_fuel', category: 'FUEL', name: 'Livraison Carburant', description: 'Livraison d\'urgence d\'essence ou gazole sur route', icon: 'Fuel', status: 'ACTIVE' },
  { serviceId: 's_pharmacy', category: 'PHARMACY', name: 'Pharmacie de Garde', description: 'Livraison de médicaments urgents 24/7', icon: 'Cross', status: 'ACTIVE' },
  { serviceId: 's_medical', category: 'MEDICAL', name: 'Assistance Médicale / Secours', description: 'Orientation médicale & premiers secours d\'urgence', icon: 'Stethoscope', status: 'ACTIVE' },
  { serviceId: 's_security', category: 'SECURITY', name: 'Sécurité & Escorte', description: 'Intervention de sécurité rapprochée & patrouille', icon: 'Shield', status: 'ACTIVE' },
  { serviceId: 's_driver', category: 'DRIVER', name: 'Chauffeur Privé Sobriété', description: 'Remplacement de chauffeur sur véhicule client', icon: 'UserCheck', status: 'ACTIVE' },
  { serviceId: 's_vtc', category: 'VTC', name: 'VTC & Transport Sécurisé', description: 'Véhicule avec chauffeur vérifié AfriSOS', icon: 'Navigation', status: 'ACTIVE' },
  { serviceId: 's_electrician', category: 'ELECTRICIAN', name: 'Électricien Urgence', description: 'Dépannage électrique rapide', icon: 'Zap', status: 'ACTIVE' },
  { serviceId: 's_plumber', category: 'PLUMBER', name: 'Plomberie Urgence', description: 'Intervention fuite d\'eau & débouchage', icon: 'Droplet', status: 'ACTIVE' },
];

export class ServiceCatalogService {
  static async getActiveServices(): Promise<ServiceModel[]> {
    return SERVICE_CATALOG.filter(s => s.status === 'ACTIVE');
  }

  static async getServicesByCategory(category: ServiceCategory): Promise<ServiceModel[]> {
    return SERVICE_CATALOG.filter(s => s.category === category && s.status === 'ACTIVE');
  }

  static async getServiceById(serviceId: string): Promise<ServiceModel | undefined> {
    return SERVICE_CATALOG.find(s => s.serviceId === serviceId);
  }
}
