/**
 * Sentinel Program Recruitment & Eligibility Configuration
 */

// Beta mode flag: Set to false to show "Bientôt disponible" announcement card to regular citizens.
// Set to true to open eligibility progress bars and candidate application form to all citizens.
export const SENTINEL_APPLICATIONS_OPEN = false;

// The 4 mandatory eligibility thresholds for a citizen to access the application form
export const SENTINEL_ELIGIBILITY_THRESHOLDS = {
  minReports: 20,           // At least 20 published reports (totalReports >= 20)
  minConfirmed: 15,         // At least 15 confirmed reports (usefulIncidentsCount or confirmedReports >= 15)
  minTrustScore: 70,        // Global Trust Score >= 70%
  minAccountAgeDays: 15     // Account created at least 15 days ago
};

export interface CitizenEligibilityStatus {
  isEligible: boolean;
  totalReports: { current: number; required: number; met: boolean };
  confirmedReports: { current: number; required: number; met: boolean };
  trustScore: { current: number; required: number; met: boolean };
  accountAgeDays: { current: number; required: number; met: boolean };
}

/**
 * Calculates eligibility status for a given user
 */
export function checkSentinelEligibility(user: {
  totalReports?: number;
  usefulIncidentsCount?: number;
  totalConfirmations?: number;
  trustScore?: number;
  createdAt?: string;
  createdAtTimestamp?: number;
}): CitizenEligibilityStatus {
  const currentReports = user.totalReports || 0;
  const currentConfirmed = Math.max(user.usefulIncidentsCount || 0, user.totalConfirmations || 0);
  const currentTrust = user.trustScore || 10;

  // Account age in days (default to 30 days if no createdAt available, or calculate from createdAt)
  let ageDays = 30;
  if (user.createdAt) {
    const createdTime = new Date(user.createdAt).getTime();
    if (!isNaN(createdTime)) {
      ageDays = Math.floor((Date.now() - createdTime) / (1000 * 60 * 60 * 24));
    }
  } else if (user.createdAtTimestamp) {
    ageDays = Math.floor((Date.now() - user.createdAtTimestamp) / (1000 * 60 * 60 * 24));
  }

  const reportsMet = currentReports >= SENTINEL_ELIGIBILITY_THRESHOLDS.minReports;
  const confirmedMet = currentConfirmed >= SENTINEL_ELIGIBILITY_THRESHOLDS.minConfirmed;
  const trustMet = currentTrust >= SENTINEL_ELIGIBILITY_THRESHOLDS.minTrustScore;
  const ageMet = ageDays >= SENTINEL_ELIGIBILITY_THRESHOLDS.minAccountAgeDays;

  return {
    isEligible: reportsMet && confirmedMet && trustMet && ageMet,
    totalReports: {
      current: currentReports,
      required: SENTINEL_ELIGIBILITY_THRESHOLDS.minReports,
      met: reportsMet
    },
    confirmedReports: {
      current: currentConfirmed,
      required: SENTINEL_ELIGIBILITY_THRESHOLDS.minConfirmed,
      met: confirmedMet
    },
    trustScore: {
      current: currentTrust,
      required: SENTINEL_ELIGIBILITY_THRESHOLDS.minTrustScore,
      met: trustMet
    },
    accountAgeDays: {
      current: ageDays,
      required: SENTINEL_ELIGIBILITY_THRESHOLDS.minAccountAgeDays,
      met: ageMet
    }
  };
}
