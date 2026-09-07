export interface DeploymentAuditLog {
  id?: string;
  targetType: 'MODULE' | 'COUNTRY' | 'SYSTEM';
  targetId: string;
  targetName: string;
  action: string;
  previousValue: string | Record<string, any>;
  newValue: string | Record<string, any>;
  founderEmail: string;
  timestamp: string;
  details?: string;
}
