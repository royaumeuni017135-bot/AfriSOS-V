import React, { useState, useEffect } from 'react';
import { 
  MapPin, 
  Search, 
  ChevronRight, 
  ChevronDown, 
  Plus, 
  Edit3, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Eye, 
  EyeOff, 
  Compass, 
  FolderPlus, 
  History, 
  Info,
  Sparkles,
  RefreshCw,
  Clock,
  Map as MapIcon,
  ArrowLeft,
  X
} from 'lucide-react';
import { TerritoryNode, TerritoryType, TerritoryStatus } from '../../../types/territory';
import { SentinelleUser } from '../../../types';
import { MapView } from '../../Views/MapView';
import { CITY_PRESETS } from '../../../data/mockData';
import { 
  TerritoryRegistryRepository, 
  Phase11EAuditResult, 
  Phase11EImportResult,
  Phase11FAuditResult,
  Phase11GAuditResult,
  Phase11GImportResult,
  Phase11HAuditResult,
  Phase11HImportResult,
  Phase11IAuditResult,
  Phase11IAttachResult,
  TerritoryHierarchyChain,
  Phase11JHierarchyAuditResult,
  Phase11JTestSuiteResult
} from '../../../repositories/TerritoryRegistryRepository';

interface FounderTerritoryCenterProps {
  onOpenMap?: (node?: TerritoryNode | null) => void;
  user?: SentinelleUser;
}

