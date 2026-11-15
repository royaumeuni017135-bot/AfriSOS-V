import { 
  Partner, 
  MatchingCriteria, 
  PartnerMatchScore, 
  MatchingResult, 
  RequestUrgency 
} from '../types';
import { DEFAULT_PARTNER_PLANS, normalizePartnerPlansConfig, resolveEffectivePlanId } from '../shared/partnerPlans';
import { PartnerService } from './PartnerService';

export class PartnerMatchingService {
  /**
   * Main entry point: Smart Deterministic Partner Matching Engine (C7.2)
   */
  static async findSmartMatches(
    criteria: MatchingCriteria,
    allCandidates?: Partner[]
  ): Promise<MatchingResult> {
    // 1. Retrieve partners if not passed directly
    const candidatePool = allCandidates || await PartnerService.getAllPartners();
    
    // 2. Perform zone expansion levels (Level 1: 5km, Level 2: 15km, Level 3: 35km, Level 4: 75km)
    let expansionLevel: 1 | 2 | 3 | 4 = 1;
    let baseRadius = criteria.radiusKm || 5;
    let currentRadius = baseRadius;
    
    let eligibleCandidates = this.filterEligibleCandidates(candidatePool, criteria);

    // Filter by radius if location is provided
    let levelMatches = this.filterByDistance(eligibleCandidates, criteria, currentRadius);

    if (levelMatches.length === 0 && criteria.lat !== undefined && criteria.lng !== undefined) {
      // Level 2: Expand to 15km
      expansionLevel = 2;
      currentRadius = Math.max(15, baseRadius * 2);
      levelMatches = this.filterByDistance(eligibleCandidates, criteria, currentRadius);

      if (levelMatches.length === 0) {
        // Level 3: Expand to 35km (City)
        expansionLevel = 3;
        currentRadius = 35;
        levelMatches = this.filterByDistance(eligibleCandidates, criteria, currentRadius);

        if (levelMatches.length === 0) {
          // Level 4: Expand to 75km (Region)
          expansionLevel = 4;
          currentRadius = 75;
          levelMatches = this.filterByDistance(eligibleCandidates, criteria, currentRadius);
        }
      }
    }

    // If still no matches found after expansion or pool empty
    if (levelMatches.length === 0) {
      return {
        matches: [],
        confidence: criteria.lat && criteria.lng ? 40 : 20,
        expansionLevel,
        expandedRadiusKm: currentRadius,
        totalCandidatesEvaluated: candidatePool.length,
        eligibleCandidatesCount: eligibleCandidates.length,
        fallbackTriggered: true,
        explanation: 'Aucun partenaire disponible actuellement dans cette zone. Vous pouvez réessayer, élargir la zone ou être notifié dès qu\'un partenaire se connecte.'
      };
    }

    // 3. Calculate scores for each eligible candidate
    const scoredMatches: PartnerMatchScore[] = levelMatches.map(partner => {
      let distanceKm: number | null = null;
      let distanceUnavailable = true;

      if (
        criteria.lat !== undefined && 
        criteria.lng !== undefined && 
        partner.location && 
        typeof partner.location.lat === 'number' && 
        typeof partner.location.lng === 'number'
      ) {
        distanceKm = this.calculateHaversineDistanceKm(
          criteria.lat,
          criteria.lng,
          partner.location.lat,
          partner.location.lng
        );
        distanceUnavailable = false;
      }

      const scored = this.calculatePartnerScore(partner, criteria, distanceKm, distanceUnavailable);
      // Les offres payantes (Pro, Premium) donnent un léger avantage de classement, sans jamais passer devant la proximité et la fiabilité.
      const planId = resolveEffectivePlanId(partner as any, normalizePartnerPlansConfig(DEFAULT_PARTNER_PLANS));
      const boost = DEFAULT_PARTNER_PLANS.plans[planId].rankingBoost * 0.3;
      if (boost > 0) scored.totalScore = Math.min(100, scored.totalScore + boost);
      return scored;
    });

    // 4. Rank candidates by totalScore (descending)
    scoredMatches.sort((a, b) => b.totalScore - a.totalScore);

    // Assign ranking labels
    scoredMatches.forEach((m, idx) => {
      if (idx === 0) {
        m.recommendedTag = '#1 Recommandé';
      } else if (idx === 1) {
        m.recommendedTag = '#2 Option recommandée';
      } else if (idx === 2) {
        m.recommendedTag = '#3 Option alternative';
      }
    });

    // Calculate overall matching engine confidence
    const avgConfidence = Math.round(
      scoredMatches.reduce((acc, curr) => acc + curr.confidenceLevel, 0) / scoredMatches.length
    );

    let levelLabel = expansionLevel === 1 ? 'Zone immédiate' : expansionLevel === 2 ? 'Zone élargie (15km)' : expansionLevel === 3 ? 'Échelle ville (35km)' : 'Échelle régionale (75km)';

    return {
      matches: scoredMatches,
      confidence: avgConfidence,
      expansionLevel,
      expandedRadiusKm: currentRadius,
      totalCandidatesEvaluated: candidatePool.length,
      eligibleCandidatesCount: levelMatches.length,
      fallbackTriggered: false,
      explanation: `${levelMatches.length} partenaire(s) trouvé(s) (${levelLabel}). Classement déterministe basé sur l'urgence ${criteria.urgency || 'NORMAL'}, la proximité et la fiabilité.`
    };
  }

