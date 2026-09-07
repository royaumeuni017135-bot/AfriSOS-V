export type CountryStatus = 'ACTIVE' | 'INACTIVE' | 'COMING_SOON' | 'MAINTENANCE' | 'HIDDEN' | 'ERROR';

export interface CountryConfig {
  code: string;
  name: string;
  flag: string;
  phoneCode: string;
  status: CountryStatus;
  active: boolean;
  isCitizenVisible?: boolean;
  statusBadge?: string;
  region?: string;
  availableCitiesCount?: number;
  announcement?: string;
  updatedAt?: string;
  updatedBy?: string;
}
