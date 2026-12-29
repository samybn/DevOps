import { useCallback, useEffect, useState } from 'react';
import {
  Users,
  FileCheck,
  Calendar,
  Clock,
  MapPin,
  Download,
  AlertCircle,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { apiFetch, ApiError } from '@/lib/api';
import {
  formatDateFr,
  formatHeure,
  mapTheseStatus,
  openSignedUrl,
} from '@/lib/doctorant';

interface JuryMemberItem {
  id: string;
  nom_complet: string;
  grade: string;
  hdr: boolean;
  qualite: string;
  etablissement: string;
  est_externe: boolean;
  presence: string;
  rapport_statut: string;
  rapport_signe: boolean;
  rapport_depose_le: string | null;
}

interface JuryResponse {
  these: {
    id: string;
    numero_dossier: string;
    titre: string;
    statut: string;
  } | null;
  juryValidation: {
    statut: string;
    observations: string | null;
    conformite_reglementaire: boolean;
    valide_le: string | null;
  } | null;
  membres: JuryMemberItem[];
  soutenance: {
    id: string;
    date_soutenance: string;
    heure_debut: string;
    duree_minutes: number;
    huit_clos: boolean;
    statut: string;
  } | null;
  salle: {
    label: string;
    capacite: number;
    visioconference: boolean;
  } | null;
  convocation: {
    id: string;
    statut_envoi: string;
    date_envoi: string | null;
    hasFile: boolean;
  } | null;
}

const QUALITE_LABELS: Record<string, string> = {
  PRESIDENT: 'Président du jury',
  RAPPORTEUR: 'Rapporteur',
  EXAMINATEUR: 'Examinateur',
  DIRECTEUR: 'Directeur de thèse',
  CO_DIRECTEUR: 'Co-directeur',
  INVITE: 'Invité',
};

function formatRapportBadge(statut: string): { label: string; cls: string } {
  switch (String(statut || '').toUpperCase()) {
    case 'FAVORABLE':
      return { label: 'Déposé (Favorable)', cls: 'bg-decision-admis-bg text-decision-admis-text' };
    case 'RESERVES':
      return { label: 'Déposé (Réserves)', cls: 'bg-peach-bg text-peach-text' };
    case 'DEFAVORABLE':
      return { label: 'Déposé (Défavorable)', cls: 'bg-decision-ajourne-bg text-decision-ajourne-text' };
    case 'EN_ATTENTE':
      return { label: 'En attente', cls: 'bg-peach-bg text-peach-text' };
    default:
      return { label: 'Non applicable', cls: 'bg-app-nested text-app-text-secondary' };
  }
}

export function DoctorantJury() {
  const [data, setData] = useState<JuryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [dlError, setDlError] = useState<string | null>(null);

  const loadJury = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<JuryResponse>('/api/doctorant/jury');
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les informations du jury.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJury();
  }, [loadJury]);

  const handleDownloadConvocation = async () => {
    setDownloading(true);
    setDlError(null);
    try {
      const res = await apiFetch<{ url: string; expiresIn: number }>(
        '/api/doctorant/convocation/download'
      );
      openSignedUrl(res.url);
    } catch (err) {
      setDlError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de télécharger la convocation.'
      );
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-8 items-center text-body-sm text-app-text-secondary">
        Chargement de la composition du jury…
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card className="gap-4">
        <div className="flex items-center gap-2 text-decision-ajourne-text text-body-sm">
          <AlertCircle size={18} />
          <span>{error || 'Erreur de chargement.'}</span>
        </div>
        <Button variant="outline" size="sm" onClick={loadJury}>
          Réessayer
        </Button>
      </Card>
    );
  }

  const theseBadge = data.these ? mapTheseStatus(data.these.statut) : null;
  const rapporteurs = data.membres.filter((m) => m.qualite === 'RAPPORTEUR');
  const rapporteursDeposes = rapporteurs.filter((m) =>
    ['FAVORABLE', 'RESERVES', 'DEFAVORABLE'].includes(String(m.rapport_statut).toUpperCase())
  );

  return (
    <>
      <div className="flex flex-col gap-3">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Commission de soutenance{data.these ? ` · ${data.these.numero_dossier}` : ''}
        </span>
        <h1 className="font-serif text-h1 text-app-text">Jury et convocation</h1>
        <p className="text-body text-app-text-secondary">
          Composition réglementaire de votre jury, suivi des rapports d&apos;expertise et détails de la convocation.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        <div className="col-span-2 flex flex-col gap-6 max-lg:col-span-1">
          <Card className="gap-5">
            <div className="flex items-center justify-between w-full gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <Users size={22} className="text-app-action" />
                <h2 className="text-title text-app-text">
                  Membres du jury ({data.membres.length})
                </h2>
              </div>
              {theseBadge && (
                <StatusBadge
                  status={
                    data.juryValidation?.statut === 'VALIDE'
                      ? 'valide'
                      : data.juryValidation?.statut === 'REFUSE'
                        ? 'ajourne'
                        : theseBadge.status
                  }
                  label={
                    data.juryValidation?.statut === 'VALIDE'
                      ? 'Jury validé'
                      : data.juryValidation?.statut === 'REFUSE'
                        ? 'Jury à réviser'
                        : theseBadge.label
                  }
                />
              )}
            </div>

            {data.juryValidation?.observations && (
              <div
                className={`p-3 rounded-field text-caption w-full ${
                  data.juryValidation.statut === 'REFUSE'
                    ? 'bg-decision-ajourne-bg text-decision-ajourne-text'
                    : 'bg-app-nested text-app-text-secondary'
                }`}
              >
                <strong className="font-medium">Observation du département : </strong>
                {data.juryValidation.observations}
              </div>
            )}

            {data.membres.length === 0 ? (
              <p className="text-body-sm text-app-text-secondary py-4">
                La composition du jury n&apos;a pas encore été enregistrée.
              </p>
            ) : (
              <div className="flex flex-col w-full divide-y divide-app-border">
                {data.membres.map((m) => {
                  const rBadge = formatRapportBadge(m.rapport_statut);
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between py-4 first:pt-0 last:pb-0 gap-3 max-sm:flex-col max-sm:items-start"
                    >
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-label text-app-text font-medium">
                            {m.nom_complet}
                          </span>
                          <span className="text-tiny px-2 py-0.5 rounded-pill bg-app-nested text-app-text-secondary">
                            {QUALITE_LABELS[m.qualite] || m.qualite}
                          </span>
                          {m.est_externe && (
                            <span className="text-tiny px-2 py-0.5 rounded-pill bg-status-valide-bg text-status-valide-text">
                              Externe
                            </span>
                          )}
                          {m.hdr && (
                            <span className="text-tiny px-2 py-0.5 rounded-pill bg-app-nested text-app-text-secondary">
                              HDR
                            </span>
                          )}
                        </div>
                        <span className="text-caption text-app-text-secondary">
                          {m.grade} · {m.etablissement}
                        </span>
                      </div>

                      {m.qualite === 'RAPPORTEUR' && (
                        <span className={`text-badge px-2.5 py-1 rounded-pill ${rBadge.cls}`}>
                          {rBadge.label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="gap-5">
            <div className="flex items-center justify-between w-full gap-3 flex-wrap">
              <h2 className="text-title text-app-text">Convocation officielle</h2>
              <StatusBadge
                status={data.convocation ? 'convoque' : 'propose'}
                label={
                  data.convocation
                    ? data.convocation.statut_envoi === 'ENVOYEE'
                      ? 'Convocation envoyée'
                      : 'Convocation préparée'
                    : data.soutenance
                      ? 'Séance planifiée'
                      : 'En attente de planification'
                }
              />
            </div>

            {data.soutenance ? (
              <>
                <div className="grid grid-cols-3 gap-4 w-full max-sm:grid-cols-1">
                  <div className="flex items-center gap-3 p-3 bg-app-nested rounded-field">
                    <Calendar size={20} className="text-app-action shrink-0" />
                    <div className="flex flex-col">
                      <span className="text-tiny text-app-text-secondary">Date fixée</span>
                      <span className="text-label text-app-text">
                        {formatDateFr(data.soutenance.date_soutenance)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 bg-app-nested rounded-field">
                    <Clock size={20} className="text-app-action shrink-0" />
                    <div className="flex flex-col">
                      <span className="text-tiny text-app-text-secondary">Heure de début</span>
                      <span className="text-label text-app-text">
                        {formatHeure(data.soutenance.heure_debut)} ({data.soutenance.duree_minutes} min)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 bg-app-nested rounded-field">
                    <MapPin size={20} className="text-app-action shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-tiny text-app-text-secondary">Salle réservée</span>
                      <span className="text-label text-app-text truncate">
                        {data.salle ? data.salle.label : 'À préciser'}
                      </span>
                    </div>
                  </div>
                </div>

                {data.soutenance.huit_clos && (
                  <p className="text-caption text-peach-text">
                    Cette soutenance est programmée à huis clos.
                  </p>
                )}

                {dlError && (
                  <div className="flex items-center gap-2 p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption w-full">
                    <AlertCircle size={16} />
                    <span>{dlError}</span>
                  </div>
                )}

                <div className="flex items-center justify-between w-full pt-2 gap-3 max-sm:flex-col max-sm:items-start">
                  <span className="text-caption text-app-text-secondary">
                    {data.convocation?.hasFile
                      ? 'Document officiel disponible via un lien temporaire de 60 secondes.'
                      : 'Le PDF de convocation sera disponible dès son émission par la scolarité.'}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!data.convocation?.hasFile || downloading}
                    onClick={handleDownloadConvocation}
                    icon={<Download size={14} />}
                  >
                    {downloading ? 'Génération…' : 'Télécharger ma convocation (PDF)'}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-body-sm text-app-text-secondary">
                La date et la salle de soutenance seront fixées par la scolarité après réception des rapports d&apos;expertise.
              </p>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="gap-3">
            <div className="flex items-center gap-2 text-label text-app-text">
              <FileCheck size={18} className="text-status-soutenu-text" />
              <span>Rapports préalables</span>
            </div>
            <p className="text-caption text-app-text-secondary leading-relaxed">
              {rapporteurs.length === 0
                ? 'Aucun rapporteur désigné pour le moment.'
                : `${rapporteursDeposes.length} rapport(s) déposé(s) sur ${rapporteurs.length} rapporteur(s) désigné(s).`}
            </p>
          </Card>

          <Card peach className="gap-3">
            <span className="text-caption font-semibold tracking-wide uppercase text-peach-text">
              Rappel au candidat
            </span>
            <p className="text-body-sm text-peach-text">
              Vous êtes invité(e) à vous présenter 30 minutes avant le début de la séance afin de tester le matériel de projection et de visioconférence.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