  /**
   * Legacy simple wrapper for backwards compatibility
   */
  static async findMatches(criteria: MatchingCriteria): Promise<Partner[]> {
    const res = await this.findSmartMatches(criteria);
    return res.matches.map(m => m.partner);
  }

  /**
   * Mandatory Pre-scoring Candidate Filter
   * Eliminates SUSPENDED/REJECTED partners, wrong categories, and OFFLINE partners.
   */
  public static filterEligibleCandidates(
    candidates: Partner[],
    criteria: MatchingCriteria
  ): Partner[] {
    return candidates.filter(p => {
      // Rule 0: Exclude demonstration partners from matching
      if (p.isDemo) {
        return false;
      }

      // Rule 1: Exclude SUSPENDED or REJECTED
      if (p.status === 'SUSPENDED' || p.status === 'REJECTED') {
        return false;
      }

      // Rule 2: Must offer requested category
      if (criteria.category) {
        const hasCategory = p.serviceCategories && p.serviceCategories.some(
          cat => cat.toUpperCase() === criteria.category.toUpperCase()
        );
        if (!hasCategory) return false;
      }

      // Rule 3: Availability check - OFFLINE cannot be proposed for immediate intervention
      if (p.availability === 'OFFLINE') {
        return false;
      }

      // Rule 4: User verification constraint
      if (criteria.userConstraints?.verifiedOnly && p.verificationStatus !== 'VERIFIED') {
        return false;
      }

      return true;
    });
  }

  /**
   * Distance filter for expansion levels
   */
  private static filterByDistance(
    candidates: Partner[],
    criteria: MatchingCriteria,
    radiusKm: number
  ): Partner[] {
    if (criteria.lat === undefined || criteria.lng === undefined) {
      return candidates; // If no user location provided, return candidates (distanceUnavailable mode)
    }

    return candidates.filter(p => {
      if (!p.location || typeof p.location.lat !== 'number' || typeof p.location.lng !== 'number') {
        return true; // Keep candidate in list, but distanceUnavailable will be true
      }
      const dist = this.calculateHaversineDistanceKm(
        criteria.lat!,
        criteria.lng!,
        p.location.lat,
        p.location.lng
      );
      return dist <= radiusKm;
    });
  }

