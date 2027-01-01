/** Types et libellés partagés par les écrans Scolarité. */
export type Decision = 'ADMIS' | 'ADMIS_AVEC_CORRECTIONS' | 'AJOURNE';
export type SeanceStatut = 'PLANIFIEE' | 'CONVOQUEE' | 'EN_COURS' | 'SOUTENUE' | 'ANNULEE';
export type Presence = 'NON_DEFINI' | 'PRESENT' | 'VISIOCONFERENCE' | 'ABSENT';

export interface Personne {
  nom: string;
  prenom: string;
}

export interface Salle {
  id: string;
  numero: number;
  bloc: string;
  localisation: string;
  capacite: number;
  visioconference: boolean;
  equipements: string[];
  est_active: boolean;
}

export interface Seance {
  id: string;
  these_id: string;
  salle_id: string | null;
  date_soutenance: string;
  heure_debut: string;
  duree_minutes: number;
  huit_clos: boolean;
  statut: SeanceStatut;
  these: { numero_dossier: string; titre: string; doctorant: Personne | null } | null;
  salle: Pick<Salle, 'numero' | 'bloc' | 'localisation'> | null;
}

export interface TheseAPlanifier {
  id: string;
  numero_dossier: string;
  titre: string;
  doctorant: Personne | null;
}

export const DECISIONS: Record<Decision, { label: string; badge: 'admis' | 'corrections' | 'ajourne' }> = {
  ADMIS: { label: 'Admis', badge: 'admis' },
  ADMIS_AVEC_CORRECTIONS: { label: 'Corrections requises', badge: 'corrections' },
  AJOURNE: { label: 'Ajourné', badge: 'ajourne' },
};

export const SEANCES: Record<SeanceStatut, { label: string; badge: 'propose' | 'convoque' | 'soutenu' | 'clos' }> = {
  PLANIFIEE: { label: 'Planifiée', badge: 'propose' },
  CONVOQUEE: { label: 'Convoquée', badge: 'convoque' },
  EN_COURS: { label: 'En cours', badge: 'convoque' },
  SOUTENUE: { label: 'Soutenue', badge: 'soutenu' },
  ANNULEE: { label: 'Annulée', badge: 'clos' },
};

export const nomComplet = (p?: Personne | null) => (p ? `${p.prenom} ${p.nom}` : '—');

export const nomSalle = (s?: Pick<Salle, 'numero' | 'bloc'> | null) =>
  s ? `Salle ${s.numero} · Bloc ${s.bloc}` : 'Salle à préciser';

export const champ =
  'w-full p-3 bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action';
