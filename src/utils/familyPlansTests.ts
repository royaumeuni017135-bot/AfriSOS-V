export interface TestResult {
  name: string;
  expected: string;
  actual: string;
  passed: boolean;
  error?: string;
}

export async function runFamilyPlansTests(): Promise<TestResult[]> {
  // Tests désactivés par mesure de sécurité financière (Mission 7)
  // Les injections de solde locales sont interdites.
  return [];
}
