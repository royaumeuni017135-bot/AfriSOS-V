export type CountryStatus = 'ACTIVE' | 'INACTIVE' | 'COMING_SOON' | 'MAINTENANCE' | 'HIDDEN';

export interface CountryConfig {
  code: string;
  name: string;
  flag: string;
  phoneCode: string;
  status: CountryStatus;
  active: boolean;
  statusBadge?: string;
  region?: string;
  availableCitiesCount?: number;
  announcement?: string;
  updatedAt?: string;
  updatedBy?: string;
}
