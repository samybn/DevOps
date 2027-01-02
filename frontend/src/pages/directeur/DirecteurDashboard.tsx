import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Clock, FilePlus2, Search, Users, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert, Loading } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useApi } from '@/hooks/useApi';
import {
  AVIS_LABELS,
  JURY_BADGES,
  JURY_LABELS,
  STATUT_LABELS,
  badgeStatut,
  formatDate,
  type JuryStatut,
  type TheseStatut,
} from '@/lib/these';

interface Doctorant {
  id: string;
  numero_dossier: string;
  titre: string;
  statut: TheseStatut;
  annee_inscription: number | string | null;
  doctorant: string;
  avis: string | null;
  jury_statut: JuryStatut | null;
  jury_motif: string | null;
  manuscrit_version: string | null;
  co_direction: boolean;
}

interface TableauDeBord {
  compteurs: {
    total: number;
    avisAEmettre: number;
    jurysEnAttente: number;
    jurysRefuses: number;
    jurysValides: number;
  };
  doctorants: Doctorant[];
  activite: { these_id: string; date: string; titre: string; description: string }[];
}

export function DirecteurDashboard() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [statut, setStatut] = useState('');
  const query = new URLSearchParams({ q: search, statut });
  const {
    data: reponse,
    error,
    loading,
  } = useApi<TableauDeBord>(`/api/direction/doctorants?${query}`);
  // Une réponse incomplète doit afficher un message, jamais une page vide.
  const complete = Boolean(
    reponse?.compteurs && Array.isArray(reponse.doctorants) && Array.isArray(reponse.activite)
  );
  const data = complete ? reponse : null;
  const anomalie =
    reponse && !complete
      ? `Réponse inattendue du serveur (champs reçus : ${Object.keys(reponse).join(', ') || 'aucun'}). Vérifiez que le backend lancé est bien celui de ce projet.`
      : null;

  const stats = data
    ? [
        { label: 'Doctorants suivis', value: data.compteurs.total, icon: <Users size={20} /> },
        { label: 'Avis à émettre', value: data.compteurs.avisAEmettre, icon: <ClipboardList size={20} /> },
        { label: 'Jurys en attente', value: data.compteurs.jurysEnAttente, icon: <Clock size={20} /> },
        { label: 'Jurys validés', value: data.compteurs.jurysValides, icon: <CheckCircle2 size={20} /> },
      ]
    : [];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Espace Directeur de thèse
          </span>
          <h1 className="font-serif text-h1 text-app-text">
            Bonjour, {user?.prenom} {user?.nom}
          </h1>
          <p className="text-body text-app-text-secondary">
            Suivi de vos doctorants et des jurys de soutenance.
          </p>
        </div>
        <Link to="/directeur/theses/nouvelle">
          <Button icon={<FilePlus2 size={16} />}>Nouvelle thèse</Button>
        </Link>
      </div>

      <Alert message={error || anomalie} />
      {data && data.compteurs.jurysRefuses > 0 && (
        <Alert
          type="warning"
          message={`${data.compteurs.jurysRefuses} proposition(s) de jury refusée(s) à réviser.`}
        />
      )}

      <div className="grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
        {stats.map((s) => (
          <Card key={s.label} className="p-5 gap-3">
            <div className="flex items-center justify-between w-full text-app-text-secondary">
              <span className="text-caption">{s.label}</span>
              <span className="text-app-action">{s.icon}</span>
            </div>
            <span className="font-serif text-display text-app-text leading-none">{s.value}</span>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        <div className="col-span-2 max-lg:col-span-1">
          <Card className="gap-5">
            <div className="flex flex-wrap items-center justify-between w-full gap-3">
              <h2 className="text-title text-app-text">Mes doctorants</h2>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 p-2 bg-app-nested rounded-field">
                  <Search size={16} className="text-app-text-secondary" />
                  <input
                    type="search"
                    aria-label="Rechercher un doctorant"
                    placeholder="Filtrer…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="bg-transparent outline-none text-caption text-app-text w-32"
                  />
                </label>
                <select
                  aria-label="Filtrer par statut"
                  value={statut}
                  onChange={(e) => setStatut(e.target.value)}
                  className="p-2 rounded-field bg-app-nested text-caption text-app-text"
                >
                  <option value="">Tous les statuts</option>
                  {Object.entries(STATUT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading && !data && <Loading />}
            {data && data.doctorants.length === 0 && (
              <p className="text-body-sm text-app-text-secondary">Aucun doctorant à afficher.</p>
            )}

            <div className="flex flex-col w-full divide-y divide-app-border">
              {data?.doctorants.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between py-4 first:pt-0 last:pb-0 gap-4 max-sm:flex-col max-sm:items-start"
                >
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <span className="text-label text-app-text font-medium">
                      {d.doctorant}
                      {d.co_direction && ' (co-direction)'}
                    </span>
                    <p className="text-caption text-app-text-secondary line-clamp-1">{d.titre}</p>
                    <span className="text-tiny text-app-text-secondary">
                      {d.numero_dossier}
                      {d.annee_inscription ? ` · Inscription : année ${d.annee_inscription}` : ''} · Manuscrit : {d.manuscrit_version || 'non déposé'} · Avis :{' '}
                      {d.avis ? AVIS_LABELS[d.avis] ?? d.avis : 'non émis'}
                    </span>
                    {d.jury_motif && (
                      <span className="flex items-center gap-1 text-tiny text-decision-ajourne-text">
                        <XCircle size={12} /> {d.jury_motif}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {d.jury_statut && d.statut === 'PROPOSE' ? (
                      <StatusBadge status={JURY_BADGES[d.jury_statut]} label={JURY_LABELS[d.jury_statut]} />
                    ) : (
                      <StatusBadge status={badgeStatut(d.statut)} label={STATUT_LABELS[d.statut]} />
                    )}
                    <Link to={`/directeur/these/${d.id}`}>
                      <Button variant="outline" size="sm">
                        Gérer le dossier →
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Card className="gap-4 self-start">
          <h2 className="text-title text-app-text">Activité récente</h2>
          {data?.activite.length === 0 && (
            <p className="text-caption text-app-text-secondary">Aucune activité.</p>
          )}
          {data?.activite.map((a, i) => (
            <Link
              key={`${a.these_id}-${i}`}
              to={`/directeur/these/${a.these_id}`}
              className="flex flex-col gap-0.5 p-3 w-full rounded-field bg-app-nested"
            >
              <span className="text-label text-app-text">{a.titre}</span>
              <span className="text-caption text-app-text-secondary">{a.description}</span>
              <span className="text-tiny text-app-text-secondary">{formatDate(a.date)}</span>
            </Link>
          ))}
        </Card>
      </div>
    </>
  );
}
