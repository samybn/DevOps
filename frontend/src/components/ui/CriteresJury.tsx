import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { Card } from './Card';

export interface Evaluation {
  conforme: boolean;
  regleVersion: string;
  erreurs: string[];
  regles: {
    effectif: { ok: boolean; total: number; min: number; max: number };
    president: { ok: boolean };
    rapporteurs: { ok: boolean; count: number; attendus: number; habilites: number };
    externes: { ok: boolean; pourcentage: number; minimum: number };
    directeurExclu: { ok: boolean };
    sansDoublon: { ok: boolean };
  };
}

/** Panneau de conformité partagé par le directeur et le département. */
export function CriteresJury({ evaluation }: { evaluation: Evaluation }) {
  const r = evaluation.regles;
  const criteres = [
    [r.effectif.ok, `Effectif : ${r.effectif.total} (de ${r.effectif.min} à ${r.effectif.max})`],
    [r.president.ok, 'Un président de grade requis'],
    [
      r.rapporteurs.ok,
      `Rapporteurs : ${r.rapporteurs.count}/${r.rapporteurs.attendus}, dont ${r.rapporteurs.habilites} habilité(s)`,
    ],
    [r.externes.ok, `Externes : ${r.externes.pourcentage}% (minimum ${r.externes.minimum}%)`],
    [r.directeurExclu.ok, 'Encadrants ni présidents ni rapporteurs'],
    [r.sansDoublon.ok, 'Aucun doublon'],
  ] as const;

  return (
    <Card className="gap-3">
      <div className="flex items-center gap-2 text-label text-app-text">
        <ShieldCheck size={18} className="text-app-action" />
        Éligibilité (règles {evaluation.regleVersion})
      </div>
      {criteres.map(([ok, texte]) => (
        <div key={texte} className="flex items-start gap-2 text-caption text-app-text-secondary">
          {ok ? (
            <CheckCircle2 size={14} className="text-status-soutenu-text shrink-0 mt-0.5" />
          ) : (
            <XCircle size={14} className="text-decision-ajourne-text shrink-0 mt-0.5" />
          )}
          <span>{texte}</span>
        </div>
      ))}
      {evaluation.erreurs.length > 0 && (
        <ul className="list-disc pl-4 text-tiny text-decision-ajourne-text">
          {evaluation.erreurs.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}
