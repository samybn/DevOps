import { Trash2 } from 'lucide-react';

export interface Membre {
  membre_id: string | null;
  nom_complet: string;
  email: string | null;
  grade: string | null;
  hdr: boolean;
  qualite: string;
  etablissement: string | null;
  est_externe: boolean;
}

export const QUALITE_LABELS: Record<string, string> = {
  PRESIDENT: 'Président',
  RAPPORTEUR: 'Rapporteur',
  EXAMINATEUR: 'Examinateur',
  DIRECTEUR: 'Directeur de thèse',
  CO_DIRECTEUR: 'Co-directeur',
};

export const estEncadrant = (m: Membre) => ['DIRECTEUR', 'CO_DIRECTEUR'].includes(m.qualite);

export function ListeMembres({
  membres,
  onRemove,
}: {
  membres: Membre[];
  onRemove?: (index: number) => void;
}) {
  return (
    <div className="flex flex-col w-full divide-y divide-app-border">
      {membres.map((m, index) => (
        <div key={`${m.membre_id || m.email}-${m.qualite}`} className="flex items-center justify-between gap-4 py-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-label text-app-text">{m.nom_complet}</span>
              <span className="text-tiny px-2 py-0.5 rounded-pill bg-app-nested">
                {QUALITE_LABELS[m.qualite] ?? m.qualite}
              </span>
              {m.est_externe && (
                <span className="text-tiny px-2 py-0.5 rounded-pill bg-status-valide-bg text-status-valide-text">
                  Externe
                </span>
              )}
              {m.hdr && <span className="text-tiny text-app-text-secondary">HDR</span>}
            </div>
            <span className="text-caption text-app-text-secondary">
              {m.grade || 'Grade non renseigné'} · {m.etablissement || '—'}
            </span>
          </div>
          {onRemove && !estEncadrant(m) && (
            <button
              type="button"
              onClick={() => onRemove(index)}
              aria-label={`Retirer ${m.nom_complet}`}
              className="p-1 text-app-text-secondary hover:text-decision-ajourne-text"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