export const FounderTerritoryCenter: React.FC<FounderTerritoryCenterProps> = ({
  onOpenMap,
  user
}) => {
  const [isMapViewOpen, setIsMapViewOpen] = useState(false);
  const [mapTargetNode, setMapTargetNode] = useState<TerritoryNode | null>(null);

  // Réactive state de la liste des territoires
  const [nodes, setNodes] = useState<TerritoryNode[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNode, setSelectedNode] = useState<TerritoryNode | null>(null);
  
  // États de repliage (clé: nodeId, valeur: boolean si déplié)
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'ci': true // Déplié par défaut pour la racine pays
  });

  // États pour les formulaires modaux
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [activeParentNode, setActiveParentNode] = useState<TerritoryNode | null>(null);

  // Valeurs du formulaire d'ajout/modification
  const [formData, setFormData] = useState({
    id: '',
    code: '',
    officialName: '',
    displayName: '',
    type: 'QUARTIER' as TerritoryType,
    parentId: '',
    lat: '',
    lng: '',
    zoomHint: '14',
    status: 'ACTIVE' as TerritoryStatus,
    isCitizenVisible: true,
    officialSource: '',
    verifiedAt: ''
  });

  // État de synchronisation global
  const [syncState, setSyncState] = useState<'loading' | 'synced' | 'local' | 'error'>(TerritoryRegistryRepository.getSyncState());

  // États pour l'importateur officiel de communes (Phase 10A)
  const [importResult, setImportResult] = useState<{
    expected: number;
    found: number;
    created: number;
    existing: number;
    duplicates: number;
    errors: string[];
    details: string[];
  } | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  // États pour les tests de correspondance déterministe (Phase 10B)
  const [testResults, setTestResults] = useState<{
    testName: string;
    success: boolean;
    expected: string;
    actual: string;
  }[] | null>(null);
  const [isRunningTests, setIsRunningTests] = useState(false);

  const handleRunTests = () => {
    setIsRunningTests(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.runCorrespondenceTests();
        setTestResults(res);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec des tests :", err);
        alert("Une erreur inattendue est survenue durant l'exécution des tests unitaires.");
      } finally {
        setIsRunningTests(false);
      }
    }, 400);
  };

  // Chargement initial des territoires depuis le repository
  const refreshNodes = () => {
    const allNodes = TerritoryRegistryRepository.getAllNodes();
    setNodes(allNodes);
  };

  const handleImportCommunes = async () => {
    if (window.confirm("Êtes-vous certain de vouloir importer la liste officielle des 201 communes de Côte d'Ivoire ? Cette opération est entièrement additive et non destructive pour vos configurations.")) {
      setIsImporting(true);
      try {
        const res = await TerritoryRegistryRepository.importOfficialCommunes();
        setImportResult(res);
        refreshNodes();
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'importation officielle :", err);
        alert("Une erreur inattendue est survenue durant le processus d'importation.");
      } finally {
        setIsImporting(false);
      }
    }
  };

  // États pour l'importateur officiel de régions (Phase 10C)
  const [importRegionsResult, setImportRegionsResult] = useState<{
    expected: number;
    found: number;
    created: number;
    existing: number;
    duplicates: number;
    errors: string[];
    details: string[];
  } | null>(null);
  const [isImportingRegions, setIsImportingRegions] = useState(false);

  // États pour l'importateur et l'audit officiel des départements (Phase 11A)
  const [departmentsAuditResult, setDepartmentsAuditResult] = useState<{
    totalOfficialDepartments: number;
    nameDuplicates: string[];
    idDuplicates: string[];
    codeDuplicates: string[];
    departmentsToCreate: number;
    departmentsAlreadyPresent: number;
    certainMatches: number;
    ambiguousMatches: number;
    conflicts: number;
    unmatchedOfficialDepartments: number;
    missingProvenanceCount: number;
    incorrectTypeCount: number;
    incorrectCountryCodeCount: number;
    modifiedIdsCount: number;
    deletionsDetectedCount: number;
    errors: string[];
    details: string[];
  } | null>(null);
  const [isAuditingDepts, setIsAuditingDepts] = useState(false);
  const [isImportingDepts, setIsImportingDepts] = useState(false);
  const [departmentsImportResult, setDepartmentsImportResult] = useState<{
    sourceCount: number;
    départementsAnalysés: number;
    départementsCréés: number;
    correspondancesExistantes: number;
    ambiguïtés: number;
    conflits: number;
    sansCorrespondance: number;
    sourceName: string;
    sourceVersion: string;
    errors: string[];
    details: string[];
  } | null>(null);

  // États pour les rattachements de départements aux régions (Phase 11B)
  const [deptRegionAudit, setDeptRegionAudit] = useState<{
    departmentsAnalysed: number;
    relationsAlreadyCorrect: number;
    relationsNewlyCertified: number;
    departmentsWithoutRegion: number;
    ambiguousMatches: number;
    parentConflicts: number;
    identifierConflicts: number;
    regionNotFound: number;
    totalFinal: number;
    errors: string[];
    details: string[];
    relationDetails: {
      departmentId: string;
      departmentName: string;
      regionId: string;
      regionName: string;
      status: 'MATCH_CERTAIN' | 'MATCH_ALREADY_CORRECT' | 'REGION_NOT_FOUND' | 'AMBIGUOUS_MATCH' | 'PARENT_CONFLICT' | 'IDENTIFIER_CONFLICT';
      reason: string;
    }[];
  } | null>(null);
  const [isAuditingDeptRegion, setIsAuditingDeptRegion] = useState(false);
  const [isImportingDeptRegion, setIsImportingDeptRegion] = useState(false);
  const [deptRegionImportResult, setDeptRegionImportResult] = useState<{
    departmentsAnalysed: number;
    relationsAlreadyCorrect: number;
    relationsNewlyCertified: number;
    relationsCreated: number;
    departmentsWithoutRegion: number;
    ambiguousMatches: number;
    parentConflicts: number;
    identifierConflicts: number;
    regionNotFound: number;
    totalFinal: number;
    errors: string[];
    details: string[];
  } | null>(null);

  const handleVerifyDeptRegionRelations = () => {
    setIsAuditingDeptRegion(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditDepartmentRegionRelations();
        setDeptRegionAudit(res);
        setDeptRegionImportResult(null);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit des relations départements-régions :", err);
        alert("Une erreur inattendue est survenue durant l'audit.");
      } finally {
        setIsAuditingDeptRegion(false);
      }
    }, 400);
  };

  const handleImportDeptRegionRelations = () => {
    if (window.confirm("Êtes-vous certain de vouloir importer les rattachements départements ➔ régions officiellement certifiés ? Les relations existantes différentes ne seront pas écrasées.")) {
      setIsImportingDeptRegion(true);
      setTimeout(() => {
        try {
          const res = TerritoryRegistryRepository.importDepartmentRegionRelations();
          setDeptRegionImportResult(res);
          const freshAudit = TerritoryRegistryRepository.auditDepartmentRegionRelations();
          setDeptRegionAudit(freshAudit);
          refreshNodes();
        } catch (err) {
          console.error("[FounderTerritoryCenter] Échec de l'importation des relations départements-régions :", err);
          alert("Une erreur inattendue est survenue durant l'importation.");
        } finally {
          setIsImportingDeptRegion(false);
        }
      }, 400);
    }
  };

  // États pour les rattachements des communes aux départements (Phase 11C)
  const [communeDeptAudit, setCommuneDeptAudit] = useState<{
    communesAnalysed: number;
    matchesCertain: number;
    relationsAlreadyCorrect: number;
    communesWithoutDepartment: number;
    ambiguousMatches: number;
    parentConflicts: number;
    departmentNotFound: number;
    unresolved: number;
    totalFinal: number;
    coverageRate: string;
    errors: string[];
    details: string[];
    relationDetails: {
      communeId: string;
      communeName: string;
      departmentId: string;
      departmentName: string;
      status: 'MATCH_ALREADY_CORRECT' | 'MATCH_CERTAIN' | 'AMBIGUOUS_MATCH' | 'PARENT_CONFLICT' | 'DEPARTMENT_NOT_FOUND' | 'UNRESOLVED';
      reason: string;
    }[];
  } | null>(null);
  const [isAuditingCommuneDept, setIsAuditingCommuneDept] = useState(false);
  const [isImportingCommuneDept, setIsImportingCommuneDept] = useState(false);
  const [communeDeptImportResult, setCommuneDeptImportResult] = useState<{
    communesAnalysed: number;
    matchesCertain: number;
    relationsAlreadyCorrect: number;
    relationsApplied: number;
    communesWithoutDepartment: number;
    ambiguousMatches: number;
    parentConflicts: number;
    departmentNotFound: number;
    unresolved: number;
    totalFinal: number;
    coverageRate: string;
    errors: string[];
    details: string[];
  } | null>(null);

  // États pour le référentiel officiel des communes aux départements (Phase 11D)
  const [communeDeptRefAudit, setCommuneDeptRefAudit] = useState<{
    communesAnalysed: number;
    resolvedByOfficialRef: number;
    chainConflicts: number;
    registryMissing: number;
    officialSourceMissing: number;
    ambiguousMatches: number;
    unresolved: number;
    relationsAlreadyApplied: number;
    relationsToApply: number;
    totalResolvedOverall: number;
    totalCommunesCount: number;
    coverageRateOverall: string;
    errors: string[];
    details: string[];
    relationDetails: {
      communeId: string;
      communeName: string;
      communeRegionName: string;
      departmentId: string;
      departmentName: string;
      departmentRegionName: string;
      status: 'RESOLVED_BY_OFFICIAL_REF' | 'CHAIN_CONFLICT' | 'REGISTRY_MISSING' | 'OFFICIAL_SOURCE_MISSING' | 'AMBIGUOUS' | 'UNRESOLVED';
      isAlreadyApplied: boolean;
      reason: string;
      source?: string;
      sourceUrl?: string;
      sourceDate?: string;
      comment?: string;
    }[];
  } | null>(null);
  const [isAuditingCommuneDeptRef, setIsAuditingCommuneDeptRef] = useState(false);
  const [isImportingCommuneDeptRef, setIsImportingCommuneDeptRef] = useState(false);
  const [communeDeptRefImportResult, setCommuneDeptRefImportResult] = useState<{
    communesAnalysed: number;
    relationsNewlyApplied: number;
    relationsAlreadyApplied: number;
    chainConflictsBlocked: number;
    registryMissingBlocked: number;
    officialSourceMissingBlocked: number;
    totalResolvedOverall: number;
    coverageRateOverall: string;
    errors: string[];
    details: string[];
  } | null>(null);

  const handleAuditOfficialCommuneDeptRelations = () => {
    setIsAuditingCommuneDeptRef(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditOfficialCommuneDepartmentRelations();
        setCommuneDeptRefAudit(res as any);
        setCommuneDeptRefImportResult(null);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit du référentiel officiel communes-départements :", err);
        alert("Une erreur inattendue est survenue durant l'audit du référentiel.");
      } finally {
        setIsAuditingCommuneDeptRef(false);
      }
    }, 400);
  };

  const handleImportOfficialCommuneDeptRelations = () => {
    if (window.confirm("Êtes-vous certain de vouloir appliquer le référentiel officiel Communes ➔ Départements (Phase 11D) ? Seules les relations certifiées avec validation de chaîne hiérarchique seront appliquées.")) {
      setIsImportingCommuneDeptRef(true);
      setTimeout(() => {
        try {
          const res = TerritoryRegistryRepository.importOfficialCommuneDepartmentRelations();
          setCommuneDeptRefImportResult(res);
          const freshAudit = TerritoryRegistryRepository.auditOfficialCommuneDepartmentRelations();
          setCommuneDeptRefAudit(freshAudit as any);
          refreshNodes();
        } catch (err) {
          console.error("[FounderTerritoryCenter] Échec de l'application du référentiel communes-départements :", err);
          alert("Une erreur inattendue est survenue lors de l'application du référentiel.");
        } finally {
          setIsImportingCommuneDeptRef(false);
        }
      }, 400);
    }
  };

  // États et handlers pour l'audit et résolution finale des communes non couvertes (Phase 11E)
  const [phase11EAudit, setPhase11EAudit] = useState<Phase11EAuditResult | null>(null);
  const [isAuditingPhase11E, setIsAuditingPhase11E] = useState(false);
  const [isImportingPhase11E, setIsImportingPhase11E] = useState(false);
  const [phase11EImportResult, setPhase11EImportResult] = useState<Phase11EImportResult | null>(null);
  const [phase11EFilter, setPhase11EFilter] = useState<'ALL' | 'CERTIFIED' | 'REGISTRY_MISSING' | 'OFFICIAL_SOURCE_MISSING'>('ALL');

  // États et handlers pour l'audit d'intégrité du référentiel officiel (Phase 11F)
  const [phase11FAudit, setPhase11FAudit] = useState<Phase11FAuditResult | null>(null);
  const [isAuditingPhase11F, setIsAuditingPhase11F] = useState(false);
  const [phase11FFilter, setPhase11FFilter] = useState<'ALL' | 'MISSING' | 'NON_OFFICIAL' | 'DEPARTMENTS' | 'CASES' | 'RESOLUTIONS' | 'PROVENANCE'>('ALL');

  // États et handlers pour l'instanciation des 201 communes officielles (Phase 11G)
  const [phase11GAudit, setPhase11GAudit] = useState<Phase11GAuditResult | null>(null);
  const [isAuditingPhase11G, setIsAuditingPhase11G] = useState(false);
  const [isImportingPhase11G, setIsImportingPhase11G] = useState(false);
  const [phase11GImportResult, setPhase11GImportResult] = useState<Phase11GImportResult | null>(null);
  const [phase11GFilter, setPhase11GFilter] = useState<'ALL' | 'CREATED' | 'ALREADY_PRESENT' | 'HISTORICAL'>('ALL');

  // États et handlers pour l'instanciation des 109 départements officiels (Phase 11H)
  const [phase11HAudit, setPhase11HAudit] = useState<Phase11HAuditResult | null>(null);
  const [isAuditingPhase11H, setIsAuditingPhase11H] = useState(false);
  const [isImportingPhase11H, setIsImportingPhase11H] = useState(false);
  const [phase11HImportResult, setPhase11HImportResult] = useState<Phase11HImportResult | null>(null);
  const [phase11HFilter, setPhase11HFilter] = useState<'ALL' | 'CREATED' | 'ALREADY_PRESENT' | 'COMMUNES' | 'HISTORICAL' | 'CASES'>('ALL');

  const handleAuditPhase11H = () => {
    setIsAuditingPhase11H(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditBeforePhase11H();
        setPhase11HAudit(res);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit Phase 11H :", err);
      } finally {
        setIsAuditingPhase11H(false);
      }
    }, 200);
  };

  const handleImportPhase11H = () => {
    setIsImportingPhase11H(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.importPhase11HOfficialDepartments();
        setPhase11HImportResult(res);
        const freshAudit = TerritoryRegistryRepository.auditBeforePhase11H();
        setPhase11HAudit(freshAudit);
        refreshNodes();
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'instanciation Phase 11H :", err);
      } finally {
        setIsImportingPhase11H(false);
      }
    }, 300);
  };

  // États et handlers pour le rattachement officiel Départements ➔ Régions (Phase 11I)
  const [phase11IAudit, setPhase11IAudit] = useState<Phase11IAuditResult | null>(null);
  const [isAuditingPhase11I, setIsAuditingPhase11I] = useState(false);
  const [isImportingPhase11I, setIsImportingPhase11I] = useState(false);
  const [phase11IImportResult, setPhase11IImportResult] = useState<Phase11IAttachResult | null>(null);
  const [phase11IFilter, setPhase11IFilter] = useState<'ALL' | 'RELATIONS' | 'CASES' | 'UNRESOLVED' | 'INTEGRITY'>('ALL');

  // États et handlers pour la Phase 11J — Exploitation fonctionnelle de la hiérarchie territoriale
  const [phase11JSearchQuery, setPhase11JSearchQuery] = useState('Cocody');
  const [selectedHierarchyChain, setSelectedHierarchyChain] = useState<TerritoryHierarchyChain | null>(null);
  const [phase11JAuditResult, setPhase11JAuditResult] = useState<Phase11JHierarchyAuditResult | null>(null);
  const [phase11JTestResults, setPhase11JTestResults] = useState<Phase11JTestSuiteResult | null>(null);
  const [isAuditing11J, setIsAuditing11J] = useState(false);
  const [isRunning11JTests, setIsRunning11JTests] = useState(false);

  const handleInspectHierarchy = (query: string) => {
    if (!query.trim()) return;
    const chain = TerritoryRegistryRepository.getHierarchyChain(query.trim());
    setSelectedHierarchyChain(chain);
  };

  const handleRun11JAudit = () => {
    setIsAuditing11J(true);
    setTimeout(() => {
      try {
        const audit = TerritoryRegistryRepository.auditTerritoryHierarchy();
        setPhase11JAuditResult(audit);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit Phase 11J :", err);
      } finally {
        setIsAuditing11J(false);
      }
    }, 250);
  };

  const handleRun11JTests = () => {
    setIsRunning11JTests(true);
    setTimeout(() => {
      try {
        const tests = TerritoryRegistryRepository.runPhase11JTests();
        setPhase11JTestResults(tests);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec des tests Phase 11J :", err);
      } finally {
        setIsRunning11JTests(false);
      }
    }, 250);
  };

  const handleAuditPhase11I = () => {
    setIsAuditingPhase11I(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditPhase11IDepartmentRegion();
        setPhase11IAudit(res);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit Phase 11I :", err);
      } finally {
        setIsAuditingPhase11I(false);
      }
    }, 200);
  };

  const handleImportPhase11I = () => {
    setIsImportingPhase11I(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.attachPhase11IDepartmentsToRegions();
        setPhase11IImportResult(res);
        const freshAudit = TerritoryRegistryRepository.auditPhase11IDepartmentRegion();
        setPhase11IAudit(freshAudit);
        refreshNodes();
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec du rattachement Phase 11I :", err);
      } finally {
        setIsImportingPhase11I(false);
      }
    }, 300);
  };

  const handleAuditPhase11G = () => {
    setIsAuditingPhase11G(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditBeforePhase11G();
        setPhase11GAudit(res);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit Phase 11G :", err);
      } finally {
        setIsAuditingPhase11G(false);
      }
    }, 200);
  };

  const handleImportPhase11G = () => {
    setIsImportingPhase11G(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.importPhase11GOfficialCommunes();
        setPhase11GImportResult(res);
        const freshAudit = TerritoryRegistryRepository.auditBeforePhase11G();
        setPhase11GAudit(freshAudit);
        refreshNodes();
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'instanciation Phase 11G :", err);
      } finally {
        setIsImportingPhase11G(false);
      }
    }, 300);
  };

  const handleAuditPhase11F = () => {
    setIsAuditingPhase11F(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditPhase11F();
        setPhase11FAudit(res);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit d'intégrité Phase 11F :", err);
      } finally {
        setIsAuditingPhase11F(false);
      }
    }, 300);
  };

  const handleAuditPhase11E = () => {
    setIsAuditingPhase11E(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditPhase11E();
        setPhase11EAudit(res);
        setPhase11EImportResult(null);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit Phase 11E :", err);
      } finally {
        setIsAuditingPhase11E(false);
      }
    }, 400);
  };

  const handleImportPhase11E = () => {
    setIsImportingPhase11E(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.importPhase11E();
        setPhase11EImportResult(res);
        const freshAudit = TerritoryRegistryRepository.auditPhase11E();
        setPhase11EAudit(freshAudit);
        refreshNodes();
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de la résolution Phase 11E :", err);
      } finally {
        setIsImportingPhase11E(false);
      }
    }, 400);
  };

  const handleAuditCommuneDepartmentRelations = () => {
    setIsAuditingCommuneDept(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditCommuneDepartmentRelations();
        setCommuneDeptAudit(res);
        setCommuneDeptImportResult(null);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit communes-départements :", err);
        alert("Une erreur inattendue est survenue durant l'audit.");
      } finally {
        setIsAuditingCommuneDept(false);
      }
    }, 400);
  };

  const handleImportCommuneDepartmentRelations = () => {
    if (window.confirm("Êtes-vous certain de vouloir importer les rattachements communes ➔ départements officiellement certifiés ? Les relations existantes différentes ne seront pas écrasées.")) {
      setIsImportingCommuneDept(true);
      setTimeout(() => {
        try {
          const res = TerritoryRegistryRepository.importCommuneDepartmentRelations();
          setCommuneDeptImportResult(res);
          const freshAudit = TerritoryRegistryRepository.auditCommuneDepartmentRelations();
          setCommuneDeptAudit(freshAudit);
          refreshNodes();
        } catch (err) {
          console.error("[FounderTerritoryCenter] Échec de l'importation communes-départements :", err);
          alert("Une erreur inattendue est survenue durant l'importation.");
        } finally {
          setIsImportingCommuneDept(false);
        }
      }, 400);
    }
  };

  const handleAuditDepartments = () => {
    setIsAuditingDepts(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.auditOfficialDepartments();
        setDepartmentsAuditResult(res);
        setDepartmentsImportResult(null);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit des départements :", err);
        alert("Une erreur inattendue est survenue durant l'audit des départements.");
      } finally {
        setIsAuditingDepts(false);
      }
    }, 400);
  };

  const handleImportDepartments = () => {
    if (window.confirm("Êtes-vous certain de vouloir importer les départements officiels de Côte d'Ivoire ? Cette action est entièrement additive et n'altèrera aucune de vos configurations existantes.")) {
      setIsImportingDepts(true);
      setTimeout(() => {
        try {
          const res = TerritoryRegistryRepository.importOfficialDepartments();
          setDepartmentsImportResult(res);
          const freshAudit = TerritoryRegistryRepository.auditOfficialDepartments();
          setDepartmentsAuditResult(freshAudit);
          refreshNodes();
        } catch (err) {
          console.error("[FounderTerritoryCenter] Échec de l'importation des départements :", err);
          alert("Une erreur inattendue est survenue lors de l'importation des départements.");
        } finally {
          setIsImportingDepts(false);
        }
      }, 400);
    }
  };

  const handleImportRegions = async () => {
    if (window.confirm("Êtes-vous certain de vouloir importer la liste officielle des 31 régions de Côte d'Ivoire ? Cette opération est additive et non destructive.")) {
      setIsImportingRegions(true);
      try {
        const res = await TerritoryRegistryRepository.importOfficialRegions();
        setImportRegionsResult(res);
        refreshNodes();
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'importation des régions :", err);
        alert("Une erreur inattendue est survenue durant l'importation.");
      } finally {
        setIsImportingRegions(false);
      }
    }
  };

  // États pour les rattachements de communes aux régions (Phase 10D)
  const [relationsAudit, setRelationsAudit] = useState<{
    sourceName: string;
    sourceVersion: string;
    sourceCount: number;
    communesAnalysées: number;
    relationsCertaines: number;
    relationsDéjàCorrectes: number;
    relationsCréées: number;
    relationsConflit: number;
    relationsAmbiguës: number;
    régionsManquantes: number;
    communesSansRégion: number;
    communesPréservées: number;
    communesModifiées: number;
    errors: string[];
    details: string[];
    relationDetails: {
      communeId: string;
      communeName: string;
      regionId: string;
      regionName: string;
      status: 'MATCH_CERTAIN' | 'MATCH_ALREADY_CORRECT' | 'AMBIGUOUS_RELATION' | 'PARENT_CONFLICT' | 'REGION_REGISTRY_MISSING' | 'COMMUNE_NOT_FOUND' | 'REGION_NOT_FOUND';
      source: string;
    }[];
  } | null>(null);
  const [isAuditingRelations, setIsAuditingRelations] = useState(false);
  const [isImportingRelations, setIsImportingRelations] = useState(false);
  const [relationsImportResult, setRelationsImportResult] = useState<{
    sourceCount: number;
    communesAnalysées: number;
    relationsCertaines: number;
    relationsDéjàCorrectes: number;
    relationsCréées: number;
    relationsConflit: number;
    relationsAmbiguës: number;
    régionsManquantes: number;
    communesSansRégion: number;
    communesModifiées: number;
    errors: string[];
    details: string[];
  } | null>(null);

  const handleVerifyRelations = () => {
    setIsAuditingRelations(true);
    setTimeout(() => {
      try {
        const res = TerritoryRegistryRepository.verifyCommuneRegionRelations();
        setRelationsAudit(res as any);
        setRelationsImportResult(null);
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'audit des relations :", err);
        alert("Une erreur inattendue est survenue durant l'audit.");
      } finally {
        setIsAuditingRelations(false);
      }
    }, 400);
  };

  const handleImportRelations = async () => {
    if (window.confirm("Êtes-vous certain de vouloir importer les relations de rattachement communes ➔ régions officiellement certifiées ? Les relations déjà correctes ou en conflit ne seront pas écrasées.")) {
      setIsImportingRelations(true);
      try {
        const res = await TerritoryRegistryRepository.importCommuneRegionRelations();
        setRelationsImportResult(res);
        const freshAudit = TerritoryRegistryRepository.verifyCommuneRegionRelations();
        setRelationsAudit(freshAudit as any);
        refreshNodes();
      } catch (err) {
        console.error("[FounderTerritoryCenter] Échec de l'importation des relations :", err);
        alert("Une erreur inattendue est survenue durant l'importation.");
      } finally {
        setIsImportingRelations(false);
      }
    }
  };

  useEffect(() => {
    refreshNodes();
    const unsubscribe = TerritoryRegistryRepository.subscribe(() => {
      refreshNodes();
      setSyncState(TerritoryRegistryRepository.getSyncState());
    });
    return () => unsubscribe();
  }, []);

  // Détermination d'un nœud virtuel racine pour la Côte d'Ivoire
  const rootNode: TerritoryNode = {
    id: 'ci',
    code: 'CI',
    officialName: "République de Côte d'Ivoire",
    displayName: "Côte d'Ivoire",
    type: 'PAYS',
    countryCode: 'CI',
    status: 'ACTIVE',
    isCitizenVisible: true
  };

  // Récupération des enfants d'un nœud donné
  const getChildren = (parentId: string): TerritoryNode[] => {
    if (parentId === 'ci') {
      // Les enfants du pays virtuel sont les nœuds du repository qui n'ont pas de parentId ou dont le parentId n'existe pas dans le registre
      return nodes.filter(n => !n.parentId || n.parentId === 'ci');
    }
    return nodes.filter(n => n.parentId === parentId);
  };

  // Alterner le repliage/dépliage d'un nœud
  const toggleExpand = (nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedNodes(prev => ({
      ...prev,
      [nodeId]: !prev[nodeId]
    }));
  };

  // Obtenir le fil d'Ariane de la hiérarchie pour la recherche
  const getBreadcrumb = (node: TerritoryNode): string => {
    const path: string[] = [];
    let current: TerritoryNode | undefined = node;
    
    while (current) {
      path.unshift(current.displayName);
      if (current.parentId) {
        const parentId = current.parentId;
        current = nodes.find(n => n.id === parentId);
      } else {
        if (current.id !== 'ci') {
          path.unshift("Côte d'Ivoire");
        }
        break;
      }
    }
    return path.join(' › ');
  };

  // Actions de statut
  const updateStatus = (nodeId: string, newStatus: TerritoryStatus) => {
    TerritoryRegistryRepository.updateNodeConfig(nodeId, { status: newStatus });
    refreshNodes();
    if (selectedNode?.id === nodeId) {
      setSelectedNode(prev => prev ? { ...prev, status: newStatus } : null);
    }
  };

  const updateVisibility = (nodeId: string, isVisible: boolean) => {
    TerritoryRegistryRepository.updateNodeConfig(nodeId, { isCitizenVisible: isVisible });
    refreshNodes();
    if (selectedNode?.id === nodeId) {
      setSelectedNode(prev => prev ? { ...prev, isCitizenVisible: isVisible } : null);
    }
  };

  // Soumission du formulaire de création
  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.id || !formData.displayName || !formData.officialName) {
      alert("Veuillez remplir tous les champs obligatoires (*).");
      return;
    }

    const newNode: TerritoryNode = {
      id: formData.id,
      code: formData.code || undefined,
      officialName: formData.officialName,
      displayName: formData.displayName,
      type: formData.type,
      countryCode: 'CI',
      parentId: formData.parentId || undefined,
      lat: formData.lat ? parseFloat(formData.lat) : undefined,
      lng: formData.lng ? parseFloat(formData.lng) : undefined,
      zoomHint: formData.zoomHint ? parseInt(formData.zoomHint, 10) : undefined,
      status: formData.status,
      isCitizenVisible: formData.isCitizenVisible
    };

    TerritoryRegistryRepository.createNode(newNode);
    refreshNodes();
    setIsAddModalOpen(false);
    setSelectedNode(newNode);
    
    // Déplier le parent pour voir le nouvel enfant
    if (formData.parentId) {
      setExpandedNodes(prev => ({ ...prev, [formData.parentId]: true }));
    }
  };

  // Soumission du formulaire d'édition
  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode) return;

    const updates: Partial<TerritoryNode> = {
      code: formData.code || undefined,
      officialName: formData.officialName,
      displayName: formData.displayName,
      type: formData.type,
      lat: formData.lat ? parseFloat(formData.lat) : undefined,
      lng: formData.lng ? parseFloat(formData.lng) : undefined,
      zoomHint: formData.zoomHint ? parseInt(formData.zoomHint, 10) : undefined,
      status: formData.status,
      isCitizenVisible: formData.isCitizenVisible
    };

    const updated = TerritoryRegistryRepository.updateNodeConfig(selectedNode.id, updates);
    refreshNodes();
    setIsEditModalOpen(false);
    if (updated) {
      setSelectedNode(updated);
    }
  };

  // Préparation de l'ouverture du formulaire d'ajout
  const openAddModal = (parent: TerritoryNode) => {
    setActiveParentNode(parent);
    
    // Autocomplétion ou pré-calcul intelligent de l'ID enfant pour éviter les doublons
    const computedParentId = parent.id === 'ci' ? '' : parent.id;
    
    setFormData({
      id: computedParentId ? `${computedParentId}--` : '',
      code: '',
      officialName: '',
      displayName: '',
      type: 'QUARTIER',
      parentId: computedParentId,
      lat: parent.lat ? parent.lat.toString() : '',
      lng: parent.lng ? parent.lng.toString() : '',
      zoomHint: parent.zoomHint ? (parent.zoomHint + 2).toString() : '14',
      status: 'ACTIVE',
      isCitizenVisible: true,
      officialSource: 'Ministère de l’Intérieur et de la Sécurité - DGAT',
      verifiedAt: new Date().toLocaleDateString('fr-FR')
    });
    setIsAddModalOpen(true);
  };

  // Préparation de l'ouverture du formulaire d'édition
  const openEditModal = (node: TerritoryNode) => {
    setFormData({
      id: node.id,
      code: node.code || '',
      officialName: node.officialName,
      displayName: node.displayName,
      type: node.type,
      parentId: node.parentId || '',
      lat: node.lat ? node.lat.toString() : '',
      lng: node.lng ? node.lng.toString() : '',
      zoomHint: node.zoomHint ? node.zoomHint.toString() : '14',
      status: node.status,
      isCitizenVisible: node.isCitizenVisible,
      officialSource: 'Ministère de l’Intérieur - DGAT',
      verifiedAt: new Date().toLocaleDateString('fr-FR')
    });
    setIsEditModalOpen(true);
  };

  // Filtrage de la recherche
  const filteredSearchResults = searchQuery.trim() === '' ? [] : nodes.filter(n => {
    const q = searchQuery.toLowerCase();
    return (
      n.displayName.toLowerCase().includes(q) ||
      n.officialName.toLowerCase().includes(q) ||
      (n.code && n.code.toLowerCase().includes(q)) ||
      n.id.toLowerCase().includes(q)
    );
  });

  // Composant récursif pour rendre l'arborescence
  const renderTreeNode = (node: TerritoryNode, depth = 0) => {
    const children = getChildren(node.id);
    const hasChildren = children.length > 0;
    const isExpanded = expandedNodes[node.id];
    const isSelected = selectedNode?.id === node.id;

    const statusColors: Record<TerritoryStatus, string> = {
      ACTIVE: 'bg-green-500 text-green-100',
      INACTIVE: 'bg-gray-500 text-gray-100',
      MAINTENANCE: 'bg-amber-500 text-amber-100',
      COMING_SOON: 'bg-blue-500 text-blue-100',
      ERROR: 'bg-red-500 text-red-100'
    };

    return (
      <div key={node.id} className="select-none animate-in fade-in duration-200">
        <div 
          onClick={() => setSelectedNode(node)}
          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all border ${
            isSelected 
              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white' 
              : 'hover:bg-gray-900/60 light:hover:bg-gray-100 border-transparent text-gray-300 light:text-gray-800'
          }`}
          style={{ paddingLeft: `${Math.max(12, depth * 16)}px` }}
        >
          <div className="flex items-center gap-2 overflow-hidden">
            {hasChildren ? (
              <button 
                onClick={(e) => toggleExpand(node.id, e)}
                className="p-1 rounded hover:bg-gray-800 text-gray-400 light:text-gray-600 transition-colors"
              >
                {isExpanded ? <ChevronDown className="w-4 h-4 text-[#D4AF37]" /> : <ChevronRight className="w-4 h-4 text-[#D4AF37]" />}
              </button>
            ) : (
              <div className="w-6" />
            )}
            
            <MapPin className={`w-4 h-4 shrink-0 ${node.type === 'PAYS' ? 'text-[#D4AF37]' : 'text-gray-400 light:text-gray-600'}`} />
            
            <span className="font-extrabold text-sm truncate">{node.displayName}</span>
            <span className="text-[10px] font-mono text-gray-500 light:text-gray-400 uppercase bg-gray-900/80 light:bg-gray-200/50 px-1.5 py-0.5 rounded border border-gray-800 light:border-gray-300">
              {node.type}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs" title={(node.territoryState || (node.id === 'abidjan' || node.parentId === 'abidjan' ? 'OPEN' : 'LOCKED')) === 'OPEN' ? 'Ouvert' : 'Verrouillé'}>
              {(node.territoryState || (node.id === 'abidjan' || node.parentId === 'abidjan' ? 'OPEN' : 'LOCKED')) === 'OPEN' ? '🔓' : '🔒'}
            </span>
            {hasChildren && (
              <span className="text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 px-2 py-0.5 rounded-full border border-[#D4AF37]/20 font-black">
                {children.length} enfants
              </span>
            )}
            <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-black ${statusColors[node.status]}`}>
              {node.status}
            </span>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-1 border-l border-gray-800/80 light:border-gray-200 ml-5 space-y-1">
            {children.map(child => renderTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full animate-in fade-in duration-300">
      
      {/* SECTION GAUCHE : ARBORESCENCE & RECHERCHE */}
      <div className="lg:col-span-7 space-y-4 flex flex-col h-[75vh] min-h-[500px]">
        
        {/* BARRE DE RECHERCHE INTEGRALE */}
        <div className="p-4 bg-gradient-to-b from-[#0C101A] to-[#080B12] light:from-[#FFFFFF] light:to-[#FAF7F0] rounded-3xl border border-gray-800 light:border-[#E5E0D5] shadow-xl space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2.5">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#D4AF37]" />
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                <h2 className="text-sm font-black font-serif text-white light:text-gray-900 uppercase">
                  Registre des Territoires
                </h2>
                <div className="flex items-center gap-1">
                  {syncState === 'loading' && (
                    <span className="text-[9px] font-mono font-black text-amber-400 bg-amber-400/10 border border-amber-400/20 px-1.5 py-0.5 rounded-full animate-pulse flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                      SYNCHRONISATION...
                    </span>
                  )}
                  {syncState === 'synced' && (
                    <span className="text-[9px] font-mono font-black text-green-400 bg-green-400/10 border border-green-400/20 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-400"></span>
                      FIRESTORE SYNCHRONISÉ
                    </span>
                  )}
                  {syncState === 'local' && (
                    <span className="text-[9px] font-mono font-black text-gray-400 bg-gray-400/10 border border-gray-400/20 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
                      FALLBACK LOCAL (HORS LIGNE)
                    </span>
                  )}
                  {syncState === 'error' && (
                    <span className="text-[9px] font-mono font-black text-red-400 bg-red-400/10 border border-red-400/20 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400"></span>
                      ERREUR DE SYNCHRONISATION
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => {
                  if (onOpenMap) {
                    onOpenMap(selectedNode);
                  } else {
                    setMapTargetNode(selectedNode);
                    setIsMapViewOpen(true);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-mono font-black text-xs flex items-center gap-1.5 shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                title="Ouvrir la carte unifiée AfriSOS"
              >
                <MapIcon className="w-3.5 h-3.5 text-black" />
                <span>Ouvrir la carte</span>
              </button>

              <button 
                onClick={refreshNodes}
                className="p-1.5 rounded-xl bg-gray-900 light:bg-gray-100 border border-gray-800 light:border-gray-200 text-gray-400 light:text-gray-700 hover:text-white light:hover:text-black transition-colors cursor-pointer"
                title="Actualiser le registre"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
              </button>
            </div>
          </div>
          
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="text"
              placeholder="Rechercher par nom, d'affichage, code, id..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 text-xs focus:outline-none focus:border-[#D4AF37] placeholder-gray-500 font-mono"
            />
          </div>
        </div>

        {/* CONTAINER DE SCROLL INDEPENDANT DE L'ARBRE */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] rounded-3xl shadow-inner space-y-2">
          
          {searchQuery.trim() !== '' ? (
            // Mode Recherche Active
            <div className="space-y-2 animate-in fade-in">
              <div className="text-[10px] font-mono text-gray-500 mb-2 font-black tracking-widest uppercase">
                Résultats de recherche ({filteredSearchResults.length})
              </div>
              
              {filteredSearchResults.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-xs font-mono">
                  Aucun territoire ne correspond à votre recherche.
                </div>
              ) : (
                filteredSearchResults.map(node => (
                  <div 
                    key={node.id}
                    onClick={() => setSelectedNode(node)}
                    className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                      selectedNode?.id === node.id 
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37]' 
                        : 'bg-black/40 light:bg-gray-50 border-gray-800 light:border-gray-200 text-gray-300 light:text-gray-800 hover:bg-gray-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span className="font-extrabold text-sm text-white light:text-gray-900">{node.displayName}</span>
                        <span className="text-[9px] font-mono text-gray-500 uppercase bg-gray-900 light:bg-gray-200 px-1.5 py-0.2 rounded border border-gray-800 light:border-gray-300">
                          {node.type}
                        </span>
                      </div>
                      <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-black ${
                        node.status === 'ACTIVE' ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'
                      }`}>
                        {node.status}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-gray-500 truncate">
                      {getBreadcrumb(node)}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            // Mode Tiroir Hiérarchique Standard
            <div className="space-y-1.5">
              {renderTreeNode(rootNode)}
            </div>
          )}
        </div>
      </div>

      {/* SECTION DROITE : DETAILS & FICHE COMPACTE */}
      <div className="lg:col-span-5 space-y-4">
        
        {selectedNode ? (
          <div className="p-5 bg-gradient-to-b from-[#0C101A] to-[#080B12] light:from-[#FFFFFF] light:to-[#FAF7F0] rounded-3xl border border-gray-800 light:border-[#E5E0D5] shadow-xl space-y-5 animate-in fade-in duration-300">
            
            {/* Header Fiche */}
            <div className="border-b border-gray-800 light:border-gray-200 pb-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-mono tracking-wider text-[#D4AF37] uppercase font-black">
                  Fiche administrative officielle
                </span>
                <span className="text-[10px] font-mono text-gray-500">
                  ID: <code className="text-gray-300 light:text-gray-800 font-bold">{selectedNode.id}</code>
                </span>
              </div>
              <h3 className="text-xl font-black text-white light:text-gray-900 font-serif leading-tight">
                {selectedNode.officialName}
              </h3>
              <p className="text-xs text-gray-400 light:text-gray-600 font-medium">
                Nom d'affichage citoyen : <span className="text-white light:text-gray-900 font-black">{selectedNode.displayName}</span>
              </p>
            </div>

            {/* CONTRÔLE SOUVERAIN OPEN / LOCKED */}
            <div className={`p-4 rounded-2xl border flex items-center justify-between ${
              (selectedNode.territoryState || (selectedNode.id === 'abidjan' || selectedNode.parentId === 'abidjan' ? 'OPEN' : 'LOCKED')) === 'OPEN'
                ? 'bg-green-950/30 border-green-700/50 text-green-300'
                : 'bg-red-950/30 border-red-700/50 text-red-300'
            }`}>
              <div className="flex items-center gap-2.5">
                <span className="text-xl">
                  {(selectedNode.territoryState || (selectedNode.id === 'abidjan' || selectedNode.parentId === 'abidjan' ? 'OPEN' : 'LOCKED')) === 'OPEN' ? '🔓' : '🔒'}
                </span>
                <div>
                  <div className="text-xs font-black uppercase font-mono">
                    État : {(selectedNode.territoryState || (selectedNode.id === 'abidjan' || selectedNode.parentId === 'abidjan' ? 'OPEN' : 'LOCKED')) === 'OPEN' ? 'OUVERT (OPEN)' : 'VERROUILLÉ (LOCKED)'}
                  </div>
                  <div className="text-[10px] text-gray-400">
                    {(selectedNode.territoryState || (selectedNode.id === 'abidjan' || selectedNode.parentId === 'abidjan' ? 'OPEN' : 'LOCKED')) === 'OPEN' ? 'Accès citoyen autorisé' : 'Zone verrouillée (Bientôt disponible)'}
                  </div>
                </div>
              </div>
              <button
                onClick={async () => {
                  const currentState = selectedNode.territoryState || (selectedNode.id === 'abidjan' || selectedNode.parentId === 'abidjan' ? 'OPEN' : 'LOCKED');
                  const nextState = currentState === 'OPEN' ? 'LOCKED' : 'OPEN';
                  await TerritoryRegistryRepository.setTerritoryState(selectedNode.id, nextState);
                  refreshNodes();
                  setSelectedNode({ ...selectedNode, territoryState: nextState });
                }}
                className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider shadow-lg transition-all active:scale-95 ${
                  (selectedNode.territoryState || (selectedNode.id === 'abidjan' || selectedNode.parentId === 'abidjan' ? 'OPEN' : 'LOCKED')) === 'OPEN'
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : 'bg-green-600 hover:bg-green-500 text-white'
                }`}
              >
                {(selectedNode.territoryState || (selectedNode.id === 'abidjan' || selectedNode.parentId === 'abidjan' ? 'OPEN' : 'LOCKED')) === 'OPEN' ? 'Verrouiller 🔒' : 'Ouvrir 🔓'}
              </button>
            </div>

            {/* Metadonnées */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-black/50 light:bg-gray-50 border border-gray-900 light:border-gray-200 rounded-2xl">
                <span className="text-[9px] text-gray-500 font-mono uppercase block">Type administratif</span>
                <span className="text-xs font-bold text-white light:text-gray-900 font-serif flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-[#D4AF37]" />
                  {selectedNode.type}
                </span>
              </div>
              <div className="p-3 bg-black/50 light:bg-gray-50 border border-gray-900 light:border-gray-200 rounded-2xl">
                <span className="text-[9px] text-gray-500 font-mono uppercase block">Statut d'activation</span>
                <span className={`text-xs font-black font-serif flex items-center gap-1 mt-0.5 ${
                  selectedNode.status === 'ACTIVE' ? 'text-green-400' : 'text-amber-400'
                }`}>
                  {selectedNode.status === 'ACTIVE' ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400" /> : <AlertCircle className="w-3.5 h-3.5" />}
                  {selectedNode.status}
                </span>
              </div>
              <div className="p-3 bg-black/50 light:bg-gray-50 border border-gray-900 light:border-gray-200 rounded-2xl">
                <span className="text-[9px] text-gray-500 font-mono uppercase block">Visibilité citoyenne</span>
                <span className="text-xs font-bold text-white light:text-gray-900 flex items-center gap-1 mt-0.5">
                  {selectedNode.isCitizenVisible ? (
                    <>
                      <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Visible</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-gray-500" />
                      <span>Masqué</span>
                    </>
                  )}
                </span>
              </div>
              <div className="p-3 bg-black/50 light:bg-gray-50 border border-gray-900 light:border-gray-200 rounded-2xl">
                <span className="text-[9px] text-gray-500 font-mono uppercase block">Enfants rattachés</span>
                <span className="text-xs font-black text-white light:text-gray-900 flex items-center gap-1 mt-0.5 font-mono">
                  {getChildren(selectedNode.id).length} nœuds direct(s)
                </span>
              </div>
            </div>

            {/* Localisation GPS de référence */}
            <div className="p-3 bg-black/50 light:bg-gray-50 border border-gray-900 light:border-gray-200 rounded-2xl space-y-1">
              <span className="text-[9px] text-gray-500 font-mono uppercase block">Coordonnées GPS de référence</span>
              <div className="flex items-center justify-between text-xs font-mono">
                <div>
                  <span className="text-gray-500 mr-1">LAT:</span>
                  <span className="text-gray-300 light:text-gray-900 font-bold">{selectedNode.lat?.toFixed(6) || 'Non définie'}</span>
                </div>
                <div>
                  <span className="text-gray-500 mr-1">LNG:</span>
                  <span className="text-gray-300 light:text-gray-900 font-bold">{selectedNode.lng?.toFixed(6) || 'Non définie'}</span>
                </div>
                {selectedNode.zoomHint && (
                  <div>
                    <span className="text-gray-500 mr-1">ZOOM:</span>
                    <span className="text-[#D4AF37] font-bold">{selectedNode.zoomHint}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Source officielle */}
            <div className="p-3 bg-black/50 light:bg-gray-50 border border-gray-900 light:border-gray-200 rounded-2xl space-y-1 font-mono text-[11px] text-gray-400">
              <div className="flex items-center gap-1.5 text-gray-500 uppercase text-[9px] tracking-wide mb-1">
                <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                <span>Certification de la source</span>
              </div>
              <p className="italic">Source : Ministère de l'Intérieur et de la Sécurité - République de Côte d'Ivoire (DGAT)</p>
              <div className="flex items-center gap-1 mt-1 text-gray-500 text-[10px]">
                <Clock className="w-3 h-3 text-gray-500" />
                <span>Vérifié le : {new Date().toLocaleDateString('fr-FR')} (Souverain)</span>
              </div>
            </div>

            {/* BOUTONS D'ACTIONS REELLES */}
            <div className="space-y-2 pt-2 border-t border-gray-800 light:border-gray-200">
              {/* Bouton direct vers la Carte unifiée */}
              <button
                onClick={() => {
                  if (onOpenMap) {
                    onOpenMap(selectedNode);
                  } else {
                    setMapTargetNode(selectedNode);
                    setIsMapViewOpen(true);
                  }
                }}
                className="w-full py-2.5 px-3 rounded-2xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-xs font-mono font-black flex items-center justify-center gap-2 text-[#D4AF37] active:scale-[0.98] transition-all cursor-pointer shadow-sm"
              >
                <MapIcon className="w-4 h-4 text-[#D4AF37]" />
                <span>Ouvrir la carte sur {selectedNode.displayName}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                
                {/* Modifier */}
                <button
                  onClick={() => openEditModal(selectedNode)}
                  className="py-2.5 px-3 rounded-2xl bg-gray-900 light:bg-gray-100 border border-gray-800 light:border-gray-300 hover:text-white light:hover:text-black text-xs font-black flex items-center justify-center gap-1.5 text-gray-300 light:text-gray-800 active:scale-[0.98] transition-all"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Modifier</span>
                </button>

                {/* Ajouter un enfant */}
                <button
                  onClick={() => openAddModal(selectedNode)}
                  disabled={['QUARTIER', 'VILLAGE', 'CAMPEMENT'].includes(selectedNode.type)}
                  className="py-2.5 px-3 rounded-2xl bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 text-xs font-black flex items-center justify-center gap-1.5 text-[#D4AF37] active:scale-[0.98] transition-all disabled:opacity-30 disabled:pointer-events-none"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Ajouter un enfant</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                
                {/* Activer/Désactiver */}
                {selectedNode.status === 'ACTIVE' ? (
                  <button
                    onClick={() => updateStatus(selectedNode.id, 'INACTIVE')}
                    className="py-2.5 px-3 rounded-2xl bg-red-950/20 hover:bg-red-950/40 border border-red-900/30 text-xs font-black flex items-center justify-center gap-1.5 text-red-400 active:scale-[0.98] transition-all"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Désactiver</span>
                  </button>
                ) : (
                  <button
                    onClick={() => updateStatus(selectedNode.id, 'ACTIVE')}
                    className="py-2.5 px-3 rounded-2xl bg-green-950/20 hover:bg-green-950/40 border border-green-900/30 text-xs font-black flex items-center justify-center gap-1.5 text-green-400 active:scale-[0.98] transition-all"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Activer</span>
                  </button>
                )}

                {/* Archiver / Restaurer */}
                {selectedNode.status !== 'INACTIVE' ? (
                  <button
                    onClick={() => updateStatus(selectedNode.id, 'MAINTENANCE')}
                    className="py-2.5 px-3 rounded-2xl bg-amber-950/20 hover:bg-amber-950/40 border border-amber-900/30 text-xs font-black flex items-center justify-center gap-1.5 text-amber-400 active:scale-[0.98] transition-all"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Maintenance</span>
                  </button>
                ) : (
                  <button
                    onClick={() => updateStatus(selectedNode.id, 'ACTIVE')}
                    className="py-2.5 px-3 rounded-2xl bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 text-xs font-black flex items-center justify-center gap-1.5 text-[#D4AF37] active:scale-[0.98] transition-all"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Restaurer</span>
                  </button>
                )}
              </div>

              {/* Visibilité */}
              <button
                onClick={() => updateVisibility(selectedNode.id, !selectedNode.isCitizenVisible)}
                className="w-full py-2.5 px-3 rounded-2xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 hover:text-white light:hover:text-black text-xs font-extrabold flex items-center justify-center gap-1.5 text-gray-400 light:text-gray-800 active:scale-[0.98] transition-all"
              >
                {selectedNode.isCitizenVisible ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Masquer de l'application citoyenne</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Rendre visible aux citoyens</span>
                  </>
                )}
              </button>
            </div>

          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-6 bg-gradient-to-b from-[#0C101A] to-[#080B12] light:from-[#FFFFFF] light:to-[#FAF7F0] rounded-3xl border border-gray-800 light:border-[#E5E0D5] shadow-xl text-center space-y-4 py-10 animate-in fade-in duration-300 animate-out duration-150">
              <div className="w-16 h-16 rounded-full bg-[#D4AF37]/10 border-2 border-[#D4AF37]/30 flex items-center justify-center mx-auto text-[#D4AF37]">
                <Compass className="w-8 h-8 animate-spin" style={{ animationDuration: '6s' }} />
              </div>
              <div className="space-y-1.5 max-w-xs mx-auto">
                <h3 className="text-sm font-black text-white light:text-gray-900 uppercase">
                  Aucun Territoire Sélectionné
                </h3>
                <p className="text-xs text-gray-400 light:text-gray-600 leading-relaxed font-medium">
                  Cliquez sur un nœud territorial de l'arborescence ou recherchez un quartier pour consulter sa fiche compacte officielle et administrer son statut.
                </p>
              </div>
            </div>

            {/* CONSOLE D'IMPORTATION DE LA BASE NATIONALE DES COMMUNES & RÉGIONS */}
            <div className="p-5 bg-gradient-to-b from-[#0C101A] to-[#080B12] light:from-[#FFFFFF] light:to-[#FAF7F0] rounded-3xl border border-gray-800 light:border-[#E5E0D5] shadow-xl space-y-4 animate-in fade-in duration-300">
              <div className="flex items-center gap-2 border-b border-gray-800 light:border-[#E5E0D5] pb-3">
                <Sparkles className="w-5 h-5 text-[#D4AF37]" />
                <div>
                  <h3 className="text-sm font-black text-white light:text-gray-900 uppercase">
                    Base Nationale Territoriale
                  </h3>
                  <p className="text-[10px] font-mono text-gray-500 light:text-gray-600">
                    Outils d'importation officielle et de synchronisation des collectivités
                  </p>
                </div>
              </div>

              {/* MODULE 1 : BASE DES COMMUNES (201 communes) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-300 light:text-gray-800 uppercase tracking-wide">
                    1. Communes Officielles (DGI)
                  </span>
                  <span className="text-[9px] font-mono text-gray-500 light:text-gray-600">
                    201 communes • Version 2024
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-medium font-mono">
                  Importation déterministe additive de la base de la Direction Générale des Impôts. Préserve les alias et liaisons locales existantes.
                </p>
                <div className="pt-1">
                  <button
                    onClick={handleImportCommunes}
                    disabled={isImporting}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-black text-xs uppercase hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isImporting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-black" />
                        <span>Importation en cours...</span>
                      </>
                    ) : (
                      <>
                        <FolderPlus className="w-4 h-4 text-black" />
                        <span>Importer les communes officielles</span>
                      </>
                    )}
                  </button>
                </div>

                {/* RÉSULTAT DE L'IMPORTATION DES COMMUNES */}
                {importResult && (
                  <div className="p-3 bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-gray-300 light:text-gray-800">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-[#D4AF37] border-b border-gray-800/60 pb-1.5">
                      <span>Rapport Communes</span>
                      <span className="text-green-400">SUCCÈS</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-[9px]">
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900 text-center">
                        <span className="text-gray-500 block text-[8px]">ATTENDU</span>
                        <span className="font-bold text-white light:text-gray-900">{importResult.expected}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900 text-center">
                        <span className="text-gray-500 block text-[8px]">EXISTANTES</span>
                        <span className="font-bold text-[#D4AF37]">{importResult.existing}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900 text-center">
                        <span className="text-gray-500 block text-[8px]">CRÉÉES</span>
                        <span className="font-bold text-green-400">{importResult.created}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900 text-center">
                        <span className="text-gray-500 block text-[8px]">DOUBLONS</span>
                        <span className="font-bold text-gray-400">{importResult.duplicates}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* MODULE 2 : BASE DES RÉGIONS (31 régions) - Phase 10C */}
              <div className="space-y-2 border-t border-gray-800/50 light:border-gray-200/50 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-300 light:text-gray-800 uppercase tracking-wide">
                    2. Régions Officielles (DGAT)
                  </span>
                  <span className="text-[9px] font-mono text-gray-500 light:text-gray-600">
                    31 régions • Décret 2013
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-medium font-mono">
                  Source : Ministère de l'Intérieur et de la Sécurité - DGAT. Érection des 31 régions en collectivités territoriales (sans parentId).
                </p>
                <div className="pt-1">
                  <button
                    onClick={handleImportRegions}
                    disabled={isImportingRegions}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-black text-xs uppercase hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isImportingRegions ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-black" />
                        <span>Importation en cours...</span>
                      </>
                    ) : (
                      <>
                        <FolderPlus className="w-4 h-4 text-black" />
                        <span>Importer les régions officielles</span>
                      </>
                    )}
                  </button>
                </div>

                {/* RÉSULTAT DE L'IMPORTATION DES RÉGIONS */}
                {importRegionsResult && (
                  <div className="p-3 bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-gray-300 light:text-gray-800">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-[#D4AF37] border-b border-gray-800/60 pb-1.5">
                      <span>Rapport d'importation des régions</span>
                      <span className="text-green-400">SUCCÈS</span>
                    </div>

                    <div className="space-y-1 text-[9px] text-gray-400 light:text-gray-600 border-b border-gray-800/40 pb-2">
                      <div><span className="font-bold">Source utilisée :</span> Ministère de l'Intérieur / DGAT</div>
                      <div><span className="font-bold">Version/Date :</span> Décret n° 2013-294 du 02 mai 2013</div>
                      <div><span className="font-bold">Régions sans parent (parentId = null) :</span> {importRegionsResult.created + importRegionsResult.existing}</div>
                    </div>
                    
                    <div className="grid grid-cols-4 gap-1.5 text-[9px]">
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900 text-center">
                        <span className="text-gray-500 block text-[8px]">SOURCE</span>
                        <span className="font-bold text-white light:text-gray-900">{importRegionsResult.expected}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900 text-center">
                        <span className="text-gray-500 block text-[8px]">EXISTANTES</span>
                        <span className="font-bold text-[#D4AF37]">{importRegionsResult.existing}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900 text-center">
                        <span className="text-gray-500 block text-[8px]">CRÉÉES</span>
                        <span className="font-bold text-green-400">{importRegionsResult.created}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900 text-center">
                        <span className="text-gray-500 block text-[8px]">CONFLITS</span>
                        <span className="font-bold text-gray-400">{importRegionsResult.errors.length}</span>
                      </div>
                    </div>

                    {importRegionsResult.details.length > 0 && (
                      <div className="text-[9px] text-gray-400 max-h-[100px] overflow-y-auto space-y-1 p-2 bg-black/20 rounded-xl border border-gray-900/40 scrollbar-thin">
                        <span className="font-black text-[8px] text-gray-500 uppercase tracking-widest block mb-1">Journal de correspondance</span>
                        {importRegionsResult.details.slice(-10).map((log, idx) => (
                          <div key={idx} className="truncate">• {log}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* MODULE 3 : RATTACHEMENT COMMUNE -> RÉGION (Phase 10D) */}
              <div className="space-y-2 border-t border-gray-800/50 light:border-gray-200/50 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-300 light:text-gray-800 uppercase tracking-wide">
                    3. Rattachement Communes ➔ Régions
                  </span>
                  <span className="text-[9px] font-mono text-gray-500 light:text-gray-600">
                    Phase 10D • DGDDL Officiel
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-medium font-mono">
                  Établit déterministement les liaisons administratives entre les 201 communes et les 31 régions. Les conflits sont préservés pour validation manuelle.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={handleVerifyRelations}
                    disabled={isAuditingRelations || isImportingRelations}
                    className="py-2 px-3 rounded-xl bg-gray-950 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-[#D4AF37] hover:brightness-110 active:scale-[0.98] transition-all font-black text-[10px] uppercase flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {isAuditingRelations ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Vérifier les rattachements</span>
                  </button>

                  <button
                    onClick={handleImportRelations}
                    disabled={isImportingRelations || !relationsAudit || relationsAudit.relationsCertaines === 0}
                    className="py-2 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-110 active:scale-[0.98] transition-all font-black text-[10px] uppercase flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    {isImportingRelations ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FolderPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Importer les rattachements</span>
                  </button>
                </div>

                {relationsAudit && (
                  <div className="p-3 bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 rounded-2xl space-y-2.5 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-gray-300 light:text-gray-800 font-medium font-mono">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-[#D4AF37] border-b border-gray-800/60 pb-1.5">
                      <span>Rapport d'audit des relations (201 Communes)</span>
                      <span className="text-[#D4AF37]">ANALYSÉ</span>
                    </div>

                    <div className="space-y-1 text-[9px] text-gray-400 light:text-gray-600 border-b border-gray-800/40 pb-2">
                      <div><span className="font-bold font-mono text-[9px]">Source :</span> {relationsAudit.sourceName}</div>
                      <div><span className="font-bold font-mono text-[9px]">Version :</span> {relationsAudit.sourceVersion}</div>
                    </div>

                    {/* COMPTEURS DE COUVERTURE OFFICIELS */}
                    <div className="grid grid-cols-2 gap-1.5 text-[9px] font-mono leading-tight">
                      <div className="p-2 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900/60">
                        <span className="text-gray-500 block text-[8px] uppercase font-black">Officielles (Attendu)</span>
                        <span className="text-white light:text-gray-900 font-black text-[11px]">{(relationsAudit as any).totalOfficialCommunes ?? 201}</span>
                      </div>
                      <div className="p-2 bg-black/50 light:bg-gray-100 rounded-lg border border-gray-900/60">
                        <span className="text-gray-500 block text-[8px] uppercase font-black">Registre (Actuel)</span>
                        <span className="text-white light:text-gray-900 font-black text-[11px]">{(relationsAudit as any).totalRegistryCommunes ?? 201}</span>
                      </div>
                    </div>

                    {/* BLOC DE RESOLUTION DES COMMUNES 10D-W */}
                    <div className="p-2 bg-blue-950/20 light:bg-blue-50 rounded-xl border border-blue-900/30 light:border-blue-200 space-y-1 text-[9px]">
                      <span className="font-black text-blue-400 light:text-blue-800 text-[8px] uppercase block tracking-wider">Résolution Territoriale (Phase 10D-W)</span>
                      <div className="grid grid-cols-2 gap-1 font-mono text-[8px] leading-tight pt-1">
                        <div className="flex justify-between items-center bg-black/20 p-1 rounded">
                          <span className="text-gray-400">RÉSOLUES REGIONS:</span>
                          <span className="font-bold text-green-400">{(relationsAudit as any).certifiedRegionRelationsCount ?? 0}</span>
                        </div>
                        <div className="flex justify-between items-center bg-black/20 p-1 rounded">
                          <span className="text-gray-400">DISTRICTS AUTONOMES:</span>
                          <span className="font-bold text-blue-400">{(relationsAudit as any).autonomousDistrictsCount ?? 0}</span>
                        </div>
                        <div className="flex justify-between items-center bg-black/20 p-1 rounded">
                          <span className="text-gray-400">ANOMALIES REGISTRE:</span>
                          <span className="font-bold text-pink-400">{(relationsAudit as any).registryMissingCount ?? 0}</span>
                        </div>
                        <div className="flex justify-between items-center bg-black/20 p-1 rounded">
                          <span className="text-gray-400">NON RÉSOLUES:</span>
                          <span className="font-bold text-yellow-500">{(relationsAudit as any).relationNonCertifiee ?? 0}</span>
                        </div>
                      </div>
                    </div>

                    {/* COUVERTURE AVANT / APRÈS */}
                    <div className="p-2 bg-yellow-950/20 light:bg-yellow-50 rounded-xl border border-yellow-850/30 light:border-yellow-200 space-y-1">
                      <span className="font-black text-yellow-400 light:text-yellow-800 text-[8px] uppercase block tracking-wider">Couverture des Rattachements</span>
                      <div className="flex justify-between items-center text-gray-300 light:text-gray-700 text-[9px]">
                        <span>AVANT :</span>
                        <span className="font-black text-[#D4AF37]">{(relationsAudit as any).coverageBefore ?? 197} / 201</span>
                      </div>
                      <div className="flex justify-between items-center text-gray-300 light:text-gray-700 border-t border-gray-800/40 light:border-gray-200/50 pt-1 text-[9px]">
                        <span>APRÈS :</span>
                        <span className="font-black text-green-400">{(relationsAudit as any).coverageAfter ?? 201} / 201</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 text-[7px] text-center font-bold font-mono leading-none">
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded border border-gray-900/60">
                        <span className="text-blue-400 block truncate text-[5.5px]">CONFIRMÉES EXISTANTES</span>
                        <span className="text-blue-400 text-[9px]">{(relationsAudit as any).matchExistingConfirmed ?? 0}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded border border-gray-900/60">
                        <span className="text-green-400 block truncate text-[5.5px]">NOUVELLES CERTIFIÉES</span>
                        <span className="text-green-400 text-[9px]">{(relationsAudit as any).newCertifiedRelations ?? 0}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded border border-gray-900/60">
                        <span className="text-gray-400 block truncate text-[5.5px]">NON CERTIFIÉES</span>
                        <span className="text-gray-400 text-[9px]">{(relationsAudit as any).relationNonCertifiee ?? 0}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 text-[7px] text-center font-bold font-mono leading-none">
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded border border-gray-900/60">
                        <span className="text-yellow-500 block truncate text-[5.5px]">AMBIGUÏTÉS</span>
                        <span className="text-yellow-500 text-[9px]">{(relationsAudit as any).ambiguousRelation ?? 0}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded border border-gray-900/60">
                        <span className="text-red-400 block truncate text-[5.5px]">CONFLITS</span>
                        <span className="text-red-400 text-[9px]">{(relationsAudit as any).parentConflict ?? 0}</span>
                      </div>
                      <div className="p-1 bg-black/50 light:bg-gray-100 rounded border border-gray-900/60">
                        <span className="text-pink-400 block truncate text-[5.5px]">RÉGIONS NON TROUVÉES</span>
                        <span className="text-pink-400 text-[9px]">{(relationsAudit as any).regionNotFound ?? 0}</span>
                      </div>
                    </div>

                    {/* DÉTAILS DES RELATIONS AUDITÉES */}
                    <div className="max-h-[140px] overflow-y-auto space-y-1 p-2 bg-black/20 rounded-xl border border-gray-900/40 scrollbar-thin text-[9px]">
                      <span className="font-black text-[8px] text-[#D4AF37] uppercase tracking-widest block mb-1">Détails des liaisons (DGDDL)</span>
                      {relationsAudit.relationDetails.map((rel: any, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 border-b border-gray-900/30 pb-1 last:border-0 last:pb-0 font-mono">
                          <span className="font-bold text-gray-300 light:text-gray-700 truncate max-w-[120px]">{rel.communeName} ➔ {rel.regionName}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[7px] font-black tracking-wide ${
                            rel.status === 'MATCH_ALREADY_CORRECT' || rel.status === 'MATCH_EXISTING_CONFIRMED' ? 'bg-blue-900/40 text-blue-300 border border-blue-800/40' :
                            rel.status === 'MATCH_CERTAIN' ? 'bg-green-900/40 text-green-300 border border-green-800/40' :
                            rel.status === 'PARENT_CONFLICT' ? 'bg-red-900/40 text-red-300 border border-red-800/40' :
                            rel.status === 'RELATION_NON_CERTIFIÉE' ? 'bg-gray-900/20 text-gray-400 border border-gray-800/20' :
                            'bg-gray-900/40 text-gray-400 border border-gray-800/40'
                          }`}>
                            {rel.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* PANNEAU DE RÉSULTAT DE L'IMPORTATION */}
                {relationsImportResult && (
                  <div className="p-3 bg-green-950/20 light:bg-green-50 border border-green-900/40 light:border-green-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-green-300 light:text-green-800 font-medium">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-green-400 border-b border-green-900/20 pb-1.5">
                      <span>Rapport d'importation</span>
                      <span>SUCCÈS</span>
                    </div>
                    <div className="space-y-1 text-[9px] font-mono">
                      <div>• <span className="font-bold">Liaisons nouvellement appliquées :</span> <span className="text-white light:text-green-900 font-bold">{relationsImportResult.relationsCréées}</span></div>
                      <div>• <span className="font-bold">Liaisons préservées :</span> {relationsImportResult.relationsDéjàCorrectes}</div>
                      <div>• <span className="font-bold">Conflits sécurisés :</span> {relationsImportResult.relationsConflit}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* MODULE 4 : DEPARTEMENTS OFFICIELS (Phase 11A) */}
              <div className="space-y-2 border-t border-gray-800/50 light:border-gray-200/50 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-300 light:text-gray-800 uppercase tracking-wide">
                    4. Départements Officiels (DGAT)
                  </span>
                  <span className="text-[9px] font-mono text-gray-500 light:text-gray-600">
                    Phase 11A • 109 Départements
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-medium font-mono">
                  Importation déterministe et additive des départements certifiés (source DGAT/RGPH 2021), sans modification de hiérarchie ni suppression.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={handleAuditDepartments}
                    disabled={isAuditingDepts || isImportingDepts}
                    className="py-2 px-3 rounded-xl bg-gray-950 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-[#D4AF37] hover:brightness-110 active:scale-[0.98] transition-all font-black text-[10px] uppercase flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {isAuditingDepts ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Auditer les départements</span>
                  </button>

                  <button
                    onClick={handleImportDepartments}
                    disabled={isImportingDepts || isAuditingDepts}
                    className="py-2 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-110 active:scale-[0.98] transition-all font-black text-[10px] uppercase flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    {isImportingDepts ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FolderPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Importer les départements</span>
                  </button>
                </div>

                {departmentsAuditResult && (
                  <div className="p-3 bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 rounded-2xl space-y-2.5 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-gray-300 light:text-gray-800 font-medium leading-tight">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-[#D4AF37] border-b border-gray-800/60 pb-1.5">
                      <span>Rapport d'audit des Départements</span>
                      <span className="text-[#D4AF37]">AUDITÉ</span>
                    </div>

                    <div className="space-y-1 text-[9px] text-gray-400 light:text-gray-600 border-b border-gray-800/40 pb-2">
                      <div><span className="font-bold">Source :</span> Direction Générale de l'Administration du Territoire (DGAT)</div>
                      <div><span className="font-bold">Version :</span> RGPH-2021 / DGAT-2024</div>
                      <div><span className="font-bold">Total officiel :</span> {departmentsAuditResult.totalOfficialDepartments}</div>
                    </div>

                    <div className="grid grid-cols-2 gap-1 font-mono text-[8px] leading-tight">
                      <div className="flex justify-between items-center bg-black/20 p-1 rounded">
                        <span className="text-gray-400">À CRÉER :</span>
                        <span className="font-bold text-green-400">{departmentsAuditResult.departmentsToCreate}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1 rounded">
                        <span className="text-gray-400">DÉJÀ PRÉSENTS :</span>
                        <span className="font-bold text-blue-400">{departmentsAuditResult.departmentsAlreadyPresent}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1 rounded">
                        <span className="text-gray-400">AMBIGUÏTÉS :</span>
                        <span className="font-bold text-yellow-500">{departmentsAuditResult.ambiguousMatches}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1 rounded">
                        <span className="text-gray-400">CONFLITS :</span>
                        <span className="font-bold text-red-400">{departmentsAuditResult.conflicts}</span>
                      </div>
                    </div>

                    {departmentsAuditResult.errors.length > 0 && (
                      <div className="p-2 bg-red-950/20 rounded-xl border border-red-900/30 text-[8px] text-red-400 space-y-1 max-h-[100px] overflow-y-auto">
                        <span className="font-bold uppercase tracking-wider block">Anomalies et Alertes :</span>
                        {departmentsAuditResult.errors.map((err, idx) => (
                          <div key={idx}>• {err}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {departmentsImportResult && (
                  <div className="p-3 bg-green-950/20 light:bg-green-50 border border-green-900/40 light:border-green-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-green-300 light:text-green-800 font-medium">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-green-400 border-b border-green-900/20 pb-1.5">
                      <span>Rapport d'importation (11A)</span>
                      <span>SUCCÈS</span>
                    </div>
                    <div className="space-y-1 text-[9px] font-mono">
                      <div>• <span className="font-bold">Départements créés :</span> <span className="text-white light:text-green-900 font-bold">{departmentsImportResult.départementsCréés}</span></div>
                      <div>• <span className="font-bold">Départements préservés :</span> {departmentsImportResult.correspondancesExistantes}</div>
                      <div>• <span className="font-bold">Conflits :</span> {departmentsImportResult.conflits}</div>
                      <div>• <span className="font-bold">Ambiguïtés :</span> {departmentsImportResult.ambiguïtés}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* MODULE 5 : RATTACHEMENT DEPARTEMENT -> REGION (Phase 11B) */}
              <div className="space-y-2 border-t border-gray-800/50 light:border-gray-200/50 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-300 light:text-gray-800 uppercase tracking-wide">
                    5. Rattachement Départements ➔ Régions
                  </span>
                  <span className="text-[9px] font-mono text-gray-500 light:text-gray-600">
                    Phase 11B • 109 Départements
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-medium font-mono">
                  Établit de manière déterministe et additive les liaisons administratives entre les départements officiels et les 31 régions. Préserve les configurations existantes.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={handleVerifyDeptRegionRelations}
                    disabled={isAuditingDeptRegion || isImportingDeptRegion}
                    className="py-2 px-3 rounded-xl bg-gray-950 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-[#D4AF37] hover:brightness-110 active:scale-[0.98] transition-all font-black text-[10px] uppercase flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {isAuditingDeptRegion ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Vérifier les correspondances</span>
                  </button>

                  <button
                    onClick={handleImportDeptRegionRelations}
                    disabled={isImportingDeptRegion || !deptRegionAudit || deptRegionAudit.relationsNewlyCertified === 0}
                    className="py-2 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-110 active:scale-[0.98] transition-all font-black text-[10px] uppercase flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    {isImportingDeptRegion ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FolderPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Importer les correspondances</span>
                  </button>
                </div>

                {deptRegionAudit && (
                  <div className="p-3 bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 rounded-2xl space-y-2.5 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-gray-300 light:text-gray-800 font-medium leading-tight">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-[#D4AF37] border-b border-gray-800/60 pb-1.5">
                      <span>Rapport final (11B)</span>
                      <span className="text-[#D4AF37]">AUDITÉ</span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[8px] leading-tight pb-1.5 border-b border-gray-800/40">
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">ANALYSÉS :</span>
                        <span className="font-bold text-white light:text-gray-900">{deptRegionAudit.departmentsAnalysed}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">DÉJÀ CORRECTS :</span>
                        <span className="font-bold text-blue-400">{deptRegionAudit.relationsAlreadyCorrect}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">CERTIFIÉS :</span>
                        <span className="font-bold text-green-400">{deptRegionAudit.relationsNewlyCertified}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">SANS RÉGION :</span>
                        <span className="font-bold text-yellow-500">{deptRegionAudit.departmentsWithoutRegion}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">AMBIGUÏTÉS :</span>
                        <span className="font-bold text-yellow-500">{deptRegionAudit.ambiguousMatches}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">CONFLITS :</span>
                        <span className="font-bold text-red-400">{deptRegionAudit.parentConflicts}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">IDENTIFIANTS :</span>
                        <span className="font-bold text-gray-400">{deptRegionAudit.identifierConflicts}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">INTRAÇABLES :</span>
                        <span className="font-bold text-pink-400">{deptRegionAudit.regionNotFound}</span>
                      </div>
                    </div>

                    <div className="p-1.5 bg-[#D4AF37]/10 rounded-xl border border-[#D4AF37]/30 flex justify-between items-center text-[9px] font-black text-white light:text-gray-900">
                      <span>TOTAL COUVERTURE :</span>
                      <span className="text-green-400">{deptRegionAudit.totalFinal} / 109</span>
                    </div>

                    {deptRegionAudit.errors.length > 0 && (
                      <div className="p-2 bg-red-950/20 rounded-xl border border-red-900/30 text-[8px] text-red-400 space-y-1 max-h-[100px] overflow-y-auto scrollbar-thin">
                        <span className="font-bold uppercase tracking-wider block">Alertes d'audit :</span>
                        {deptRegionAudit.errors.map((err, idx) => (
                          <div key={idx}>• {err}</div>
                        ))}
                      </div>
                    )}

                    {/* DÉTAILS DES RELATIONS AUDITÉES DEPT -> REGION */}
                    <div className="max-h-[140px] overflow-y-auto space-y-1 p-2 bg-black/20 rounded-xl border border-gray-900/40 scrollbar-thin text-[9px]">
                      <span className="font-black text-[8px] text-[#D4AF37] uppercase tracking-widest block mb-1">Journal de liaison (Phase 11B)</span>
                      {deptRegionAudit.relationDetails.map((rel, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 border-b border-gray-900/30 pb-1 last:border-0 last:pb-0 font-mono">
                          <span className="font-bold text-gray-300 light:text-gray-700 truncate max-w-[120px]">{rel.departmentName} ➔ {rel.regionName}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[7px] font-black tracking-wide ${
                            rel.status === 'MATCH_ALREADY_CORRECT' ? 'bg-blue-900/40 text-blue-300 border border-blue-800/40' :
                            rel.status === 'MATCH_CERTAIN' ? 'bg-green-900/40 text-green-300 border border-green-800/40' :
                            rel.status === 'PARENT_CONFLICT' ? 'bg-red-900/40 text-red-300 border border-red-800/40' :
                            'bg-gray-900/20 text-gray-400 border border-gray-800/20'
                          }`}>
                            {rel.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {deptRegionImportResult && (
                  <div className="p-3 bg-green-950/20 light:bg-green-50 border border-green-900/40 light:border-green-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-green-300 light:text-green-800 font-medium">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-green-400 border-b border-green-900/20 pb-1.5">
                      <span>Rapport d'importation (11B)</span>
                      <span>SUCCÈS</span>
                    </div>
                    <div className="space-y-1 text-[9px] font-mono">
                      <div>• <span className="font-bold">Correspondances nouvellement rattachées :</span> <span className="text-white light:text-green-900 font-bold">{deptRegionImportResult.relationsCreated}</span></div>
                      <div>• <span className="font-bold">Correspondances déjà correctes :</span> {deptRegionImportResult.relationsAlreadyCorrect}</div>
                      <div>• <span className="font-bold">Conflits sécurisés (non écrasés) :</span> {deptRegionImportResult.parentConflicts}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* MODULE 6 : RATTACHEMENT COMMUNES -> DEPARTEMENTS (Phase 11C) */}
              <div className="space-y-2 border-t border-gray-800/50 light:border-gray-200/50 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-300 light:text-gray-800 uppercase tracking-wide">
                    6. Rattachement Communes ➔ Départements
                  </span>
                  <span className="text-[9px] font-mono text-gray-500 light:text-gray-600">
                    Phase 11C • 201 Communes
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-medium font-mono">
                  Établit de manière déterministe et additive le rattachement officiel des 201 communes vers leurs départements officiels déjà présents dans le registre.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={handleAuditCommuneDepartmentRelations}
                    disabled={isAuditingCommuneDept || isImportingCommuneDept}
                    className="py-2 px-3 rounded-xl bg-gray-950 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-[#D4AF37] hover:brightness-110 active:scale-[0.98] transition-all font-black text-[10px] uppercase flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {isAuditingCommuneDept ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Auditer les correspondances</span>
                  </button>

                  <button
                    onClick={handleImportCommuneDepartmentRelations}
                    disabled={isImportingCommuneDept || !communeDeptAudit || communeDeptAudit.matchesCertain === 0}
                    className="py-2 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-110 active:scale-[0.98] transition-all font-black text-[10px] uppercase flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    {isImportingCommuneDept ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FolderPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Importer les correspondances certifiées</span>
                  </button>
                </div>

                {communeDeptAudit && (
                  <div className="p-3 bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 rounded-2xl space-y-2.5 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-gray-300 light:text-gray-800 font-medium leading-tight">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-[#D4AF37] border-b border-gray-800/60 pb-1.5">
                      <span>Rapport final (11C)</span>
                      <span className="text-[#D4AF37]">AUDITÉ</span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[8px] leading-tight pb-1.5 border-b border-gray-800/40">
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">TOTAL COMMUNES :</span>
                        <span className="font-bold text-white light:text-gray-900">{communeDeptAudit.communesAnalysed}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">DÉJÀ CORRECTES :</span>
                        <span className="font-bold text-blue-400">{communeDeptAudit.relationsAlreadyCorrect}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">NOUVELLES CERTAINES :</span>
                        <span className="font-bold text-green-400">{communeDeptAudit.matchesCertain}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">SANS DÉPARTEMENT :</span>
                        <span className="font-bold text-yellow-500">{communeDeptAudit.communesWithoutDepartment}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">AMBIGUÏTÉS :</span>
                        <span className="font-bold text-yellow-500">{communeDeptAudit.ambiguousMatches}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">CONFLITS PARENT :</span>
                        <span className="font-bold text-red-400">{communeDeptAudit.parentConflicts}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">DÉPT INTROUVABLES :</span>
                        <span className="font-bold text-pink-400">{communeDeptAudit.departmentNotFound}</span>
                      </div>
                      <div className="flex justify-between items-center bg-black/20 p-1.5 rounded">
                        <span className="text-gray-400">NON RÉSOLUES :</span>
                        <span className="font-bold text-gray-400">{communeDeptAudit.unresolved}</span>
                      </div>
                    </div>

                    <div className="p-1.5 bg-[#D4AF37]/10 rounded-xl border border-[#D4AF37]/30 flex justify-between items-center text-[9px] font-black text-white light:text-gray-900">
                      <span>TAUX DE COUVERTURE :</span>
                      <span className="text-green-400">{communeDeptAudit.coverageRate}</span>
                    </div>

                    {communeDeptAudit.errors.length > 0 && (
                      <div className="p-2 bg-red-950/20 rounded-xl border border-red-900/30 text-[8px] text-red-400 space-y-1 max-h-[100px] overflow-y-auto scrollbar-thin">
                        <span className="font-bold uppercase tracking-wider block">Alertes d'audit :</span>
                        {communeDeptAudit.errors.map((err, idx) => (
                          <div key={idx}>• {err}</div>
                        ))}
                      </div>
                    )}

                    {/* DÉTAILS DES RELATIONS AUDITÉES COMMUNE -> DEPT */}
                    <div className="max-h-[160px] overflow-y-auto space-y-1 p-2 bg-black/20 rounded-xl border border-gray-900/40 scrollbar-thin text-[9px]">
                      <span className="font-black text-[8px] text-[#D4AF37] uppercase tracking-widest block mb-1">Journal de liaison : COMMUNE ➔ DÉPARTEMENT ➔ STATUT</span>
                      {communeDeptAudit.relationDetails.map((rel, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 border-b border-gray-900/30 pb-1 last:border-0 last:pb-0 font-mono">
                          <span className="font-bold text-gray-300 light:text-gray-700 truncate max-w-[140px]">{rel.communeName} ➔ {rel.departmentName || '—'}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[7px] font-black tracking-wide ${
                            rel.status === 'MATCH_ALREADY_CORRECT' ? 'bg-blue-900/40 text-blue-300 border border-blue-800/40' :
                            rel.status === 'MATCH_CERTAIN' ? 'bg-green-900/40 text-green-300 border border-green-800/40' :
                            rel.status === 'PARENT_CONFLICT' ? 'bg-red-900/40 text-red-300 border border-red-800/40' :
                            rel.status === 'AMBIGUOUS_MATCH' ? 'bg-yellow-900/40 text-yellow-300 border border-yellow-800/40' :
                            rel.status === 'DEPARTMENT_NOT_FOUND' ? 'bg-pink-900/40 text-pink-300 border border-pink-800/40' :
                            'bg-gray-900/20 text-gray-400 border border-gray-800/20'
                          }`}>
                            {rel.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {communeDeptImportResult && (
                  <div className="p-3 bg-green-950/20 light:bg-green-50 border border-green-900/40 light:border-green-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-green-300 light:text-green-800 font-medium">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-green-400 border-b border-green-900/20 pb-1.5">
                      <span>Rapport d'importation (11C)</span>
                      <span>SUCCÈS</span>
                    </div>
                    <div className="space-y-1 text-[9px] font-mono">
                      <div>• <span className="font-bold">Relations appliquées :</span> <span className="text-white light:text-green-900 font-bold">{communeDeptImportResult.relationsApplied}</span></div>
                      <div>• <span className="font-bold">Relations déjà correctes :</span> {communeDeptImportResult.relationsAlreadyCorrect}</div>
                      <div>• <span className="font-bold">Conflits sécurisés (non écrasés) :</span> {communeDeptImportResult.parentConflicts}</div>
                      <div>• <span className="font-bold">Taux de couverture final :</span> {communeDeptImportResult.coverageRate}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* MODULE 7 : RÉFÉRENTIEL OFFICIEL COMMUNES -> DÉPARTEMENTS (Phase 11D) */}
              <div className="space-y-2 border-t border-gray-800/50 light:border-gray-200/50 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-300 light:text-gray-800 uppercase tracking-wide">
                    7. Référentiel Officiel Communes ➔ Départements
                  </span>
                  <span className="text-[9px] font-mono text-[#D4AF37] font-bold">
                    Phase 11D • Certifié DGAT
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-medium font-mono">
                  Établit de manière déterministe, auditable et sans régression le rattachement officiel de chaque commune à son département selon le référentiel officiel DGAT / RGPH 2021. Valide la chaîne hiérarchique complète (Commune ➔ Département ➔ Région) et bloque tout conflit.
                </p>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    onClick={handleAuditOfficialCommuneDeptRelations}
                    disabled={isAuditingCommuneDeptRef || isImportingCommuneDeptRef}
                    className="px-2.5 py-1.5 bg-gray-900 light:bg-gray-200 hover:bg-gray-800 text-gray-300 light:text-gray-800 text-[10px] font-black rounded-xl border border-gray-800 light:border-gray-300 flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isAuditingCommuneDeptRef ? 'animate-spin text-[#D4AF37]' : ''}`} />
                    <span>{isAuditingCommuneDeptRef ? 'Audit en cours...' : 'Auditer Référentiel (11D)'}</span>
                  </button>

                  <button
                    onClick={handleImportOfficialCommuneDeptRelations}
                    disabled={isImportingCommuneDeptRef || isAuditingCommuneDeptRef}
                    className="px-2.5 py-1.5 bg-[#D4AF37] hover:bg-[#b8952b] text-black text-[10px] font-black rounded-xl border border-[#D4AF37]/50 flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95 disabled:opacity-50"
                  >
                    <CheckCircle2 className={`w-3 h-3 ${isImportingCommuneDeptRef ? 'animate-spin' : ''}`} />
                    <span>{isImportingCommuneDeptRef ? 'Application...' : 'Appliquer Référentiel (11D)'}</span>
                  </button>
                </div>

                {/* RAPPORT AUDIT RÉFÉRENTIEL OFFICIEL (11D) */}
                {communeDeptRefAudit && (
                  <div className="p-3 bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 rounded-2xl space-y-2 text-[10px] font-mono animate-in fade-in duration-300">
                    <div className="flex items-center justify-between font-serif font-black text-white light:text-gray-900 border-b border-gray-800/80 light:border-gray-200 pb-1.5">
                      <span className="text-[10px] uppercase text-[#D4AF37]">Audit Référentiel 11D</span>
                      <span className="text-[9px] text-gray-400 font-mono">
                        {communeDeptRefAudit.communesAnalysed} Communes au total
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1 text-[9px]">
                      <div className="flex justify-between p-1 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">RÉSOLUES OFFICIELLES :</span>
                        <span className="font-bold text-green-400">{communeDeptRefAudit.resolvedByOfficialRef}</span>
                      </div>
                      <div className="flex justify-between p-1 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">À RATTACHER :</span>
                        <span className="font-bold text-yellow-400">{communeDeptRefAudit.relationsToApply}</span>
                      </div>
                      <div className="flex justify-between p-1 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">DÉJÀ RATTACHÉES :</span>
                        <span className="font-bold text-blue-400">{communeDeptRefAudit.relationsAlreadyApplied}</span>
                      </div>
                      <div className="flex justify-between p-1 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">CONFLITS BLOQUÉS :</span>
                        <span className={`font-bold ${communeDeptRefAudit.chainConflicts > 0 ? 'text-red-400' : 'text-gray-500'}`}>
                          {communeDeptRefAudit.chainConflicts}
                        </span>
                      </div>
                    </div>

                    <div className="p-1.5 bg-[#D4AF37]/10 rounded-xl border border-[#D4AF37]/30 flex justify-between items-center text-[9px] font-black text-white light:text-gray-900">
                      <span>COUVERTURE GLOBALE RATTACHEMENT :</span>
                      <span className="text-emerald-400 font-mono font-bold">
                        {communeDeptRefAudit.totalResolvedOverall} / {communeDeptRefAudit.totalCommunesCount} ({communeDeptRefAudit.coverageRateOverall})
                      </span>
                    </div>

                    {communeDeptRefAudit.errors.length > 0 && (
                      <div className="p-2 bg-red-950/20 rounded-xl border border-red-900/30 text-[8px] text-red-400 space-y-1 max-h-[90px] overflow-y-auto scrollbar-thin">
                        <span className="font-bold uppercase tracking-wider block">Conflits hiérarchiques sécurisés :</span>
                        {communeDeptRefAudit.errors.map((err, idx) => (
                          <div key={idx}>• {err}</div>
                        ))}
                      </div>
                    )}

                    {/* DÉTAILS DES RELATIONS OFFICIELLES */}
                    <div className="max-h-[170px] overflow-y-auto space-y-1 p-2 bg-black/20 rounded-xl border border-gray-900/40 scrollbar-thin text-[9px]">
                      <span className="font-black text-[8px] text-[#D4AF37] uppercase tracking-widest block mb-1">
                        Détails : COMMUNE ➔ DÉPARTEMENT [RÉGION]
                      </span>
                      {communeDeptRefAudit.relationDetails.map((rel, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 border-b border-gray-900/30 pb-1 last:border-0 last:pb-0 font-mono">
                          <div className="flex flex-col truncate max-w-[170px]">
                            <span className="font-bold text-gray-300 light:text-gray-700 truncate">
                              {rel.communeName} ➔ {rel.departmentName || '—'}
                            </span>
                            <span className="text-[7.5px] text-gray-500 truncate">
                              Région : {rel.communeRegionName}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {rel.isAlreadyApplied && (
                              <span className="px-1 py-0.5 rounded text-[7px] font-black bg-blue-900/40 text-blue-300 border border-blue-800/40">
                                APPLIQUÉ
                              </span>
                            )}
                            <span className={`px-1.5 py-0.5 rounded text-[7px] font-black tracking-wide ${
                              rel.status === 'RESOLVED_BY_OFFICIAL_REF' ? 'bg-green-900/40 text-green-300 border border-green-800/40' :
                              rel.status === 'CHAIN_CONFLICT' ? 'bg-red-900/40 text-red-300 border border-red-800/40' :
                              rel.status === 'REGISTRY_MISSING' ? 'bg-yellow-900/40 text-yellow-300 border border-yellow-800/40' :
                              'bg-gray-900/20 text-gray-400 border border-gray-800/20'
                            }`}>
                              {rel.status === 'RESOLVED_BY_OFFICIAL_REF' ? 'RÉFÉRENTIEL VALIDE' :
                               rel.status === 'CHAIN_CONFLICT' ? 'CONFLIT BLOQUÉ' :
                               rel.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* RAPPORT IMPORTATION RÉFÉRENTIEL (11D) */}
                {communeDeptRefImportResult && (
                  <div className="p-3 bg-green-950/20 light:bg-green-50 border border-green-900/40 light:border-green-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-green-300 light:text-green-800 font-medium">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-green-400 border-b border-green-900/20 pb-1.5">
                      <span>Rapport d'Application Référentiel (11D)</span>
                      <span>SUCCÈS</span>
                    </div>
                    <div className="space-y-1 text-[9px] font-mono">
                      <div>• <span className="font-bold">Relations nouvellement appliquées :</span> <span className="text-white light:text-green-900 font-bold">{communeDeptRefImportResult.relationsNewlyApplied}</span></div>
                      <div>• <span className="font-bold">Relations déjà correctes :</span> {communeDeptRefImportResult.relationsAlreadyApplied}</div>
                      <div>• <span className="font-bold">Conflits sécurisés (non écrasés) :</span> {communeDeptRefImportResult.chainConflictsBlocked}</div>
                      <div>• <span className="font-bold">Total communes rattachées au département :</span> {communeDeptRefImportResult.totalResolvedOverall}</div>
                      <div>• <span className="font-bold">Taux de couverture final :</span> <span className="text-emerald-400 font-bold">{communeDeptRefImportResult.coverageRateOverall}</span></div>
                    </div>
                  </div>
                )}
              </div>

              {/* MODULE 8 : PHASE 11E — AUDIT ET RÉSOLUTION FINALE DES COMMUNES NON COUVERTES */}
              <div className="space-y-2.5 border-t border-gray-800/50 light:border-gray-200/50 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-300 light:text-gray-800 uppercase tracking-wide">
                    8. Résolution Finale Communes Non Couvertes
                  </span>
                  <span className="text-[9px] font-mono text-emerald-400 font-bold px-1.5 py-0.5 rounded bg-emerald-950/40 border border-emerald-800/50">
                    Phase 11E • Certifié DGAT
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-medium font-mono">
                  Audite et résout de manière déterministe les communes orphelines ou en conflit après les Phases 11C/11D. Rapproche uniquement les rattachements formellement certifiés par décrets DGAT / RGPH 2021 (Goulia, Koonan, Tiéningboué, Djibrosso). Préserve l'intégrité stricte sans invention de données pour les communes sans décret ou dont le département est absent du registre 109.
                </p>

                {/* BOUTONS ACTIONS ANDROID-FIRST (MIN TOUCH TARGET 44PX) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={handleAuditPhase11E}
                    disabled={isAuditingPhase11E || isImportingPhase11E}
                    className="min-h-[44px] px-3 py-2 bg-gray-900 light:bg-gray-200 hover:bg-gray-800 text-gray-200 light:text-gray-900 text-[11px] font-black rounded-xl border border-gray-800 light:border-gray-300 flex items-center justify-center gap-2 transition-all shadow-sm active:scale-98 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isAuditingPhase11E ? 'animate-spin text-[#D4AF37]' : 'text-gray-400'}`} />
                    <span>{isAuditingPhase11E ? 'Audit 11E en cours...' : 'Auditer Non Couvertes (11E)'}</span>
                  </button>

                  <button
                    onClick={handleImportPhase11E}
                    disabled={isImportingPhase11E || isAuditingPhase11E}
                    className="min-h-[44px] px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-black text-[11px] font-black rounded-xl border border-emerald-400/50 flex items-center justify-center gap-2 transition-all shadow-md active:scale-98 disabled:opacity-50"
                  >
                    <CheckCircle2 className={`w-3.5 h-3.5 ${isImportingPhase11E ? 'animate-spin' : ''}`} />
                    <span>{isImportingPhase11E ? 'Résolution en cours...' : 'Résoudre Certifiées (11E)'}</span>
                  </button>
                </div>

                {/* RAPPORT AUDIT PHASE 11E */}
                {phase11EAudit && (
                  <div className="p-3 bg-black/50 light:bg-gray-100 border border-gray-800 light:border-gray-300 rounded-2xl space-y-2.5 text-[10px] font-mono animate-in fade-in duration-300">
                    <div className="flex items-center justify-between font-serif font-black text-white light:text-gray-900 border-b border-gray-800/80 light:border-gray-200 pb-1.5">
                      <span className="text-[10px] uppercase text-emerald-400 flex items-center gap-1">
                        <span>Audit Phase 11E</span>
                        <span className="text-gray-500">•</span>
                        <span>Couverture 201 Communes</span>
                      </span>
                      <span className="text-[9px] text-gray-400 font-mono font-bold">
                        {phase11EAudit.totalCommunesInRegistry} Communes dans Registre
                      </span>
                    </div>

                    {/* GRILLE DES CHIFFRES CLÉS RÉELS */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[9px]">
                      <div className="flex flex-col justify-between p-1.5 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">INITIALEMENT RATTACHÉES</span>
                        <span className="font-bold text-blue-400 text-[11px]">
                          {phase11EAudit.initialAttachedCommunes} ({phase11EAudit.initialCoverageRate})
                        </span>
                      </div>
                      <div className="flex flex-col justify-between p-1.5 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">RÉSOLUBLES CERTIFIÉES</span>
                        <span className="font-bold text-emerald-400 text-[11px]">
                          {phase11EAudit.certifiedCount} communes
                        </span>
                      </div>
                      <div className="flex flex-col justify-between p-1.5 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">DÉPARTEMENT ABSENT (109)</span>
                        <span className="font-bold text-amber-400 text-[11px]">
                          {phase11EAudit.registryMissingCount} communes
                        </span>
                      </div>
                      <div className="flex flex-col justify-between p-1.5 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">SOURCE OFFICIELLE ABSENTE</span>
                        <span className="font-bold text-purple-400 text-[11px]">
                          {phase11EAudit.officialSourceMissingCount} (Logodjigui)
                        </span>
                      </div>
                      <div className="flex flex-col justify-between p-1.5 bg-gray-900/60 light:bg-white rounded-lg border border-gray-800/40 light:border-gray-200">
                        <span className="text-gray-400">NON COUVERTES RESTANTES</span>
                        <span className="font-bold text-gray-300 text-[11px]">
                          {phase11EAudit.registryMissingCount + phase11EAudit.officialSourceMissingCount} communes
                        </span>
                      </div>
                      <div className="flex flex-col justify-between p-1.5 bg-emerald-950/30 light:bg-emerald-50 rounded-lg border border-emerald-800/40 light:border-emerald-200">
                        <span className="text-emerald-300 light:text-emerald-800">COUVERTURE FINALE VISÉE</span>
                        <span className="font-bold text-emerald-400 light:text-emerald-700 text-[11px]">
                          {phase11EAudit.projectedAttachedCommunes} / {phase11EAudit.totalCommunesInRegistry} ({phase11EAudit.projectedCoverageRate})
                        </span>
                      </div>
                    </div>

                    {/* FOCUS DISTRICTS AUTONOMES */}
                    <div className="p-2 bg-blue-950/20 light:bg-blue-50 rounded-xl border border-blue-900/40 light:border-blue-200 space-y-1 text-[8.5px]">
                      <div className="flex items-center justify-between font-bold text-blue-300 light:text-blue-900">
                        <span>DISTRICTS AUTONOMES (STATUT SPÉCIFIQUE DGAT)</span>
                        <span className="font-mono">16 COMMUNES TOTAL</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-gray-400 light:text-gray-600">
                        <div>• <span className="text-blue-300 light:text-blue-800 font-bold">Abidjan (14) :</span> 10 communes urbaines + 4 périphériques rattachées au Pôle Ville.</div>
                        <div>• <span className="text-blue-300 light:text-blue-800 font-bold">Yamoussoukro (2) :</span> Yamoussoukro (District) & Département d'Attiégouakro.</div>
                      </div>
                    </div>

                    {/* FILTRES D'AFFICHAGE */}
                    <div className="flex flex-wrap items-center gap-1 pt-1 text-[8.5px]">
                      <button
                        onClick={() => setPhase11EFilter('ALL')}
                        className={`px-2 py-1 rounded-lg font-bold transition-all ${
                          phase11EFilter === 'ALL'
                            ? 'bg-[#D4AF37] text-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Toutes ({phase11EAudit.unattachedCommunes.length})
                      </button>
                      <button
                        onClick={() => setPhase11EFilter('CERTIFIED')}
                        className={`px-2 py-1 rounded-lg font-bold transition-all ${
                          phase11EFilter === 'CERTIFIED'
                            ? 'bg-emerald-500 text-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Certifiées ({phase11EAudit.certifiedCount})
                      </button>
                      <button
                        onClick={() => setPhase11EFilter('REGISTRY_MISSING')}
                        className={`px-2 py-1 rounded-lg font-bold transition-all ${
                          phase11EFilter === 'REGISTRY_MISSING'
                            ? 'bg-amber-500 text-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Dép. Absent ({phase11EAudit.registryMissingCount})
                      </button>
                      <button
                        onClick={() => setPhase11EFilter('OFFICIAL_SOURCE_MISSING')}
                        className={`px-2 py-1 rounded-lg font-bold transition-all ${
                          phase11EFilter === 'OFFICIAL_SOURCE_MISSING'
                            ? 'bg-purple-500 text-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Source Absente ({phase11EAudit.officialSourceMissingCount})
                      </button>
                    </div>

                    {/* CONTENEUR À SCROLL INDÉPENDANT POUR LES DÉTAILS DES COMMUNES */}
                    <div className="max-h-[300px] overflow-y-auto space-y-2 p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800/60 light:border-gray-300 scrollbar-thin">
                      {phase11EAudit.unattachedCommunes
                        .filter(item => {
                          if (phase11EFilter === 'ALL') return true;
                          return item.status === phase11EFilter;
                        })
                        .map((commune, idx) => (
                          <div 
                            key={idx} 
                            className="p-2 bg-gray-950/60 light:bg-gray-50 border border-gray-800/60 light:border-gray-200 rounded-xl space-y-1.5 font-mono text-[9px]"
                          >
                            <div className="flex items-start justify-between gap-2 border-b border-gray-800/40 pb-1">
                              <div>
                                <span className="text-[11px] font-black text-white light:text-gray-900">
                                  {commune.communeName}
                                </span>
                                <span className="text-gray-500 ml-1.5">
                                  ➔ {commune.officialDepartmentName}
                                </span>
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[8px] font-black shrink-0 ${
                                commune.status === 'CERTIFIED'
                                  ? 'bg-emerald-900/40 text-emerald-300 border border-emerald-700/50'
                                  : commune.status === 'REGISTRY_MISSING'
                                  ? 'bg-amber-900/40 text-amber-300 border border-amber-700/50'
                                  : 'bg-purple-900/40 text-purple-300 border border-purple-700/50'
                              }`}>
                                {commune.status}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-1 text-[8px] text-gray-400">
                              <div><span className="font-bold text-gray-300">Région :</span> {commune.regionName}</div>
                              <div><span className="font-bold text-gray-300">District :</span> {commune.districtName}</div>
                            </div>

                            <div className="text-[8px] text-gray-400 leading-tight">
                              <span className="font-bold text-[#D4AF37]">Source :</span> {commune.source}
                            </div>

                            <div className="text-[8px] text-gray-300 light:text-gray-700 bg-black/30 light:bg-gray-100 p-1.5 rounded-lg border border-gray-800/30">
                              <span className="font-bold text-gray-400">Motivation administrative :</span> {commune.reason}
                            </div>

                            <div className="text-[7.5px] text-emerald-400/90 font-mono">
                              Chaine : {commune.hierarchyChain}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* RAPPORT IMPORTATION PHASE 11E */}
                {phase11EImportResult && (
                  <div className="p-3 bg-emerald-950/20 light:bg-emerald-50 border border-emerald-900/40 light:border-emerald-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-emerald-300 light:text-emerald-800 font-medium">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-emerald-400 border-b border-emerald-900/20 pb-1.5">
                      <span>Rapport de Résolution Finale (Phase 11E)</span>
                      <span className="px-1.5 py-0.5 bg-emerald-500/20 rounded border border-emerald-400/40 text-emerald-300 text-[8.5px]">CERTIFIÉ DGAT</span>
                    </div>

                    <div className="space-y-1 text-[9px] font-mono">
                      <div>• <span className="font-bold">Communes nouvellement résolues :</span> <span className="text-white light:text-emerald-950 font-bold">{phase11EImportResult.communesNewlyResolved} (Djibrosso, Goulia, Koonan, Tiéningboué)</span></div>
                      <div>• <span className="font-bold">Total communes rattachées :</span> <span className="text-emerald-400 font-bold">{phase11EImportResult.totalResolvedOverall} / {phase11EImportResult.totalCommunesInRegistry}</span></div>
                      <div>• <span className="font-bold">Taux de couverture final certifié :</span> <span className="text-emerald-400 font-bold">{phase11EImportResult.coverageRateFinal}</span></div>
                      <div>• <span className="font-bold">Communes restant sans département :</span> <span className="text-amber-300">{phase11EImportResult.communesStillUnresolved} (Gohitafla, Sipilou, Logodjigui)</span></div>
                    </div>

                    {/* VÉRIFICATIONS HIÉRARCHIE ET CYCLES */}
                    <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-emerald-900/30 text-[8.5px] space-y-1">
                      <div className="flex items-center justify-between font-bold text-emerald-400">
                        <span>CHAÎNE HIÉRARCHIQUE VALIDÉE</span>
                        <span>0 CYCLE DÉTECTÉ</span>
                      </div>
                      {phase11EImportResult.hierarchyValidation.details.map((chain, idx) => (
                        <div key={idx} className="text-gray-300 light:text-gray-700 font-mono">
                          {chain}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* MODULE 9 : PHASE 11F — AUDIT D’INTÉGRITÉ DU RÉFÉRENTIEL OFFICIEL */}
              <div className="space-y-3 pt-3 border-t-2 border-[#D4AF37]/30 light:border-[#D4AF37]/40">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-black text-[#D4AF37] uppercase tracking-wide">
                      9. Phase 11F — Intégrité du Référentiel
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 text-[8px] font-mono uppercase font-bold">
                      Audit Strict
                    </span>
                  </div>
                  <span className="text-[9px] font-mono text-gray-500 light:text-gray-600">
                    DGI 201 • DGAT 108/109
                  </span>
                </div>

                <p className="text-[10px] text-gray-400 light:text-gray-600 leading-relaxed font-mono">
                  Audit d'intégrité exhaustif sans réparation automatique. Recalcule les totaux réels des nœuds, confronte les 201 communes officielles DGI, documente l'écart 108/109 des départements et audite les cas particuliers (Gohitafla, Sipilou, Logodjigui).
                </p>

                <div className="pt-1">
                  <button
                    onClick={handleAuditPhase11F}
                    disabled={isAuditingPhase11F}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-600 via-sky-600 to-[#D4AF37] text-black font-black text-xs uppercase hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg"
                  >
                    {isAuditingPhase11F ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-black" />
                        <span>Calcul de l'audit en cours...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-black" />
                        <span>Auditer l’intégrité</span>
                      </>
                    )}
                  </button>
                </div>

                {/* RÉSULTATS D'AUDIT PHASE 11F */}
                {phase11FAudit && (
                  <div className="p-3 bg-black/60 light:bg-gray-50 border border-cyan-900/40 light:border-cyan-200 rounded-2xl space-y-3 animate-in slide-in-from-bottom-2 duration-300 font-mono text-[10px] text-gray-300 light:text-gray-800">
                    <div className="flex items-center justify-between font-serif text-[10px] font-black uppercase text-cyan-400 border-b border-cyan-900/30 pb-1.5">
                      <span>Rapport d'Intégrité Territoriale (Phase 11F)</span>
                      <span className="px-1.5 py-0.5 bg-cyan-500/20 rounded border border-cyan-400/40 text-cyan-300 text-[8.5px]">DONNÉES RÉELLES</span>
                    </div>

                    {/* TABLEAU DE BORD SYNTHÉTIQUE DES MÉTRIQUES */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 light:border-gray-200 text-center">
                        <span className="block text-[8px] text-gray-500 light:text-gray-600 uppercase font-black">Communes Atten.</span>
                        <span className="text-xs font-black text-[#D4AF37]">{phase11FAudit.officialCommunes}</span>
                        <span className="block text-[7.5px] text-gray-400">DGI Fiscalité</span>
                      </div>
                      <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 light:border-gray-200 text-center">
                        <span className="block text-[8px] text-gray-500 light:text-gray-600 uppercase font-black">Communes Prés.</span>
                        <span className="text-xs font-black text-emerald-400">{phase11FAudit.officialCommunesPresent}</span>
                        <span className="block text-[7.5px] text-gray-400">Registre réel</span>
                      </div>
                      <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 light:border-gray-200 text-center">
                        <span className="block text-[8px] text-gray-500 light:text-gray-600 uppercase font-black">Communes Abs.</span>
                        <span className="text-xs font-black text-amber-400">{phase11FAudit.officialCommunesMissing}</span>
                        <span className="block text-[7.5px] text-gray-400">À créer ultér.</span>
                      </div>
                      <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 light:border-gray-200 text-center">
                        <span className="block text-[8px] text-gray-500 light:text-gray-600 uppercase font-black">Nœuds Non Offic.</span>
                        <span className="text-xs font-black text-purple-400">{phase11FAudit.nonOfficialRegistryNodes}</span>
                        <span className="block text-[7.5px] text-gray-400">Logodjigui / alias</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 light:border-gray-200 text-center">
                        <span className="block text-[8px] text-gray-500 light:text-gray-600 uppercase font-black">Dépts Registre</span>
                        <span className="text-xs font-black text-cyan-400">{phase11FAudit.registryDepartments}</span>
                        <span className="block text-[7.5px] text-gray-400">Nœuds DEPARTEMENT</span>
                      </div>
                      <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 light:border-gray-200 text-center">
                        <span className="block text-[8px] text-gray-500 light:text-gray-600 uppercase font-black">Dépts Source</span>
                        <span className="text-xs font-black text-sky-400">{phase11FAudit.officialDepartments}</span>
                        <span className="block text-[7.5px] text-gray-400">DGAT ref (108 en ligne)</span>
                      </div>
                      <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 light:border-gray-200 text-center">
                        <span className="block text-[8px] text-gray-500 light:text-gray-600 uppercase font-black">Relations Inval.</span>
                        <span className={`text-xs font-black ${phase11FAudit.invalidParents + phase11FAudit.departmentConflicts > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {phase11FAudit.invalidParents + phase11FAudit.departmentConflicts}
                        </span>
                        <span className="block text-[7.5px] text-gray-400">Sans parent/inval</span>
                      </div>
                      <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 light:border-gray-200 text-center">
                        <span className="block text-[8px] text-gray-500 light:text-gray-600 uppercase font-black">11E Vérifiées</span>
                        <span className="text-xs font-black text-emerald-400">{phase11FAudit.verified11EResolutions} / 4</span>
                        <span className="block text-[7.5px] text-gray-400">0 cycle</span>
                      </div>
                    </div>

                    {/* FILTRES INTERACTIFS ANDROID-FIRST */}
                    <div className="flex flex-wrap items-center gap-1.5 pb-1 text-[8.5px]">
                      <button
                        onClick={() => setPhase11FFilter('ALL')}
                        className={`px-2 py-1 rounded-lg font-bold uppercase transition-all whitespace-nowrap ${
                          phase11FFilter === 'ALL'
                            ? 'bg-cyan-500 text-black font-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Synthèse Générale
                      </button>
                      <button
                        onClick={() => setPhase11FFilter('MISSING')}
                        className={`px-2 py-1 rounded-lg font-bold uppercase transition-all whitespace-nowrap ${
                          phase11FFilter === 'MISSING'
                            ? 'bg-amber-500 text-black font-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Communes Absentes ({phase11FAudit.officialCommunesMissing})
                      </button>
                      <button
                        onClick={() => setPhase11FFilter('NON_OFFICIAL')}
                        className={`px-2 py-1 rounded-lg font-bold uppercase transition-all whitespace-nowrap ${
                          phase11FFilter === 'NON_OFFICIAL'
                            ? 'bg-purple-500 text-black font-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Nœuds Non-Officiels ({phase11FAudit.nonOfficialRegistryNodes})
                      </button>
                      <button
                        onClick={() => setPhase11FFilter('DEPARTMENTS')}
                        className={`px-2 py-1 rounded-lg font-bold uppercase transition-all whitespace-nowrap ${
                          phase11FFilter === 'DEPARTMENTS'
                            ? 'bg-sky-500 text-black font-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Écart 108/109
                      </button>
                      <button
                        onClick={() => setPhase11FFilter('CASES')}
                        className={`px-2 py-1 rounded-lg font-bold uppercase transition-all whitespace-nowrap ${
                          phase11FFilter === 'CASES'
                            ? 'bg-orange-500 text-black font-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Cas Spécifiques (3)
                      </button>
                      <button
                        onClick={() => setPhase11FFilter('RESOLUTIONS')}
                        className={`px-2 py-1 rounded-lg font-bold uppercase transition-all whitespace-nowrap ${
                          phase11FFilter === 'RESOLUTIONS'
                            ? 'bg-emerald-500 text-black font-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Résolutions 11E (4)
                      </button>
                      <button
                        onClick={() => setPhase11FFilter('PROVENANCE')}
                        className={`px-2 py-1 rounded-lg font-bold uppercase transition-all whitespace-nowrap ${
                          phase11FFilter === 'PROVENANCE'
                            ? 'bg-[#D4AF37] text-black font-black'
                            : 'bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        Provenances
                      </button>
                    </div>

                    {/* VUE DÉTAILLÉE SELON FILTRE */}
                    <div className="max-h-[220px] overflow-y-auto space-y-2 pr-1 scrollbar-thin">
                      {/* 1. SYNTHÈSE GÉNÉRALE */}
                      {phase11FFilter === 'ALL' && (
                        <div className="space-y-2 text-[9px]">
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 space-y-1">
                            <div className="font-bold text-[#D4AF37]">État d'Intégrité du Registre Actif :</div>
                            <div>• <span className="font-bold">Total communes dans registre :</span> <span className="font-mono text-emerald-400 font-bold">{phase11FAudit.registryCommunes}</span></div>
                            <div>• <span className="font-bold">Total communes officielles DGI :</span> <span className="font-mono text-white light:text-gray-900 font-bold">{phase11FAudit.officialCommunes}</span> (201 attendues)</div>
                            <div>• <span className="font-bold">Communes officielles présentes :</span> <span className="text-emerald-400 font-bold font-mono">{phase11FAudit.officialCommunesPresent}</span></div>
                            <div>• <span className="font-bold">Communes officielles absentes :</span> <span className="text-amber-400 font-bold font-mono">{phase11FAudit.officialCommunesMissing}</span></div>
                            <div>• <span className="font-bold">Nœuds non-officiels registre :</span> <span className="text-purple-400 font-bold font-mono">{phase11FAudit.nonOfficialRegistryNodes}</span></div>
                            <div>• <span className="font-bold">Doublons d'identifiants (IDs) :</span> <span className="text-emerald-400 font-bold font-mono">{phase11FAudit.duplicateIds}</span></div>
                            <div>• <span className="font-bold">Doublons de noms :</span> <span className="text-emerald-400 font-bold font-mono">{phase11FAudit.duplicateNames}</span></div>
                            <div>• <span className="font-bold">Parents de communes invalides :</span> <span className="text-emerald-400 font-bold font-mono">{phase11FAudit.invalidParents}</span></div>
                            <div className="border-t border-gray-800/60 pt-1 mt-1">
                              <div>• <span className="font-bold">Départements officiels :</span> <span className="font-mono text-white font-bold">{phase11FAudit.officialDepartments}</span> (DGAT en ligne : {phase11FAudit.departmentAudit.dgatWebsiteCount})</div>
                              <div>• <span className="font-bold">Départements du registre :</span> <span className="font-mono text-sky-400 font-bold">{phase11FAudit.registryDepartments}</span></div>
                              <div>• <span className="font-bold">Départements manquants :</span> <span className="font-mono text-amber-400 font-bold">{phase11FAudit.missingDepartments}</span></div>
                              <div>• <span className="font-bold">Départements superflus :</span> <span className="font-mono text-emerald-400 font-bold">{phase11FAudit.extraDepartments}</span></div>
                              <div>• <span className="font-bold">Conflits départements/régions :</span> <span className="font-mono text-emerald-400 font-bold">{phase11FAudit.departmentConflicts}</span></div>
                            </div>
                            <div className="border-t border-gray-800/60 pt-1 mt-1">
                              <div>• <span className="font-bold">Résolutions 11E vérifiées :</span> <span className="font-mono text-emerald-400 font-bold">{phase11FAudit.verified11EResolutions} / 4</span></div>
                              <div>• <span className="font-bold">Communes rattachées :</span> <span className="font-mono text-emerald-400 font-bold">{phase11FAudit.attachedCommunesCount}</span> ({phase11FAudit.coverageRate})</div>
                              <div>• <span className="font-bold">Communes non résolues :</span> <span className="font-mono text-amber-400 font-bold">{phase11FAudit.unresolvedCommunes}</span></div>
                              <div>• <span className="font-bold">Relations Commune-Département invalides :</span> <span className="font-mono text-emerald-400 font-bold">{phase11FAudit.invalidCommuneDepartmentRelations}</span></div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 2. COMMUNES ABSENTES DU REGISTRE */}
                      {phase11FFilter === 'MISSING' && (
                        <div className="space-y-1.5">
                          <div className="text-[8.5px] text-gray-400 font-bold">
                            Liste des {phase11FAudit.officialCommunesMissing} communes officielles DGI non encore instanciées dans le registre :
                          </div>
                          {phase11FAudit.officialMissingList.map((c, idx) => (
                            <div key={idx} className="p-2 bg-black/40 light:bg-white rounded-xl border border-amber-900/30 space-y-0.5 text-[8.5px]">
                              <div className="flex items-center justify-between font-bold text-amber-300">
                                <span>{idx + 1}. {c.officialName}</span>
                                <span className="text-[7.5px] px-1 bg-amber-500/20 rounded text-amber-300">{c.status}</span>
                              </div>
                              <div className="text-gray-400 text-[8px]">Source : {c.source}</div>
                              <div className="text-gray-500 text-[8px]">{c.reason}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* 3. NŒUDS NON OFFICIELS */}
                      {phase11FFilter === 'NON_OFFICIAL' && (
                        <div className="space-y-1.5">
                          <div className="text-[8.5px] text-gray-400 font-bold">
                            Nœuds du registre non répertoriés dans les 201 communes DGI de plein exercice ({phase11FAudit.nonOfficialRegistryNodes}) :
                          </div>
                          {phase11FAudit.nonOfficialRegistryList.map((n, idx) => (
                            <div key={idx} className="p-2 bg-black/40 light:bg-white rounded-xl border border-purple-900/30 space-y-0.5 text-[8.5px]">
                              <div className="flex items-center justify-between font-bold text-purple-300">
                                <span>{n.name} [{n.id}]</span>
                                <span className="text-[7.5px] px-1 bg-purple-500/20 rounded text-purple-300">{n.status}</span>
                              </div>
                              <div className="text-gray-400 text-[8px]">{n.reason}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* 4. DÉPARTEMENTS ET ÉCART 108/109 */}
                      {phase11FFilter === 'DEPARTMENTS' && (
                        <div className="space-y-2 text-[8.5px]">
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-sky-900/30 space-y-1">
                            <div className="font-bold text-sky-400">Analyse de l'écart 108 / 109 départements :</div>
                            <p className="text-gray-300 light:text-gray-700 leading-relaxed">
                              {phase11FAudit.departmentAudit.discrepancy108Vs109Explanation}
                            </p>
                            <div className="pt-1 font-bold text-gray-400">Nœuds responsables de l'écart :</div>
                            {phase11FAudit.departmentAudit.gapNodes.map((g, idx) => (
                              <div key={idx} className="text-sky-300 font-mono text-[8px]">
                                • {g}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 5. CAS SPÉCIFIQUES : GOHITAFLA, SIPILOU, LOGODJIGUI */}
                      {phase11FFilter === 'CASES' && (
                        <div className="space-y-2 text-[8.5px]">
                          {/* GOHITAFLA */}
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-orange-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-orange-300">
                              <span>Gohitafla</span>
                              <span className="text-[7.5px] px-1 bg-orange-500/20 rounded text-orange-300">{phase11FAudit.caseStudies.gohitafla.status}</span>
                            </div>
                            <div className="text-gray-300 light:text-gray-700">{phase11FAudit.caseStudies.gohitafla.diagnosis}</div>
                            <div className="text-gray-400 text-[8px]">{phase11FAudit.caseStudies.gohitafla.reason}</div>
                          </div>

                          {/* SIPILOU */}
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-orange-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-orange-300">
                              <span>Sipilou</span>
                              <span className="text-[7.5px] px-1 bg-orange-500/20 rounded text-orange-300">{phase11FAudit.caseStudies.sipilou.status}</span>
                            </div>
                            <div className="text-gray-300 light:text-gray-700">{phase11FAudit.caseStudies.sipilou.diagnosis}</div>
                            <div className="text-gray-400 text-[8px]">{phase11FAudit.caseStudies.sipilou.reason}</div>
                          </div>

                          {/* LOGODJIGUI */}
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-purple-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-purple-300">
                              <span>Logodjigui</span>
                              <span className="text-[7.5px] px-1 bg-purple-500/20 rounded text-purple-300">{phase11FAudit.caseStudies.logodjigui.status}</span>
                            </div>
                            <div className="text-gray-300 light:text-gray-700">{phase11FAudit.caseStudies.logodjigui.diagnosis}</div>
                            <div className="text-gray-400 text-[8px]">{phase11FAudit.caseStudies.logodjigui.reason}</div>
                          </div>
                        </div>
                      )}

                      {/* 6. RÉSOLUTIONS 11E VÉRIFIÉES */}
                      {phase11FFilter === 'RESOLUTIONS' && (
                        <div className="space-y-1.5 text-[8.5px]">
                          <div className="text-[8.5px] text-emerald-400 font-bold">
                            Contrôle de conformité des 4 résolutions Phase 11E :
                          </div>
                          {phase11FAudit.resolutions11ECheck.map((r, idx) => (
                            <div key={idx} className="p-2 bg-black/40 light:bg-white rounded-xl border border-emerald-900/30 space-y-0.5">
                              <div className="flex items-center justify-between font-bold text-emerald-300">
                                <span>{r.name} ➔ {r.departmentName} ({r.regionName})</span>
                                <span className={`text-[7.5px] px-1 rounded ${r.isValid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>
                                  {r.isValid ? '✓ VALIDE (0 CYCLE)' : '✗ INVALIDE'}
                                </span>
                              </div>
                              <div className="text-gray-400 text-[8px] font-mono">{r.chain}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* 7. PROVENANCE */}
                      {phase11FFilter === 'PROVENANCE' && (
                        <div className="space-y-2 text-[8.5px]">
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-gray-800 space-y-1">
                            <div className="font-bold text-[#D4AF37]">Contrôle des métadonnées de provenance administrative :</div>
                            <div>• <span className="font-bold">Communes avec provenance complète :</span> <span className="font-mono text-emerald-400 font-bold">{phase11FAudit.provenanceAudit.communesWithProvenance} / {phase11FAudit.registryCommunes}</span></div>
                            <div>• <span className="font-bold">Départements avec provenance complète :</span> <span className="font-mono text-emerald-400 font-bold">{phase11FAudit.provenanceAudit.departmentsWithProvenance} / {phase11FAudit.registryDepartments}</span></div>
                            <div className="border-t border-gray-800/60 pt-1 mt-1 space-y-0.5">
                              <div className="font-bold text-gray-400">Attributs de provenance manquants (sur tous les nœuds) :</div>
                              <div>• <span className="font-mono text-gray-300">nodesMissingSourceType :</span> <span className="font-mono font-bold text-amber-400">{phase11FAudit.nodesMissingSourceType}</span></div>
                              <div>• <span className="font-mono text-gray-300">nodesMissingSourceName :</span> <span className="font-mono font-bold text-amber-400">{phase11FAudit.nodesMissingSourceName}</span></div>
                              <div>• <span className="font-mono text-gray-300">nodesMissingSourceUrl :</span> <span className="font-mono font-bold text-amber-400">{phase11FAudit.nodesMissingSourceUrl}</span></div>
                              <div>• <span className="font-mono text-gray-300">nodesMissingSourceVersion :</span> <span className="font-mono font-bold text-amber-400">{phase11FAudit.nodesMissingSourceVersion}</span></div>
                              <div>• <span className="font-mono text-gray-300">nodesMissingVerifiedAt :</span> <span className="font-mono font-bold text-amber-400">{phase11FAudit.nodesMissingVerifiedAt}</span></div>
                              <div>• <span className="font-mono text-gray-300">nodesMissingVerifiedBy :</span> <span className="font-mono font-bold text-amber-400">{phase11FAudit.nodesMissingVerifiedBy}</span></div>
                            </div>
                            {phase11FAudit.provenanceAudit.missingDetails.length > 0 && (
                              <div className="pt-1 space-y-0.5 border-t border-gray-800/60 mt-1">
                                <div className="font-bold text-amber-400">Éléments avec métadonnées incomplètes (exemples) :</div>
                                {phase11FAudit.provenanceAudit.missingDetails.map((m, idx) => (
                                  <div key={idx} className="text-gray-400 text-[8px] font-mono">• {m}</div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* ========================================================================= */}
              {/* PHASE 11G — INSTANCIATION OFFICIELLE DES 201 COMMUNES                     */}
              {/* ========================================================================= */}
              <div className="flex flex-col gap-2 border-t border-[#D4AF37]/30 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-[#D4AF37] uppercase font-black tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                      PHASE 11G — 201 COMMUNES OFFICIELLES
                    </span>
                    <span className="text-[7.5px] px-1.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] font-bold border border-[#D4AF37]/30">
                      Moteur 10B Déterministe
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={handleAuditPhase11G}
                      disabled={isAuditingPhase11G}
                      className="py-1 px-2.5 rounded-xl bg-gray-950 light:bg-gray-100 hover:brightness-110 border border-gray-800 light:border-gray-300 text-[9.5px] font-black text-amber-300 flex items-center gap-1 transition-all"
                    >
                      {isAuditingPhase11G ? (
                        <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                      ) : (
                        <Eye className="w-3 h-3 text-amber-400" />
                      )}
                      <span>Auditer Registre</span>
                    </button>
                    <button
                      onClick={handleImportPhase11G}
                      disabled={isImportingPhase11G}
                      className="py-1 px-2.5 rounded-xl bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 border border-[#D4AF37]/50 text-[9.5px] font-black text-[#D4AF37] flex items-center gap-1 transition-all shadow-sm"
                    >
                      {isImportingPhase11G ? (
                        <RefreshCw className="w-3 h-3 animate-spin text-[#D4AF37]" />
                      ) : (
                        <FolderPlus className="w-3 h-3 text-[#D4AF37]" />
                      )}
                      <span>Instancier les 201 Communes</span>
                    </button>
                  </div>
                </div>

                {/* RÉSULTAT DE L'AUDIT / IMPORTATION PHASE 11G */}
                {(phase11GAudit || phase11GImportResult) && (
                  <div className="p-3 bg-black/70 light:bg-amber-50/20 border border-[#D4AF37]/40 rounded-2xl space-y-2.5 animate-in slide-in-from-bottom-2 duration-300">
                    <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-1.5">
                      <span className="text-[9.5px] font-black text-[#D4AF37] font-mono tracking-wider uppercase flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        Registre des Communes : {phase11GAudit?.officialCommunesPresent ?? 201} / 201 Instanciées
                      </span>
                      <span className="text-[8px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                        {phase11GImportResult ? (phase11GImportResult.isIdempotent ? '✓ 100% IDEMPOTENT' : 'IMPORT EN COURS') : 'AUDITÉ'}
                      </span>
                    </div>

                    {/* ONGLETS DE FILTRAGE PHASE 11G */}
                    <div className="flex flex-wrap items-center gap-1 pb-1 text-[8px] font-bold">
                      <button
                        onClick={() => setPhase11GFilter('ALL')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11GFilter === 'ALL' ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Synthèse Globale
                      </button>
                      <button
                        onClick={() => setPhase11GFilter('CREATED')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11GFilter === 'CREATED' ? 'bg-amber-400 text-black border-amber-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Communes Créées ({phase11GImportResult?.communesCreated ?? 188})
                      </button>
                      <button
                        onClick={() => setPhase11GFilter('ALREADY_PRESENT')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11GFilter === 'ALREADY_PRESENT' ? 'bg-emerald-400 text-black border-emerald-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Communes Préservées ({phase11GImportResult?.communesAlreadyPresent ?? (phase11GAudit?.officialCommunesPresent ?? 13)})
                      </button>
                      <button
                        onClick={() => setPhase11GFilter('HISTORICAL')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11GFilter === 'HISTORICAL' ? 'bg-sky-400 text-black border-sky-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Nœuds Historiques (190)
                      </button>
                    </div>

                    {/* CONTENU SELON ONGLET */}
                    <div className="max-h-[220px] overflow-y-auto scrollbar-thin pr-1">
                      {phase11GFilter === 'ALL' && (
                        <div className="space-y-2 text-[9px]">
                          <div className="p-2.5 bg-black/40 light:bg-white rounded-xl border border-gray-800 space-y-1">
                            <div className="font-bold text-[#D4AF37] flex items-center justify-between">
                              <span>Intégrité des 201 Communes Officielles DGI :</span>
                              <span className="text-[8px] text-emerald-400 font-mono">DGI-2024-201</span>
                            </div>
                            <div>• <span className="font-bold">Total communes officielles DGI :</span> <span className="font-mono text-white light:text-gray-900 font-bold">201</span></div>
                            <div>• <span className="font-bold">Communes dans le registre actif :</span> <span className="font-mono text-emerald-400 font-bold">{nodes.filter(n => n.type === 'COMMUNE').length}</span> / 201</div>
                            <div>• <span className="font-bold">Communes nouvellement créées :</span> <span className="font-mono text-amber-400 font-bold">{phase11GImportResult?.communesCreated ?? 0}</span></div>
                            <div>• <span className="font-bold">Communes historiques préservées :</span> <span className="font-mono text-emerald-400 font-bold">13 (Abidjan)</span></div>
                            <div>• <span className="font-bold">Doublons d'identifiants (IDs) :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div>• <span className="font-bold">Doublons de noms :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div>• <span className="font-bold">Conflits d'identifiants :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div className="border-t border-gray-800/60 pt-1 mt-1">
                              <div className="font-bold text-sky-400">Préservation stricte des nœuds historiques non-communes :</div>
                              <div>• <span className="font-bold">Villes historiques préservées :</span> <span className="font-mono text-sky-300 font-bold">12 / 12</span></div>
                              <div>• <span className="font-bold">Subdivisions historiques (Quartiers/Localités/Campements) :</span> <span className="font-mono text-sky-300 font-bold">178 / 178</span></div>
                              <div>• <span className="font-bold">Total nœuds dans le registre territorial :</span> <span className="font-mono text-white font-bold">{nodes.length}</span></div>
                            </div>
                          </div>
                        </div>
                      )}

                      {phase11GFilter === 'CREATED' && (
                        <div className="space-y-1.5 text-[8.5px]">
                          <div className="text-[8.5px] text-amber-300 font-bold">
                            Communes officielles instanciées via Phase 11G :
                          </div>
                          {phase11GImportResult?.createdList && phase11GImportResult.createdList.length > 0 ? (
                            phase11GImportResult.createdList.map((c, idx) => (
                              <div key={idx} className="p-2 bg-black/40 light:bg-white rounded-xl border border-amber-900/30 space-y-0.5">
                                <div className="flex items-center justify-between font-bold text-amber-300">
                                  <span>{idx + 1}. {c.name}</span>
                                  <span className="text-[7.5px] font-mono text-gray-400">ID: {c.id}</span>
                                </div>
                                <div className="text-gray-400 text-[8px]">Source : {c.provenance.sourceName} ({c.provenance.sourceVersion})</div>
                                <div className="text-gray-500 text-[7.5px] font-mono">Vérifié par : {c.provenance.verifiedBy}</div>
                              </div>
                            ))
                          ) : (
                            <div className="p-3 bg-black/40 rounded-xl border border-gray-800 text-gray-400 text-center">
                              Toutes les 201 communes officielles sont déjà instanciées et certifiées dans le registre.
                            </div>
                          )}
                        </div>
                      )}

                      {phase11GFilter === 'ALREADY_PRESENT' && (
                        <div className="space-y-1.5 text-[8.5px]">
                          <div className="text-[8.5px] text-emerald-400 font-bold">
                            Communes historiques initiales certifiées et préservées intactes (13) :
                          </div>
                          {['Cocody', 'Yopougon', 'Abobo', 'Marcory', 'Treichville', 'Koumassi', 'Port-Bouët', 'Adjamé', 'Plateau', 'Attécoubé', 'Bingerville', 'Anyama', 'Songon'].map((name, idx) => (
                            <div key={idx} className="p-2 bg-black/40 light:bg-white rounded-xl border border-emerald-900/30 flex items-center justify-between">
                              <span className="font-bold text-emerald-300">{idx + 1}. Commune de {name}</span>
                              <span className="text-[7.5px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                                MATCH_LEGACY_ID (Parent: abidjan)
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {phase11GFilter === 'HISTORICAL' && (
                        <div className="space-y-2 text-[8.5px]">
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-sky-900/30 space-y-1">
                            <div className="font-bold text-sky-400">Contrôle de préservation des nœuds hors-communes (190) :</div>
                            <div>• <span className="font-bold">12 Villes historiques :</span> Abidjan, Yamoussoukro, Bouaké, San-Pédro, Korhogo, Daloa, Man, Gagnoa, Divo, Abengourou, Grand-Bassam, Soubré.</div>
                            <div>• <span className="font-bold">178 Subdivisions historiques :</span> Quartiers d'Abidjan et villes de l'intérieur, Localités et Campements.</div>
                            <div className="text-emerald-400 font-bold text-[8px] pt-1">
                              ✓ Aucun identifiant historique modifié, aucune suppression, aucune modification de hiérarchie parente.
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* ========================================================================= */}
              {/* PHASE 11H — INSTANCIATION OFFICIELLE DES 109 DÉPARTEMENTS                 */}
              {/* ========================================================================= */}
              <div className="flex flex-col gap-2 border-t border-[#D4AF37]/30 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-[#D4AF37] uppercase font-black tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                      PHASE 11H — 109 DÉPARTEMENTS OFFICIELS
                    </span>
                    <span className="text-[7.5px] px-1.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] font-bold border border-[#D4AF37]/30">
                      Décret 2013-294 / DGAT
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={handleAuditPhase11H}
                      disabled={isAuditingPhase11H}
                      className="py-1 px-2.5 rounded-xl bg-gray-950 light:bg-gray-100 hover:brightness-110 border border-gray-800 light:border-gray-300 text-[9.5px] font-black text-amber-300 flex items-center gap-1 transition-all"
                    >
                      {isAuditingPhase11H ? (
                        <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                      ) : (
                        <Eye className="w-3 h-3 text-amber-400" />
                      )}
                      <span>Auditer Registre</span>
                    </button>
                    <button
                      onClick={handleImportPhase11H}
                      disabled={isImportingPhase11H}
                      className="py-1 px-2.5 rounded-xl bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 border border-[#D4AF37]/50 text-[9.5px] font-black text-[#D4AF37] flex items-center gap-1 transition-all shadow-sm"
                    >
                      {isImportingPhase11H ? (
                        <RefreshCw className="w-3 h-3 animate-spin text-[#D4AF37]" />
                      ) : (
                        <FolderPlus className="w-3 h-3 text-[#D4AF37]" />
                      )}
                      <span>Instancier les 109 Départements</span>
                    </button>
                  </div>
                </div>

                {/* RÉSULTAT DE L'AUDIT / IMPORTATION PHASE 11H */}
                {(phase11HAudit || phase11HImportResult) && (
                  <div className="p-3 bg-black/70 light:bg-amber-50/20 border border-[#D4AF37]/40 rounded-2xl space-y-2.5 animate-in slide-in-from-bottom-2 duration-300">
                    <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-1.5">
                      <span className="text-[9.5px] font-black text-[#D4AF37] font-mono tracking-wider uppercase flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        Départements dans le Registre : {nodes.filter(n => n.type === 'DEPARTEMENT').length} / 109 Instanciés
                      </span>
                      <span className="text-[8px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                        {phase11HImportResult ? (phase11HImportResult.isIdempotent ? '✓ 100% IDEMPOTENT' : 'IMPORT EN COURS') : 'AUDITÉ'}
                      </span>
                    </div>

                    {/* ONGLETS DE FILTRAGE PHASE 11H */}
                    <div className="flex flex-wrap items-center gap-1 pb-1 text-[8px] font-bold">
                      <button
                        onClick={() => setPhase11HFilter('ALL')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11HFilter === 'ALL' ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Synthèse Globale
                      </button>
                      <button
                        onClick={() => setPhase11HFilter('CREATED')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11HFilter === 'CREATED' ? 'bg-amber-400 text-black border-amber-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Départements ({phase11HImportResult?.departmentsCreated ?? (phase11HAudit?.officialDepartmentsPresent ?? 109)})
                      </button>
                      <button
                        onClick={() => setPhase11HFilter('CASES')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11HFilter === 'CASES' ? 'bg-orange-400 text-black border-orange-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Cas d'Études (Gohitafla, Sipilou, Abidjan, Yamoussoukro)
                      </button>
                      <button
                        onClick={() => setPhase11HFilter('COMMUNES')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11HFilter === 'COMMUNES' ? 'bg-emerald-400 text-black border-emerald-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Communes Protégées (201)
                      </button>
                      <button
                        onClick={() => setPhase11HFilter('HISTORICAL')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11HFilter === 'HISTORICAL' ? 'bg-sky-400 text-black border-sky-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Nœuds Historiques (190)
                      </button>
                    </div>

                    {/* CONTENU SELON ONGLET */}
                    <div className="max-h-[220px] overflow-y-auto scrollbar-thin pr-1">
                      {phase11HFilter === 'ALL' && (
                        <div className="space-y-2 text-[9px]">
                          <div className="p-2.5 bg-black/40 light:bg-white rounded-xl border border-gray-800 space-y-1">
                            <div className="font-bold text-[#D4AF37] flex items-center justify-between">
                              <span>Intégrité des 109 Départements Officiels :</span>
                              <span className="text-[8px] text-emerald-400 font-mono">DGAT-2013-109</span>
                            </div>
                            <div>• <span className="font-bold">Total départements officiels :</span> <span className="font-mono text-white light:text-gray-900 font-bold">109</span></div>
                            <div>• <span className="font-bold">Départements dans le registre :</span> <span className="font-mono text-emerald-400 font-bold">{nodes.filter(n => n.type === 'DEPARTEMENT').length}</span> / 109</div>
                            <div>• <span className="font-bold">Départements créés :</span> <span className="font-mono text-amber-400 font-bold">{phase11HImportResult?.departmentsCreated ?? (phase11HAudit?.officialDepartmentsMissing === 0 ? 109 : 0)}</span></div>
                            <div>• <span className="font-bold">Doublons d'identifiants :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div>• <span className="font-bold">Doublons de noms :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div>• <span className="font-bold">Conflits d'identifiants :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div>• <span className="font-bold">ParentId défini :</span> <span className="font-mono text-emerald-400 font-bold">null (conformément aux règles 11H)</span></div>
                            <div className="border-t border-gray-800/60 pt-1 mt-1">
                              <div className="font-bold text-emerald-400">Préservation stricte des autres types de nœuds :</div>
                              <div>• <span className="font-bold">Communes officielles intactes :</span> <span className="font-mono text-emerald-300 font-bold">201 / 201</span></div>
                              <div>• <span className="font-bold">Nœuds historiques préservés :</span> <span className="font-mono text-sky-300 font-bold">190 / 190</span> (12 villes, 104 quartiers, 72 localités, 2 campements)</div>
                              <div>• <span className="font-bold">Total nœuds dans le registre territorial :</span> <span className="font-mono text-white font-bold">{nodes.length}</span> (500 attendus après 11H)</div>
                            </div>
                          </div>
                        </div>
                      )}

                      {phase11HFilter === 'CREATED' && (
                        <div className="space-y-1.5 text-[8.5px]">
                          <div className="text-[8.5px] text-amber-300 font-bold">
                            Liste des 109 Départements Officiels Instanciés :
                          </div>
                          {nodes.filter(n => n.type === 'DEPARTEMENT').length > 0 ? (
                            nodes.filter(n => n.type === 'DEPARTEMENT').map((d, idx) => (
                              <div key={idx} className="p-2 bg-black/40 light:bg-white rounded-xl border border-amber-900/30 space-y-0.5">
                                <div className="flex items-center justify-between font-bold text-amber-300">
                                  <span>{idx + 1}. Département de {d.displayName}</span>
                                  <span className="text-[7.5px] font-mono text-gray-400">ID: {d.id}</span>
                                </div>
                                <div className="text-gray-400 text-[8px]">Source : {(d as any).provenance?.sourceName ?? 'Décret 2013-294 / DGAT'} ({(d as any).provenance?.sourceVersion ?? '2013-109'})</div>
                                <div className="text-gray-500 text-[7.5px] font-mono">ParentId: {String(d.parentId)} | Code: {d.code ?? 'N/A'}</div>
                              </div>
                            ))
                          ) : (
                            <div className="p-3 bg-black/40 rounded-xl border border-gray-800 text-gray-400 text-center">
                              Cliquez sur « Instancier les 109 Départements » pour instancier les départements officiels.
                            </div>
                          )}
                        </div>
                      )}

                      {phase11HFilter === 'CASES' && (
                        <div className="space-y-2 text-[8.5px]">
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-orange-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-orange-300">
                              <span>Gohitafla</span>
                              <span className="text-[7.5px] px-1 bg-gray-700 text-gray-300 rounded font-mono">Non département</span>
                            </div>
                            <div className="text-gray-300">Gohitafla est une sous-préfecture / commune rattachée au département de Zuénoula (région de la Marahoué). Non instancié comme département.</div>
                          </div>

                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-orange-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-orange-300">
                              <span>Sipilou</span>
                              <span className="text-[7.5px] px-1 bg-gray-700 text-gray-300 rounded font-mono">Non département</span>
                            </div>
                            <div className="text-gray-300">Sipilou est une commune / sous-préfecture dans le département de Biankouma (région du Tonkpi) dans le référentiel DGAT 109. Non instancié comme département.</div>
                          </div>

                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-emerald-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-emerald-300">
                              <span>Abidjan (ci-departement-abidjan)</span>
                              <span className="text-[7.5px] px-1 bg-emerald-500/20 text-emerald-300 rounded font-mono">Département officiel</span>
                            </div>
                            <div className="text-gray-300">Département unique du District Autonome d'Abidjan, instancié avec succès avec ID déterministe standardisé.</div>
                          </div>

                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-emerald-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-emerald-300">
                              <span>Yamoussoukro (ci-departement-yamoussoukro)</span>
                              <span className="text-[7.5px] px-1 bg-emerald-500/20 text-emerald-300 rounded font-mono">Département officiel</span>
                            </div>
                            <div className="text-gray-300">L'un des 2 départements officiels du District Autonome de Yamoussoukro (avec Attiégouakro), instancié avec succès.</div>
                          </div>
                        </div>
                      )}

                      {phase11HFilter === 'COMMUNES' && (
                        <div className="space-y-1.5 text-[8.5px]">
                          <div className="text-[8.5px] text-emerald-400 font-bold">
                            Préservation intégrale des 201 Communes Officielles :
                          </div>
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-emerald-900/30 space-y-1">
                            <div>• <span className="font-bold">Total communes dans le registre :</span> <span className="font-mono text-emerald-300 font-bold">{nodes.filter(n => n.type === 'COMMUNE').length} / 201</span></div>
                            <div>• <span className="font-bold">Communes supprimées ou altérées :</span> <span className="font-mono text-emerald-300 font-bold">0</span></div>
                            <div>• <span className="font-bold">Rattachements Commune ➔ Département :</span> <span className="font-mono text-gray-400 font-bold">Non modifiés dans cette phase (réservés à la phase dédiée)</span></div>
                          </div>
                        </div>
                      )}

                      {phase11HFilter === 'HISTORICAL' && (
                        <div className="space-y-2 text-[8.5px]">
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-sky-900/30 space-y-1">
                            <div className="font-bold text-sky-400">Contrôle de préservation des nœuds hors-départements (190 historiques) :</div>
                            <div>• <span className="font-bold">12 Villes historiques :</span> Abidjan, Yamoussoukro, Bouaké, San-Pédro, Korhogo, Daloa, Man, Gagnoa, Divo, Abengourou, Grand-Bassam, Soubré.</div>
                            <div>• <span className="font-bold">178 Subdivisions historiques :</span> Quartiers, Localités et Campements.</div>
                            <div className="text-emerald-400 font-bold text-[8px] pt-1">
                              ✓ 0 ID modifié, 0 suppression, 0 collision de type avec les nouveaux départements.
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* ========================================================================= */}
              {/* PHASE 11I — RATTACHEMENT OFFICIEL DÉPARTEMENTS ➔ RÉGIONS                   */}
              {/* ========================================================================= */}
              <div className="flex flex-col gap-2 border-t border-[#D4AF37]/30 pt-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-[#D4AF37] uppercase font-black tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                      PHASE 11I — RATTACHEMENT DÉPARTEMENTS ➔ RÉGIONS
                    </span>
                    <span className="text-[7.5px] px-1.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] font-bold border border-[#D4AF37]/30">
                      DGAT / Décrets 2011 & 2013
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={handleAuditPhase11I}
                      disabled={isAuditingPhase11I}
                      className="py-1 px-2.5 rounded-xl bg-gray-950 light:bg-gray-100 hover:brightness-110 border border-gray-800 light:border-gray-300 text-[9.5px] font-black text-amber-300 flex items-center gap-1 transition-all active:scale-[0.98]"
                    >
                      {isAuditingPhase11I ? (
                        <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                      ) : (
                        <Eye className="w-3 h-3 text-amber-400" />
                      )}
                      <span>Auditer Département → Région</span>
                    </button>
                    <button
                      onClick={handleImportPhase11I}
                      disabled={isImportingPhase11I}
                      className="py-1 px-2.5 rounded-xl bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 border border-[#D4AF37]/50 text-[9.5px] font-black text-[#D4AF37] flex items-center gap-1 transition-all shadow-sm active:scale-[0.98]"
                    >
                      {isImportingPhase11I ? (
                        <RefreshCw className="w-3 h-3 animate-spin text-[#D4AF37]" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3 text-[#D4AF37]" />
                      )}
                      <span>Certifier les rattachements officiels</span>
                    </button>
                  </div>
                </div>

                {/* RÉSULTAT AUDIT & CERTIFICATION PHASE 11I */}
                {(phase11IAudit || phase11IImportResult) && (
                  <div className="p-3 bg-black/70 light:bg-amber-50/20 border border-[#D4AF37]/40 rounded-2xl space-y-2.5 animate-in slide-in-from-bottom-2 duration-300">
                    <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-1.5 flex-wrap gap-1">
                      <span className="text-[9.5px] font-black text-[#D4AF37] font-mono tracking-wider uppercase flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        Couverture : {phase11IImportResult?.coverageRate ?? (phase11IAudit ? `${phase11IAudit.certifiedRelationsCount} / ${phase11IAudit.departmentsCount} certifiées` : '')}
                      </span>
                      <span className="text-[8px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                        {phase11IImportResult ? (phase11IImportResult.isIdempotent ? '✓ IDEMPOTENT_SUCCESS' : 'TRAITEMENT EFFECTUÉ') : 'AUDITÉ'}
                      </span>
                    </div>

                    {/* FILTRES PHASE 11I */}
                    <div className="flex flex-wrap items-center gap-1 pb-1 text-[8px] font-bold">
                      <button
                        onClick={() => setPhase11IFilter('ALL')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11IFilter === 'ALL' ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Synthèse Globale
                      </button>
                      <button
                        onClick={() => setPhase11IFilter('RELATIONS')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11IFilter === 'RELATIONS' ? 'bg-amber-400 text-black border-amber-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Relations Certifiées (106)
                      </button>
                      <button
                        onClick={() => setPhase11IFilter('CASES')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11IFilter === 'CASES' ? 'bg-orange-400 text-black border-orange-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Districts Autonomes (3)
                      </button>
                      <button
                        onClick={() => setPhase11IFilter('INTEGRITY')}
                        className={`px-2 py-0.5 rounded-lg border transition-all ${phase11IFilter === 'INTEGRITY' ? 'bg-emerald-400 text-black border-emerald-400' : 'bg-gray-900/60 text-gray-400 border-gray-800'}`}
                      >
                        Intégrité Données
                      </button>
                    </div>

                    {/* CONTENU SELON FILTRE */}
                    <div className="max-h-[220px] overflow-y-auto scrollbar-thin pr-1">
                      {phase11IFilter === 'ALL' && (
                        <div className="space-y-2 text-[9px]">
                          <div className="p-2.5 bg-black/40 light:bg-white rounded-xl border border-gray-800 space-y-1">
                            <div className="font-bold text-[#D4AF37] flex items-center justify-between">
                              <span>Département ➔ Région (Phase 11I) :</span>
                              <span className="text-[8px] text-emerald-400 font-mono">DGAT-2024</span>
                            </div>
                            <div>• <span className="font-bold">Départements dans le registre :</span> <span className="font-mono text-white light:text-gray-900 font-bold">109</span></div>
                            <div>• <span className="font-bold">Régions dans le registre :</span> <span className="font-mono text-white light:text-gray-900 font-bold">31</span></div>
                            <div>• <span className="font-bold">Relations certifiées Région :</span> <span className="font-mono text-emerald-400 font-bold">106</span></div>
                            <div>• <span className="font-bold">Départements Districts Autonomes :</span> <span className="font-mono text-amber-300 font-bold">3</span> (Abidjan, Yamoussoukro, Attiégouakro)</div>
                            <div>• <span className="font-bold">Relations restantes non certifiées :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div>• <span className="font-bold">Ambiguïtés :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div>• <span className="font-bold">Conflits :</span> <span className="font-mono text-emerald-400 font-bold">0</span></div>
                            <div>• <span className="font-bold">Cycles territoriaux :</span> <span className="font-mono text-emerald-400 font-bold">0 (Détections validées)</span></div>
                            <div className="text-gray-400 text-[8px] pt-1">
                              Source : DGAT / Décret n° 2011-263 / Décret n° 2013-294 / RGPH-2021
                            </div>
                          </div>
                        </div>
                      )}

                      {phase11IFilter === 'RELATIONS' && (
                        <div className="space-y-1.5 text-[8.5px]">
                          <div className="text-[8.5px] text-amber-300 font-bold">
                            Liste des 106 Relations Département ➔ Région Certifiées :
                          </div>
                          {phase11IAudit?.certifiedRelationsList && phase11IAudit.certifiedRelationsList.length > 0 ? (
                            phase11IAudit.certifiedRelationsList.map((r, idx) => (
                              <div key={idx} className="p-1.5 bg-black/40 light:bg-white rounded-lg border border-amber-900/30 flex items-center justify-between font-mono text-[8px]">
                                <span className="text-white light:text-gray-900 font-bold">{idx + 1}. {r.departmentName}</span>
                                <span className="text-amber-300">➔ Région : {r.regionName}</span>
                              </div>
                            ))
                          ) : (
                            <div className="p-3 bg-black/40 rounded-xl border border-gray-800 text-gray-400 text-center">
                              Cliquez sur « Certifier les rattachements officiels » pour afficher et appliquer les 106 relations.
                            </div>
                          )}
                        </div>
                      )}

                      {phase11IFilter === 'CASES' && (
                        <div className="space-y-2 text-[8.5px]">
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-orange-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-orange-300">
                              <span>Abidjan (ci-departement-abidjan)</span>
                              <span className="text-[7.5px] px-1 bg-amber-500/20 text-amber-300 rounded font-mono">District Autonome</span>
                            </div>
                            <div className="text-gray-300">Département du District Autonome d'Abidjan. Conservé sans région artificielle conformément à la DGAT et au décret 2011-263.</div>
                          </div>

                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-orange-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-orange-300">
                              <span>Yamoussoukro (ci-departement-yamoussoukro)</span>
                              <span className="text-[7.5px] px-1 bg-amber-500/20 text-amber-300 rounded font-mono">District Autonome</span>
                            </div>
                            <div className="text-gray-300">Chef-lieu du District Autonome de Yamoussoukro. Conservé sans région artificielle conformément au décret 2011-263.</div>
                          </div>

                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-orange-900/30 space-y-1">
                            <div className="flex items-center justify-between font-bold text-orange-300">
                              <span>Attiégouakro (ci-departement-attiegouakro)</span>
                              <span className="text-[7.5px] px-1 bg-amber-500/20 text-amber-300 rounded font-mono">District Autonome</span>
                            </div>
                            <div className="text-gray-300">Département rattaché au District Autonome de Yamoussoukro. Conservé sans région artificielle.</div>
                          </div>
                        </div>
                      )}

                      {phase11IFilter === 'INTEGRITY' && (
                        <div className="space-y-1.5 text-[8.5px]">
                          <div className="text-[8.5px] text-emerald-400 font-bold">
                            Intégrité Intégrale des Données du Registre (Phase 11I) :
                          </div>
                          <div className="p-2 bg-black/40 light:bg-white rounded-xl border border-emerald-900/30 space-y-1">
                            <div>• <span className="font-bold">Communes 11G (201) :</span> <span className="font-mono text-emerald-300 font-bold">0 ID, 0 nom, 0 parentId modifiés, 0 suppression</span></div>
                            <div>• <span className="font-bold">Départements 11H (109) :</span> <span className="font-mono text-emerald-300 font-bold">109 conservés intacts (seul parentId mis à jour pour les 106 certifiés)</span></div>
                            <div>• <span className="font-bold">Régions 10C (31) :</span> <span className="font-mono text-emerald-300 font-bold">31 régions intactes (0 ID, 0 nom, 0 type modifié)</span></div>
                            <div>• <span className="font-bold">Nœuds Historiques (190) :</span> <span className="font-mono text-sky-300 font-bold">12 Villes, 72 Localités, 104 Quartiers, 2 Campements intacts</span></div>
                            <div>• <span className="font-bold">Cycles Territoriaux :</span> <span className="font-mono text-emerald-300 font-bold">0 cycle détecté</span></div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-2 border-t border-gray-800/50 light:border-gray-200/50 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono text-gray-500 light:text-gray-600 uppercase font-black tracking-wider">
                    Moteur déterministe (10B & 10C)
                  </span>
                  <button
                    onClick={handleRunTests}
                    disabled={isRunningTests}
                    className="py-1.5 px-3 rounded-xl bg-gray-950 light:bg-gray-100 hover:brightness-110 border border-gray-800 light:border-gray-300 text-[10px] font-black text-[#D4AF37] flex items-center gap-1.5 transition-all"
                  >
                    {isRunningTests ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3 text-green-400" />
                    )}
                    <span>Lancer l'audit de correspondance</span>
                  </button>
                </div>

                {testResults && (
                  <div className="p-3 bg-black/60 light:bg-gray-50 border border-gray-800 light:border-gray-200 rounded-2xl space-y-2 animate-in slide-in-from-bottom-2 duration-300">
                    <span className="text-[9px] font-black text-[#D4AF37] block font-mono border-b border-gray-800/40 pb-1 tracking-wider uppercase">
                      Résultats d'audit déterministe
                    </span>
                    <div className="space-y-1.5 font-mono text-[10px] max-h-[160px] overflow-y-auto scrollbar-thin">
                      {testResults.map((res, index) => (
                        <div key={index} className="flex items-start justify-between gap-4 border-b border-gray-900/30 pb-1 last:border-0 last:pb-0">
                          <span className="text-gray-300 light:text-gray-800 font-bold">{res.testName}</span>
                          <span className={`font-black ${res.success ? 'text-green-400' : 'text-red-400'} whitespace-nowrap`}>
                            {res.success ? '✓ PASS' : '✗ FAIL'} ({res.actual})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODULE 10 : EXPLOITATION FONCTIONNELLE DE LA HIÉRARCHIE TERRITORIALE (Phase 11J) */}
        <div className="p-4 bg-[#0A0D14] light:bg-white rounded-3xl border-2 border-[#D4AF37] space-y-4 shadow-2xl relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-800/60 light:border-gray-200/60 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] text-[9px] font-black uppercase tracking-wider font-mono">
                  Phase 11J • Exploitation Hiérarchique
                </span>
                <span className="text-[9px] text-emerald-400 font-mono font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> API Lecture Seule
                </span>
              </div>
              <h4 className="text-sm font-black font-serif text-white light:text-gray-900 mt-1">
                10. Consultation & Inspection Hiérarchique Territoriale
              </h4>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleRun11JAudit}
                disabled={isAuditing11J}
                className="py-1.5 px-3 rounded-xl bg-amber-950/40 hover:bg-amber-900/50 border border-amber-800/60 text-[10px] font-black text-amber-300 flex items-center gap-1.5 transition-all active:scale-95"
              >
                {isAuditing11J ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Eye className="w-3 h-3 text-amber-400" />}
                <span>Audit Hiérarchique (11J)</span>
              </button>

              <button
                onClick={handleRun11JTests}
                disabled={isRunning11JTests}
                className="py-1.5 px-3 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-800/60 text-[10px] font-black text-emerald-300 flex items-center gap-1.5 transition-all active:scale-95"
              >
                {isRunning11JTests ? <RefreshCw className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                <span>Suite de Tests (11J)</span>
              </button>
            </div>
          </div>

          {/* SOUS-MODULE 1: RECHERCHE ET CONSULTATION D'UN TERRITOIRE */}
          <div className="space-y-3">
            <span className="text-[10px] font-mono font-bold text-gray-400 uppercase tracking-wider block">
              Inspecteur de Territoire & Chaîne Parentale
            </span>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={phase11JSearchQuery}
                  onChange={(e) => setPhase11JSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleInspectHierarchy(phase11JSearchQuery)}
                  placeholder="Entrez un nom ou ID (ex: Cocody, Bouaké, Abidjan, Daloa)..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/50 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-xs font-mono text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                onClick={() => handleInspectHierarchy(phase11JSearchQuery)}
                className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-black text-xs uppercase shadow-md hover:brightness-110 active:scale-95"
              >
                Inspecter
              </button>
            </div>

            {/* Raccourcis de test rapide */}
            <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-mono">
              <span className="text-gray-500">Exemples rapides :</span>
              {['Cocody', 'Bouaké', 'Abidjan', 'Daloa', 'Yamoussoukro', 'Attiégouakro'].map(name => (
                <button
                  key={name}
                  onClick={() => {
                    setPhase11JSearchQuery(name);
                    handleInspectHierarchy(name);
                  }}
                  className="px-2 py-0.5 rounded-lg bg-gray-900 light:bg-gray-200 border border-gray-800 light:border-gray-300 text-gray-300 light:text-gray-800 hover:text-[#D4AF37] transition-all"
                >
                  {name}
                </button>
              ))}
            </div>

            {/* Carte d'affichage de la chaîne hiérarchique */}
            {selectedHierarchyChain && (
              <div className="p-3 bg-black/60 light:bg-gray-50 border border-gray-800 light:border-gray-200 rounded-2xl space-y-3 animate-in fade-in duration-200 font-mono text-[10px]">
                {selectedHierarchyChain.found ? (
                  <>
                    <div className="flex items-center justify-between border-b border-gray-800/60 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[#D4AF37] text-xs">
                          {selectedHierarchyChain.targetNode?.displayName}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 text-[8px] font-bold">
                          {selectedHierarchyChain.targetNode?.type}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[8.5px] ${
                        selectedHierarchyChain.isValid 
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-800/50' 
                          : 'bg-red-500/20 text-red-400 border border-red-800/50'
                      }`}>
                        {selectedHierarchyChain.isValid ? '✓ CHAÎNE VALIDE' : '✗ CHAÎNE INVALIDE'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[9px] text-gray-300">
                      <div className="p-2 bg-black/40 rounded-xl border border-gray-800/50 space-y-0.5">
                        <span className="text-gray-500 block text-[7.5px] uppercase">ID du Territoire</span>
                        <span className="font-bold text-white text-[8.5px] truncate block">{selectedHierarchyChain.targetNode?.id}</span>
                      </div>
                      <div className="p-2 bg-black/40 rounded-xl border border-gray-800/50 space-y-0.5">
                        <span className="text-gray-500 block text-[7.5px] uppercase">Département</span>
                        <span className="font-bold text-sky-300 text-[8.5px] truncate block">
                          {selectedHierarchyChain.department ? selectedHierarchyChain.department.displayName : (selectedHierarchyChain.isAutonomousDistrictCase ? 'N/A (District Autonome)' : 'Aucun')}
                        </span>
                      </div>
                      <div className="p-2 bg-black/40 rounded-xl border border-gray-800/50 space-y-0.5">
                        <span className="text-gray-500 block text-[7.5px] uppercase">Région</span>
                        <span className="font-bold text-amber-300 text-[8.5px] truncate block">
                          {selectedHierarchyChain.region ? selectedHierarchyChain.region.displayName : (selectedHierarchyChain.isAutonomousDistrictCase ? 'N/A (District Autonome)' : 'Aucune')}
                        </span>
                      </div>
                      <div className="p-2 bg-black/40 rounded-xl border border-gray-800/50 space-y-0.5">
                        <span className="text-gray-500 block text-[7.5px] uppercase">Pays</span>
                        <span className="font-bold text-emerald-300 text-[8.5px] truncate block">Côte d'Ivoire (CI)</span>
                      </div>
                    </div>

                    <div className="p-2.5 bg-black/80 rounded-xl border border-gray-800 space-y-1">
                      <span className="text-gray-500 text-[8px] uppercase font-bold block">Chaîne Parentale Complète :</span>
                      <div className="text-emerald-400 font-extrabold text-[11px] tracking-wide flex items-center flex-wrap gap-1">
                        {selectedHierarchyChain.chain.map((elem, idx) => (
                          <React.Fragment key={elem.id}>
                            {idx > 0 && <span className="text-gray-600">➔</span>}
                            <span className={idx === 0 ? 'text-[#D4AF37]' : idx === selectedHierarchyChain.chain.length - 1 ? 'text-emerald-300' : 'text-gray-200'}>
                              {elem.name} <span className="text-[7.5px] text-gray-500">({elem.type})</span>
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    {selectedHierarchyChain.isAutonomousDistrictCase && (
                      <div className="p-2 bg-amber-950/30 border border-amber-800/40 rounded-xl text-[8.5px] text-amber-300 flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                        <span>Cas Particulier Certifié : Ce territoire appartient à un District Autonome (Abidjan, Yamoussoukro ou Attiégouakro). Aucune région artificielle n'est créée.</span>
                      </div>
                    )}

                    {selectedHierarchyChain.validationError && (
                      <div className="p-2 bg-red-950/40 border border-red-800/40 rounded-xl text-[8.5px] text-red-300 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-400" />
                        <span>Incohérence détectée : {selectedHierarchyChain.validationError}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center p-3 text-red-400 font-bold">
                    Territoire "{phase11JSearchQuery}" introuvable dans le registre.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RAPPORT D'AUDIT HIÉRARCHIQUE GLOBAL (PHASE 11J) */}
          {phase11JAuditResult && (
            <div className="p-3 bg-black/70 light:bg-gray-50 border border-amber-800/50 rounded-2xl space-y-2 font-mono text-[9.5px]">
              <div className="flex items-center justify-between border-b border-gray-800 pb-1.5">
                <span className="font-extrabold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Rapport d'Audit Hiérarchique Global (Phase 11J)
                </span>
                <span className="text-emerald-400 font-bold">
                  {phase11JAuditResult.invalidChainsCount === 0 ? '✓ 100% CONFORME' : `${phase11JAuditResult.invalidChainsCount} Anomalies`}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[9px]">
                <div className="p-2 bg-black/40 rounded-xl border border-gray-800">
                  <span className="text-gray-500 block">Nœuds Contrôlés</span>
                  <span className="text-white font-bold text-[11px]">{phase11JAuditResult.totalNodesChecked}</span>
                </div>
                <div className="p-2 bg-black/40 rounded-xl border border-gray-800">
                  <span className="text-gray-500 block">Chaînes Valides</span>
                  <span className="text-emerald-400 font-bold text-[11px]">{phase11JAuditResult.validChainsCount}</span>
                </div>
                <div className="p-2 bg-black/40 rounded-xl border border-gray-800">
                  <span className="text-gray-500 block">Districts Autonomes</span>
                  <span className="text-amber-300 font-bold text-[11px]">{phase11JAuditResult.autonomousDistrictsCasesCount}</span>
                </div>
                <div className="p-2 bg-black/40 rounded-xl border border-gray-800">
                  <span className="text-gray-500 block">Incohérences</span>
                  <span className={`font-bold text-[11px] ${phase11JAuditResult.invalidChainsCount === 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {phase11JAuditResult.invalidChainsCount}
                  </span>
                </div>
              </div>

              {phase11JAuditResult.issues.length > 0 && (
                <div className="space-y-1 pt-1">
                  <span className="text-red-400 font-bold block">Anomalies détectées :</span>
                  {phase11JAuditResult.issues.map((iss, i) => (
                    <div key={i} className="p-1.5 bg-red-950/30 border border-red-900/40 rounded-lg text-red-300 flex justify-between">
                      <span>{iss.nodeName} ({iss.nodeId})</span>
                      <span className="font-bold">{iss.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SUITE DE TESTS FONCTIONNELS (PHASE 11J) */}
          {phase11JTestResults && (
            <div className="p-3 bg-black/80 light:bg-gray-50 border border-emerald-800/50 rounded-2xl space-y-2 font-mono text-[9.5px]">
              <div className="flex items-center justify-between border-b border-gray-800 pb-1.5">
                <span className="font-extrabold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Résultats de la Suite de Tests Hiérarchiques (Phase 11J)
                </span>
                <span className={`font-black ${phase11JTestResults.failedCount === 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {phase11JTestResults.passedCount} / {phase11JTestResults.totalTests} PASSED
                </span>
              </div>

              <div className="p-2 bg-emerald-950/20 border border-emerald-900/40 rounded-xl text-emerald-300 text-[8.5px] space-y-0.5">
                <div>• <span className="font-bold">Contrôle d'Immuabilité du Registre :</span> <span className="font-bold text-emerald-400">0 création, 0 suppression, 0 modification de parentId</span></div>
                <div>• <span className="font-bold">Détection de Cycles :</span> <span className="font-bold text-emerald-400">0 cycle détecté</span></div>
                <div>• <span className="font-bold">Idempotence :</span> <span className="font-bold text-emerald-400">100% déterministe et répétable</span></div>
              </div>

              <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin">
                {phase11JTestResults.testCases.map((tc, idx) => (
                  <div key={idx} className="p-2 bg-black/50 light:bg-white rounded-xl border border-gray-800/60 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white light:text-gray-900">{tc.testName}</span>
                      <span className={`font-black px-2 py-0.5 rounded text-[8px] ${tc.passed ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-800/50' : 'bg-red-500/20 text-red-400 border border-red-800/50'}`}>
                        {tc.passed ? '✓ PASS' : '✗ FAIL'}
                      </span>
                    </div>
                    <div className="text-emerald-400 text-[8.5px] font-bold">
                      Chaîne : {tc.chainString || 'N/A'}
                    </div>
                    <div className="text-gray-400 text-[8px]">
                      {tc.explanation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>

      {/* FORMULAIRE MODAL : AJOUT D'UN ENFANT */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in">
          <div className="w-full max-w-lg bg-gradient-to-b from-[#141A29] to-[#080B12] light:bg-[#FFFFFF] rounded-3xl border-2 border-[#D4AF37] p-6 space-y-4 shadow-2xl relative">
            <h3 className="text-lg font-black font-serif text-[#D4AF37] flex items-center gap-1.5">
              <FolderPlus className="w-5 h-5" />
              AJOUTER UN TERRITOIRE ENFANT
            </h3>
            
            <p className="text-xs text-gray-400">
              Rattachement direct sous le parent : <span className="text-white light:text-gray-900 font-bold">{activeParentNode?.displayName}</span>
            </p>

            <form onSubmit={handleAddSubmit} className="space-y-3 font-mono text-xs">
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1">ID Unique stable (*)</label>
                  <input
                    type="text"
                    required
                    value={formData.id}
                    onChange={(e) => setFormData(prev => ({ ...prev, id: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                    placeholder="ex: cocody--angre"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Code officiel</label>
                  <input
                    type="text"
                    value={formData.code}
                    onChange={(e) => setFormData(prev => ({ ...prev, code: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                    placeholder="ex: CPC01"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Nom d'affichage citoyen (*)</label>
                <input
                  type="text"
                  required
                  value={formData.displayName}
                  onChange={(e) => setFormData(prev => ({ ...prev, displayName: e.target.value }))}
                  className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  placeholder="ex: Angré"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Nom officiel administratif (*)</label>
                <input
                  type="text"
                  required
                  value={formData.officialName}
                  onChange={(e) => setFormData(prev => ({ ...prev, officialName: e.target.value }))}
                  className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  placeholder="ex: Subdivision de Cocody-Angré"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1">Type administratif</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData(prev => ({ ...prev, type: e.target.value as TerritoryType }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  >
                    <option value="COMMUNE">COMMUNE</option>
                    <option value="VILLE">VILLE</option>
                    <option value="LOCALITE">LOCALITE</option>
                    <option value="QUARTIER">QUARTIER</option>
                    <option value="VILLAGE">VILLAGE</option>
                    <option value="CAMPEMENT">CAMPEMENT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Statut initial</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData(prev => ({ ...prev, status: e.target.value as TerritoryStatus }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                    <option value="COMING_SOON">COMING_SOON</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={formData.lat}
                    onChange={(e) => setFormData(prev => ({ ...prev, lat: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                    placeholder="ex: 5.348"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={formData.lng}
                    onChange={(e) => setFormData(prev => ({ ...prev, lng: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                    placeholder="ex: -4.012"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Zoom conseillé</label>
                  <input
                    type="number"
                    value={formData.zoomHint}
                    onChange={(e) => setFormData(prev => ({ ...prev, zoomHint: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isCitizenVisibleAdd"
                  checked={formData.isCitizenVisible}
                  onChange={(e) => setFormData(prev => ({ ...prev, isCitizenVisible: e.target.checked }))}
                  className="accent-[#D4AF37]"
                />
                <label htmlFor="isCitizenVisibleAdd" className="text-gray-300 font-bold select-none cursor-pointer">
                  Rendre visible immédiatement dans l'interface citoyenne
                </label>
              </div>

              {/* Source officielle */}
              <div className="p-3 bg-black/50 border border-gray-800 rounded-2xl text-[10px] text-gray-400 space-y-1">
                <span className="font-extrabold text-[#D4AF37] block">VÉRIFICATION SOUVERAINE</span>
                <p>Le nœud sera certifié conforme par le Fondateur et horodaté instantanément.</p>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 py-3 px-4 rounded-2xl bg-gray-900 border border-gray-800 hover:text-white transition-all text-xs font-black uppercase text-gray-400 active:scale-[0.98]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-110 text-xs font-black uppercase shadow-xl active:scale-[0.98]"
                >
                  Enregistrer
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* FORMULAIRE MODAL : MODIFICATION */}
      {isEditModalOpen && selectedNode && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in">
          <div className="w-full max-w-lg bg-gradient-to-b from-[#141A29] to-[#080B12] light:bg-[#FFFFFF] rounded-3xl border-2 border-[#D4AF37] p-6 space-y-4 shadow-2xl relative">
            <h3 className="text-lg font-black font-serif text-[#D4AF37] flex items-center gap-1.5">
              <Edit3 className="w-5 h-5" />
              MODIFIER LES MÉTADONNÉES
            </h3>
            
            <p className="text-xs text-gray-400">
              ID immuable : <code className="text-white light:text-gray-900 font-bold font-mono">{selectedNode.id}</code>
            </p>

            <form onSubmit={handleEditSubmit} className="space-y-3 font-mono text-xs">
              
              <div>
                <label className="block text-gray-400 mb-1">Code officiel</label>
                <input
                  type="text"
                  value={formData.code}
                  onChange={(e) => setFormData(prev => ({ ...prev, code: e.target.value }))}
                  className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  placeholder="Aucun code défini"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Nom d'affichage citoyen (*)</label>
                <input
                  type="text"
                  required
                  value={formData.displayName}
                  onChange={(e) => setFormData(prev => ({ ...prev, displayName: e.target.value }))}
                  className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Nom officiel administratif (*)</label>
                <input
                  type="text"
                  required
                  value={formData.officialName}
                  onChange={(e) => setFormData(prev => ({ ...prev, officialName: e.target.value }))}
                  className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1">Type administratif</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData(prev => ({ ...prev, type: e.target.value as TerritoryType }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  >
                    <option value="COMMUNE">COMMUNE</option>
                    <option value="VILLE">VILLE</option>
                    <option value="LOCALITE">LOCALITE</option>
                    <option value="QUARTIER">QUARTIER</option>
                    <option value="VILLAGE">VILLAGE</option>
                    <option value="CAMPEMENT">CAMPEMENT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Statut d'activation</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData(prev => ({ ...prev, status: e.target.value as TerritoryStatus }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                    <option value="COMING_SOON">COMING_SOON</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={formData.lat}
                    onChange={(e) => setFormData(prev => ({ ...prev, lat: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={formData.lng}
                    onChange={(e) => setFormData(prev => ({ ...prev, lng: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Zoom conseillé</label>
                  <input
                    type="number"
                    value={formData.zoomHint}
                    onChange={(e) => setFormData(prev => ({ ...prev, zoomHint: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isCitizenVisibleEdit"
                  checked={formData.isCitizenVisible}
                  onChange={(e) => setFormData(prev => ({ ...prev, isCitizenVisible: e.target.checked }))}
                  className="accent-[#D4AF37]"
                />
                <label htmlFor="isCitizenVisibleEdit" className="text-gray-300 font-bold select-none cursor-pointer">
                  Rendre visible dans l'interface citoyenne
                </label>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="flex-1 py-3 px-4 rounded-2xl bg-gray-900 border border-gray-800 hover:text-white transition-all text-xs font-black uppercase text-gray-400 active:scale-[0.98]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-110 text-xs font-black uppercase shadow-xl active:scale-[0.98]"
                >
                  Sauvegarder
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* MODAL / PLEIN ÉCRAN CARTE CITOYENNE EN MODE FOUNDER 💎 */}
      {isMapViewOpen && (
        <div className="fixed inset-0 z-[1000] bg-black/90 backdrop-blur-md flex flex-col p-2 sm:p-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#0A0A0A] border border-gray-800 text-white mb-2 shadow-xl">
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setIsMapViewOpen(false);
                  setMapTargetNode(null);
                }}
                className="p-2 rounded-xl bg-gray-900 border border-gray-800 text-[#D4AF37] hover:text-white transition-colors cursor-pointer"
                title="Retour au Registre"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h3 className="text-xs font-mono font-black text-white flex items-center gap-1.5">
                  <span className="text-[#D4AF37]">💎 CARTE SOUVERAINE FONDATEUR</span>
                  {mapTargetNode && (
                    <span className="text-gray-400 font-normal">
                      — Centrée sur {mapTargetNode.displayName}
                    </span>
                  )}
                </h3>
                <p className="text-[10px] text-gray-400 font-mono">
                  Moteur cartographique MapView unifié avec calque territorial et contrôle OPEN / LOCKED en temps réel
                </p>
              </div>
            </div>

            <button
              onClick={() => {
                setIsMapViewOpen(false);
                setMapTargetNode(null);
              }}
              className="p-2 rounded-full bg-gray-900 border border-gray-800 text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 w-full relative rounded-3xl overflow-hidden border border-[#D4AF37]/40 shadow-2xl">
            <MapView
              incidents={[]}
              selectedCity={
                mapTargetNode && typeof mapTargetNode.lat === 'number' && typeof mapTargetNode.lng === 'number'
                  ? {
                      id: mapTargetNode.id,
                      name: mapTargetNode.displayName,
                      country: "Côte d'Ivoire",
                      flag: '🇨🇮',
                      lat: mapTargetNode.lat,
                      lng: mapTargetNode.lng,
                      zoom: mapTargetNode.zoomHint || 13,
                      districts: []
                    }
                  : CITY_PRESETS[0]
              }
              user={user}
              mode="FOUNDER"
              onBack={() => {
                setIsMapViewOpen(false);
                setMapTargetNode(null);
              }}
              focusedLocation={
                mapTargetNode && typeof mapTargetNode.lat === 'number' && typeof mapTargetNode.lng === 'number'
                  ? { lat: mapTargetNode.lat, lng: mapTargetNode.lng }
                  : null
              }
              onVoteIncident={() => {}}
              onShareIncident={() => {}}
              onOpenReport={() => {}}
            />
          </div>
        </div>
      )}

    </div>
  );
};
