import { Compass, Shield, Zap, Flame, Sparkles, Radio, Users, Clock, CheckCircle2, Award, Globe, Mic, Volume2, Phone, Eye, Brain } from 'lucide-react';

/** Les 5 branches de l'arbre de Raphaël : mêmes noms, couleurs et icônes que l'arbre, réutilisés par la boutique. */
export const RAPHAEL_BRANCHES: Array<{ id: string; label: string; shortLabel: string; icon: any; colorDark: string; colorLight: string }> = [
  { id: 'mobility', label: 'Mobilité & Itinéraires', shortLabel: 'Mobilité', icon: Compass, colorDark: '#F59E0B', colorLight: '#B45309' },
  { id: 'safety', label: 'Protection & Secours', shortLabel: 'Protection', icon: Shield, colorDark: '#EF4444', colorLight: '#B91C1C' },
  { id: 'community', label: 'Communauté & Sentinelles', shortLabel: 'Communauté', icon: Users, colorDark: '#10B981', colorLight: '#047857' },
  { id: 'voice', label: 'Voix & Dialogue', shortLabel: 'Voix', icon: Mic, colorDark: '#8B5CF6', colorLight: '#6D28D9' },
  { id: 'cognition', label: 'Cognition & Cérébral', shortLabel: 'Cognition', icon: Brain, colorDark: '#06B6D4', colorLight: '#0369A1' }
];

const SKILL_ICONS: Record<string, any> = {
  spatial_intelligence: Compass, risk_anticipation: Shield, predictive_rerouting: Zap, heatmap_zones: Flame, itinerary_oracle: Sparkles,
  crisis_communication: Shield, priority_broadcasting: Radio, armor_shield: Shield, citizen_shield: Shield, family_watch: Users, night_guard: Clock,
  sentinel_coordination: Users, citizen_corroboration: CheckCircle2, sentinel_call: Award, neighborhood_report: Globe, council_of_elders: Sparkles,
  voice_listen: Mic, voice_speak: Volume2, voice_live: Zap, local_languages: Globe, phone_voice_sos: Phone,
  profile_memory: Eye, visual_analysis: Eye, web_grounding: Globe, daily_brief: Clock, sovereign_autonomy: Brain
};

/** Icône d'une compétence (identique à l'arbre) ; à défaut, celle de sa branche. */
export function skillIconFor(skillId: string, branchId?: string): any {
  return SKILL_ICONS[skillId] || RAPHAEL_BRANCHES.find((b) => b.id === branchId)?.icon || Sparkles;
}
