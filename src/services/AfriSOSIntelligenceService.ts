import { 
  Partner, 
  MatchingCriteria, 
  MatchingResult, 
  ServiceCategory, 
  RequestUrgency 
} from '../types';
import { PartnerMatchingService } from './PartnerMatchingService';

export interface AfriSOSIntelligenceRequestContext {
  serviceCategory: ServiceCategory | string;
  urgency: RequestUrgency;
  userLocation?: {
    lat: number;
    lng: number;
    address?: string;
  };
  timeContext?: string;
  relatedIncidentId?: string;
  userConstraints?: {
    verifiedOnly?: boolean;
    maxDistanceKm?: number;
  };
}

export class AfriSOSIntelligenceService {
  /**
   * Evaluates a service request through the deterministic AfriSOS Intelligence Engine Foundation
   */
  static async evaluateServiceMatching(
    context: AfriSOSIntelligenceRequestContext,
    customCandidates?: Partner[]
  ): Promise<MatchingResult> {
    const criteria: MatchingCriteria = {
      category: context.serviceCategory,
      lat: context.userLocation?.lat,
      lng: context.userLocation?.lng,
      urgency: context.urgency,
      userConstraints: context.userConstraints,
      timeContext: context.timeContext || new Date().toISOString()
    };

    // Execute sovereign deterministic engine
    return PartnerMatchingService.findSmartMatches(criteria, customCandidates);
  }
}
