import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, MapPin } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Alert, Loading } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch } from '@/lib/api';

type Seance = {
  date_soutenance: string;
  heure_debut: string;
  duree_minutes: number;
  statut: string;
  huit_clos: boolean;
  salle?: {
    numero: number;
    bloc: string;
    localisation: string;
    visioconference: boolean;
  } | null;
};

function getSeanceBadge(statut: string): {
  status: 'propose' | 'valide' | 'convoque' | 'soutenu' | 'ajourne' | 'clos';
  label: string;
} {
  switch (statut) {
    case 'PLANIFIEE':
      return { status: 'valide', label: 'Planifiée' };
    case 'CONVOQUEE':
      return { status: 'convoque', label: 'Convoquée' };
    case 'EN_COURS':
      return { status: 'convoque', label: 'En cours' };
    case 'SOUTENUE':
      return { status: 'soutenu', label: 'Soutenue' };
    case 'ANNULEE':
      return { status: 'ajourne', label: 'Annulée' };
    default:
      return { status: 'propose', label: statut };
  }
}

export function JurySeance() {
  const { id } = useParams();
  const [data, setData] = useState<Seance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    apiFetch<{ seance: Seance | null }>(`/api/jury/${id}/seance`)
      .then((r) => setData(r.seance))
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : 'Chargement de la séance impossible.')
      )
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <>
      <Link
        to="/jury/theses"
        className="flex items-center gap-2 text-caption text-app-text-secondary hover:text-app-text w-fit"
      >
        <ArrowLeft size={18} />
        <span>Retour à mes thèses</span>
      </Link>

      <h1 className="font-serif text-h1 text-app-text">Déroulement de la séance</h1>

      {loading && <Loading />}
      {error && <Alert type="error" message={error} />}

      {!loading && !error && !data && (
        <Card>
          <p className="text-body-sm text-app-text-secondary">
            Aucune séance planifiée pour cette commission.
          </p>
        </Card>
      )}

      {!loading && data && (() => {
        const badge = getSeanceBadge(data.statut);
        return (
          <Card className="gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-title text-app-text">Informations officielles</h2>
              <StatusBadge status={badge.status} label={badge.label} />
            </div>
            <div className="flex flex-col gap-2 text-body-sm text-app-text">
              <p className="inline-flex items-center gap-2">
                <Calendar size={16} className="text-app-text-secondary" />
                {data.date_soutenance}
              </p>
              <p className="inline-flex items-center gap-2">
                <Clock size={16} className="text-app-text-secondary" />
                {data.heure_debut} · {data.duree_minutes} minutes
              </p>
              <p className="inline-flex items-center gap-2">
                <MapPin size={16} className="text-app-text-secondary" />
                {data.salle
                  ? `${data.salle.numero}, ${data.salle.bloc} - ${data.salle.localisation}`
                  : 'Salle non attribuée'}
              </p>
              <p className="text-caption text-app-text-secondary">
                Visioconférence : {data.salle?.visioconference ? 'Oui' : 'Non / non renseignée'}
              </p>
              <p className="text-caption text-app-text-secondary">
                Séance à huis clos : {data.huit_clos ? 'Oui' : 'Non'}
              </p>
            </div>
          </Card>
        );
      })()}
    </>
  );
}
