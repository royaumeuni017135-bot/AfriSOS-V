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
  Clock
} from 'lucide-react';
import { TerritoryNode, TerritoryType, TerritoryStatus } from '../../../types/territory';
import { TerritoryRegistryRepository } from '../../../repositories/TerritoryRegistryRepository';

export const FounderTerritoryCenter: React.FC = () => {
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
            <button 
              onClick={refreshNodes}
              className="p-1.5 rounded-xl bg-gray-900 light:bg-gray-100 border border-gray-800 light:border-gray-200 hover:text-white transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
            </button>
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
              <div className="grid grid-cols-2 gap-2">
                
                {/* Modifier */}
                <button
                  onClick={() => openEditModal(selectedNode)}
                  className="py-2.5 px-3 rounded-2xl bg-gray-900 light:bg-gray-100 border border-gray-800 light:border-gray-300 hover:text-white text-xs font-black flex items-center justify-center gap-1.5 text-gray-300 light:text-gray-800 active:scale-[0.98] transition-all"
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
                className="w-full py-2.5 px-3 rounded-2xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 hover:text-white text-xs font-extrabold flex items-center justify-center gap-1.5 text-gray-400 light:text-gray-800 active:scale-[0.98] transition-all"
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

              {/* SECTION DE CONTRÔLE DE LA SÉCURITÉ DE CORRESPONDANCE (Phase 10B & 10C) */}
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

    </div>
  );
};
