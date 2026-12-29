export type TheseStatut = 'PROPOSE' | 'VALIDE' | 'CONVOQUE' | 'SOUTENU' | 'CLOS' | 'REJETE';
export type JuryStatut = 'EN_ATTENTE' | 'VALIDE' | 'REFUSE';

export const STATUT_LABELS: Record<TheseStatut, string> = {
  PROPOSE: 'Proposé',
  VALIDE: 'Validé',
  CONVOQUE: 'Convoqué',
  SOUTENU: 'Soutenu',
  CLOS: 'Clos',
  REJETE: 'Jury rejeté',
};

export const JURY_LABELS: Record<JuryStatut, string> = {
  EN_ATTENTE: 'En attente du département',
  VALIDE: 'Jury validé',
  REFUSE: 'Jury refusé',
};

export const JURY_BADGES = {
  EN_ATTENTE: 'propose',
  VALIDE: 'valide',
  REFUSE: 'ajourne',
} as const;

export const AVIS_LABELS: Record<string, string> = {
  FAVORABLE: 'Favorable',
  RESERVES: 'Avec réserves',
  DEFAVORABLE: 'Défavorable',
  EN_ATTENTE: 'En attente',
};

export function badgeStatut(statut: TheseStatut) {
  if (statut === 'REJETE') return 'ajourne';
  return statut.toLowerCase() as Lowercase<Exclude<TheseStatut, 'REJETE'>>;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export interface ProfilResume {
  id: string;
  nom_complet: string;
  email: string | null;
  grade: string | null;
  hdr: boolean;
  etablissement: string | null;
  departement: string | null;
}
