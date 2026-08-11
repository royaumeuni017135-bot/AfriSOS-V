import { ServiceModel, Partner, ServiceCategory, RequestUrgency, MatchingResult } from '../types';
import { ServiceCatalogService } from './ServiceCatalogService';
import { AfriSOSIntelligenceService } from './AfriSOSIntelligenceService';

export class ServiceDiscoveryService {
  /**
   * Discovers available services globally
   */
  static async discoverServices(): Promise<ServiceModel[]> {
    return ServiceCatalogService.getActiveServices();
  }

  /**
   * Discovers relevant partners for a specific service using AfriSOS Intelligence Foundation
   */
  static async discoverSmartPartnersForService(
    category: ServiceCategory | string,
    lat?: number,
    lng?: number,
    urgency: RequestUrgency = 'NORMAL',
    radiusKm: number = 10
  ): Promise<MatchingResult> {
    return AfriSOSIntelligenceService.evaluateServiceMatching({
      serviceCategory: category,
      urgency,
      userLocation: (lat !== undefined && lng !== undefined) ? { lat, lng } : undefined
    });
  }

  /**
   * Legacy simple array wrapper for backwards compatibility
   */
  static async discoverPartnersForService(
    category: ServiceCategory | string,
    lat: number,
    lng: number,
    radiusKm: number = 15
  ): Promise<Partner[]> {
    const res = await this.discoverSmartPartnersForService(category, lat, lng, 'NORMAL', radiusKm);
    return res.matches.map(m => m.partner);
  }
}