  /**
   * Core Deterministic Scoring Function: calculatePartnerScore()
   */
  public static calculatePartnerScore(
    partner: Partner,
    criteria: MatchingCriteria,
    distanceKm: number | null,
    distanceUnavailable: boolean
  ): PartnerMatchScore {
    const urgency: RequestUrgency = criteria.urgency || 'NORMAL';
    const explanations: string[] = [];

    // --- 1. AVAILABILITY SCORE (0-100) ---
    let availabilityScore = 0;
    if (partner.availability === 'AVAILABLE') {
      availabilityScore = 100;
      explanations.push('• Disponible immédiatement pour intervention');
    } else if (partner.availability === 'BUSY') {
      availabilityScore = 25;
      explanations.push('• En cours d\'intervention (disponibilité sous réserve)');
    } else {
      availabilityScore = 0;
    }

    // --- 2. DISTANCE SCORE (0-100) ---
    let distanceScore = 50; // default if unavailable
    if (distanceUnavailable || distanceKm === null) {
      distanceScore = 50;
      explanations.push('• Distance non disponible (position utilisateur ou partenaire non communiquée)');
    } else {
      // Rounded for clean output
      const distFormatted = distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`;
      if (distanceKm <= 2) {
        distanceScore = 100;
        explanations.push(`• Extrêmement proche (${distFormatted})`);
      } else if (distanceKm <= 5) {
        distanceScore = 88;
        explanations.push(`• Proche de votre position (${distFormatted})`);
      } else if (distanceKm <= 10) {
        distanceScore = 72;
        explanations.push(`• À distance raisonnable (${distFormatted})`);
      } else if (distanceKm <= 20) {
        distanceScore = 50;
        explanations.push(`• Dans la zone élargie (${distFormatted})`);
      } else if (distanceKm <= 40) {
        distanceScore = 30;
        explanations.push(`• Distance importante (${distFormatted})`);
      } else {
        distanceScore = 10;
        explanations.push(`• Hors de la zone immédiate (${distFormatted})`);
      }
    }

    // --- 3. VERIFICATION SCORE (0-100) ---
    let verificationScore = 20;
    if (partner.verificationStatus === 'VERIFIED') {
      verificationScore = 100;
      explanations.push('• Prestataire enregistré');
    } else if (partner.verificationStatus === 'PENDING') {
      verificationScore = 45;
      explanations.push('• Profil prestataire en cours de vérification');
    } else {
      verificationScore = 20;
      explanations.push('• Prestataire non vérifié (vigilance standard)');
    }

    // --- 4. TRUST SCORE (0-100) ---
    const trustScorePart = Math.max(0, Math.min(100, partner.trustScore || 50));
    if (trustScorePart >= 80) {
      explanations.push(`• Indice de confiance très élevé (${trustScorePart}/100)`);
    } else if (trustScorePart >= 60) {
      explanations.push(`• Indice de confiance satisfaisant (${trustScorePart}/100)`);
    }

    // --- 5. RATING SCORE (Bayesian Weighted Average) ---
    // Bayesian formula: (v * R + m * C) / (v + m)
    // v = reviewCount, R = rating, m = 5 (prior reviews weight), C = 4.2 (global baseline)
    const v = partner.reviewCount || (partner.rating ? 1 : 0);
    const R = partner.rating || 3.5;
    const m = 5;
    const C = 4.2;
    const bayesianRating = v > 0 ? (v * R + m * C) / (v + m) : C;
    const ratingScore = Math.min(100, Math.round((bayesianRating / 5) * 100));

    if (v >= 5 && R >= 4.5) {
      explanations.push(`• Très bien évalué par la communauté (${R.toFixed(1)}/5 sur ${v} avis)`);
    } else if (v > 0) {
      explanations.push(`• Note de satisfaction : ${R.toFixed(1)}/5 (${v} avis)`);
    }

    // --- 6. HISTORICAL RELIABILITY SCORE (0-100) ---
    let reliabilityScore = 50;
    if (
      partner.acceptanceRate !== undefined || 
      partner.cancellationRate !== undefined || 
      partner.avgResponseTimeMins !== undefined
    ) {
      const acc = partner.acceptanceRate !== undefined ? partner.acceptanceRate : 80;
      const cancPen = partner.cancellationRate !== undefined ? partner.cancellationRate * 1.5 : 10;
      const respBonus = partner.avgResponseTimeMins !== undefined && partner.avgResponseTimeMins <= 5 ? 15 : 0;
      
      reliabilityScore = Math.max(0, Math.min(100, Math.round(acc - cancPen + respBonus)));
      if (partner.avgResponseTimeMins !== undefined && partner.avgResponseTimeMins <= 5) {
        explanations.push(`• Temps de réponse moyen estimé : ~${partner.avgResponseTimeMins} min`);
      }
    }

    // --- 7. WEIGHT DISTRIBUTION BASED ON URGENCY & SERVICE CATEGORY ---
    let weights = {
      availability: 0.25,
      distance: 0.25,
      verification: 0.20,
      trust: 0.15,
      rating: 0.10,
      reliability: 0.05
    };

    if (urgency === 'CRITICAL') {
      weights = {
        availability: 0.35,
        distance: 0.35,
        verification: 0.15,
        trust: 0.10,
        rating: 0.05,
        reliability: 0.0
      };
      explanations.unshift('⚡ Recommandation priorisée pour l\'URGENCE CRITIQUE');
    } else if (urgency === 'HIGH') {
      weights = {
        availability: 0.30,
        distance: 0.30,
        verification: 0.15,
        trust: 0.15,
        rating: 0.08,
        reliability: 0.02
      };
    } else if (urgency === 'LOW') {
      weights = {
        availability: 0.15,
        distance: 0.15,
        verification: 0.25,
        trust: 0.20,
        rating: 0.15,
        reliability: 0.10
      };
    }

    // Category-specific weight tuning
    const cat = (criteria.category || '').toUpperCase();
    if (['AUTO_ASSISTANCE', 'MOTO_ASSISTANCE', 'TOWING', 'EMERGENCY_ASSISTANCE', 'TIRE_SERVICE', 'BATTERY'].includes(cat)) {
      // Rapid field intervention needs high proximity & availability
      weights.distance += 0.05;
      weights.availability += 0.05;
      weights.rating = Math.max(0, weights.rating - 0.10);
    } else if (['PHARMACY', 'MEDICAL', 'SECURITY'].includes(cat)) {
      // High regulatory / trust requirements
      weights.verification += 0.05;
      weights.trust += 0.05;
      weights.distance = Math.max(0, weights.distance - 0.10);
    } else if (['MECHANIC', 'ELECTRICIAN', 'PLUMBER', 'LOCKSMITH'].includes(cat)) {
      // Skill and rating matter heavily
      weights.rating += 0.05;
      weights.reliability += 0.05;
      weights.distance = Math.max(0, weights.distance - 0.10);
    }

    // --- 8. TOTAL WEIGHTED SCORE COMPUTATION ---
    const rawTotal = (
      availabilityScore * weights.availability +
      distanceScore * weights.distance +
      verificationScore * weights.verification +
      trustScorePart * weights.trust +
      ratingScore * weights.rating +
      reliabilityScore * weights.reliability
    );

    const totalScore = Math.max(0, Math.min(100, Math.round(rawTotal)));

    // --- 9. CONFIDENCE LEVEL OF THIS INDIVIDUAL MATCH ---
    let confidenceLevel = 90;
    if (distanceUnavailable) confidenceLevel -= 25;
    if (partner.verificationStatus !== 'VERIFIED') confidenceLevel -= 15;
    if (partner.availability === 'BUSY') confidenceLevel -= 10;
    confidenceLevel = Math.max(20, Math.min(95, confidenceLevel));

    return {
      partner,
      totalScore,
      distanceKm,
      distanceUnavailable,
      scoreBreakdown: {
        availabilityScore,
        distanceScore,
        verificationScore,
        trustScorePart,
        ratingScore,
        reliabilityScore
      },
      explanations,
      confidenceLevel
    };
  }

  /**
   * Precise Haversine Distance Calculation (in km)
   */
  public static calculateHaversineDistanceKm(
    lat1: number, 
    lon1: number, 
    lat2: number, 
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * 
      Math.sin(dLon / 2) * Math.sin(dLon / 2); 
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
    return Math.round((R * c) * 10) / 10; // Rounded to 1 decimal place
  }
}
