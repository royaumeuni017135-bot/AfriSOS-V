export type VerificationLevel = 'IDENTITY' | 'COMPANY';
export type VerificationStatus = 'SUBMITTED' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED';

export interface VerificationPaymentInfo {
  method: string;
  payerPhone: string;
  payerName: string;
  transactionRef: string;
  transferTimestamp: string;
  proofKey: string;
}

export interface VerificationIdentityInfo {
  legalName: string;
  idFrontKey: string;
  idBackKey: string;
  selfieKey: string;
}

export interface VerificationCompanyInfo {
  rccmNumber: string;
  rccmDocKey: string;
  nif?: string;
  vehicleDocKeys?: string[];
}

export interface VerificationChecklist {
  legalNameMatches: boolean;
  idDocumentValid: boolean;
  selfieMatchesId: boolean;
  rccmValidIfCompany: boolean;
  paymentVerified: boolean;
  businessInfoConsistent: boolean;
  noDuplicateRccm: boolean;
  termsAccepted: boolean;
}

export interface VerificationReviewInfo {
  reviewedBy: string;
  reviewedAt: string;
  decisionReason: string;
  noteToUser?: string;
}

export interface VerificationTimestamps {
  submittedAt: string;
  updatedAt: string;
  expiresAt?: string | null;
}

export interface VerificationRequest {
  id: string;
  businessId: string;
  ownerUid: string;
  level: VerificationLevel;
  status: VerificationStatus;
  isRenewal: boolean;
  feeXof: number;
  payment: VerificationPaymentInfo;
  identity: VerificationIdentityInfo;
  company?: VerificationCompanyInfo | null;
  rccmHash?: string | null;
  checklist: VerificationChecklist;
  review?: VerificationReviewInfo | null;
  timestamps: VerificationTimestamps;
}
