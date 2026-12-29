import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  Building,
  Calendar,
  ShieldCheck,
  AlertCircle,
  FileText,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { apiFetch, ApiError } from '@/lib/api';
import { formatDateFr, mapTheseStatus } from '@/lib/doctorant';

interface TheseResponse {
  these: {
    id: string;
    numero_dossier: string;
    titre: string;
    resume: string | null;
    specialite: string;
    option_recherche: string;
    regime: string;
    annee_inscription: number;
    date_premiere_inscription: string;
    laboratoire: string;
    statut: string;
    article_qualite_valide: boolean;
    article_reference: string | null;
    communications_validees: boolean;
    credits_ects: number;
    avis_directeur: string | null;
    avis_directeur_date: string | null;
    avis_directeur_motif: string | null;
  } | null;
  directeur: {
    nom_complet: string;
    grade: string | null;
    email: string;
    etablissement: string | null;
  } | null;
  coDirecteur: {
    nom_complet: string;
    grade: string | null;
  } | null;
  soutenance: {
    date_soutenance: string;
    heure_debut: string;
    statut: string;
    decision: string | null;
    mention: string | null;
  } | null;
}

export function DoctorantThese() {
  const [data, setData] = useState<TheseResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadThese = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<TheseResponse>('/api/doctorant/these');
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger votre fiche de thèse.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadThese();
  }, [loadThese]);

  if (loading) {
    return (
      <Card className="p-8 items-center text-body-sm text-app-text-secondary">
        Chargement de votre fiche de thèse…
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="gap-4">
        <div className="flex items-center gap-2 text-decision-ajourne-text text-body-sm">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
        <Button variant="outline" size="sm" onClick={loadThese}>
          Réessayer
        </Button>
      </Card>
    );
  }

  if (!data?.these) {
    return (
      <>
        <div className="flex flex-col gap-3">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Dossier académique
          </span>
          <h1 className="font-serif text-h1 text-app-text">Ma thèse</h1>
        </div>
        <Card className="gap-3 items-center py-10 text-center">
          <FileText size={32} className="text-app-text-secondary opacity-50" />
          <p className="text-body-sm text-app-text-secondary">
            Aucun dossier de thèse n&apos;est encore enregistré pour votre compte.
          </p>
        </Card>
      </>
    );
  }

  const { these, directeur, coDirecteur, soutenance } = data;
  const badge = mapTheseStatus(these.statut);

  return (
    <>
      <div className="flex flex-col gap-3">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Dossier académique · {these.numero_dossier}
        </span>
        <h1 className="font-serif text-h1 text-app-text">Ma thèse</h1>
        <p className="text-body text-app-text-secondary">
          Informations administratives, affiliation, encadrement et prérequis scientifiques.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        <Card className="col-span-2 max-lg:col-span-1 gap-6">
          <div className="flex items-start justify-between w-full gap-4 max-sm:flex-col">
            <div className="flex flex-col gap-1">
              <span className="text-caption text-app-text-secondary">Sujet de recherche</span>
              <h2 className="font-serif text-h2 text-app-text">{these.titre}</h2>
            </div>
            <StatusBadge status={badge.status} label={badge.label} />
          </div>

          <hr className="w-full border-0 h-px bg-app-border" />

          <div className="grid grid-cols-2 gap-6 w-full max-sm:grid-cols-1">
            <div className="flex gap-3">
              <User size={20} className="text-app-action shrink-0 mt-0.5" />
              <div className="flex flex-col">
                <span className="text-caption text-app-text-secondary">Directeur de thèse</span>
                <span className="text-label text-app-text">
                  {directeur ? directeur.nom_complet : 'Non assigné'}
                </span>
                <span className="text-tiny text-app-text-secondary">
                  {directeur
                    ? `${directeur.grade || 'Enseignant-chercheur'} · ${directeur.email}`
                    : '—'}
                </span>
                {coDirecteur && (
                  <span className="text-tiny text-app-text-secondary mt-1">
                    Co-directeur : {coDirecteur.nom_complet}
                  </span>
                )}
              </div>
            </div>

            <div className="flex gap-3">
              <Building size={20} className="text-app-action shrink-0 mt-0.5" />
              <div className="flex flex-col">
                <span className="text-caption text-app-text-secondary">Laboratoire de rattachement</span>
                <span className="text-label text-app-text">{these.laboratoire}</span>
                <span className="text-tiny text-app-text-secondary">
                  {directeur?.etablissement || 'Université'}
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <Calendar size={20} className="text-app-action shrink-0 mt-0.5" />
              <div className="flex flex-col">
                <span className="text-caption text-app-text-secondary">Date de première inscription</span>
                <span className="text-label text-app-text">
                  {formatDateFr(these.date_premiere_inscription)}
                </span>
                <span className="text-tiny text-app-text-secondary">
                  {these.annee_inscription}e année en cours
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <ShieldCheck size={20} className="text-app-action shrink-0 mt-0.5" />
              <div className="flex flex-col">
                <span className="text-caption text-app-text-secondary">Option / Spécialité</span>
                <span className="text-label text-app-text">{these.option_recherche}</span>
                <span className="text-tiny text-app-text-secondary">
                  Spécialité : {these.specialite}
                </span>
              </div>
            </div>
          </div>

          <hr className="w-full border-0 h-px bg-app-border" />

          <div className="flex flex-col gap-2 w-full">
            <span className="text-label text-app-text">Résumé du projet de recherche</span>
            <p className="text-body-sm text-app-text-secondary leading-relaxed">
              {these.resume || 'Aucun résumé renseigné pour le moment.'}
            </p>
          </div>

          {these.avis_directeur && (
            <>
              <hr className="w-full border-0 h-px bg-app-border" />
              <div className="flex flex-col gap-1.5 w-full p-4 bg-app-nested rounded-field">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-label text-app-text">
                    Avis du directeur : {these.avis_directeur}
                  </span>
                  {these.avis_directeur_date && (
                    <span className="text-tiny text-app-text-secondary">
                      Le {formatDateFr(these.avis_directeur_date)}
                    </span>
                  )}
                </div>
                {these.avis_directeur_motif && (
                  <p className="text-caption text-app-text-secondary">
                    {these.avis_directeur_motif}
                  </p>
                )}
              </div>
            </>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="gap-4">
            <h3 className="text-title text-app-text">Cadre réglementaire</h3>
            <div className="flex flex-col gap-3 text-body-sm w-full">
              <div className="flex justify-between gap-2 py-2 border-b border-app-border">
                <span className="text-app-text-secondary">Régime</span>
                <span className="font-medium text-app-text text-right">{these.regime}</span>
              </div>
              <div className="flex justify-between items-center gap-2 py-2 border-b border-app-border">
                <span className="text-app-text-secondary">Article de rang</span>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    these.article_qualite_valide
                      ? 'text-status-soutenu-text'
                      : 'text-peach-text'
                  }`}
                >
                  {these.article_qualite_valide ? <CheckCircle2 size={14} /> : <Clock size={14} />}
                  {these.article_qualite_valide ? 'Validé' : 'En attente'}
                </span>
              </div>
              {these.article_reference && (
                <div className="text-tiny text-app-text-secondary pb-2 border-b border-app-border">
                  Réf : {these.article_reference}
                </div>
              )}
              <div className="flex justify-between items-center gap-2 py-2 border-b border-app-border">
                <span className="text-app-text-secondary">Communications</span>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    these.communications_validees
                      ? 'text-status-soutenu-text'
                      : 'text-peach-text'
                  }`}
                >
                  {these.communications_validees ? <CheckCircle2 size={14} /> : <Clock size={14} />}
                  {these.communications_validees ? 'Validées' : 'En attente'}
                </span>
              </div>
              <div className="flex justify-between gap-2 py-2">
                <span className="text-app-text-secondary">Crédits formation</span>
                <span
                  className={`font-medium ${
                    these.credits_ects >= 180
                      ? 'text-status-soutenu-text'
                      : 'text-app-text'
                  }`}
                >
                  {these.credits_ects} / 180 ECTS
                </span>
              </div>
            </div>
          </Card>

          <Card peach className="gap-3">
            <span className="text-caption font-semibold tracking-wide uppercase text-peach-text">
              {soutenance ? 'Soutenance programmée' : 'Prochaine étape'}
            </span>
            <h4 className="font-serif text-h3 text-peach-text">
              {soutenance
                ? `Séance du ${formatDateFr(soutenance.date_soutenance)}`
                : 'Dépôt du manuscrit et validation du jury'}
            </h4>
            <p className="text-body-sm text-peach-text">
              {soutenance
                ? `Statut de la séance : ${soutenance.statut}${soutenance.mention ? ` · Mention : ${soutenance.mention}` : ''}.`
                : 'Assurez-vous que la dernière version PDF de votre manuscrit est déposée pour instruction par le jury.'}
            </p>
            <Link to={soutenance ? '/doctorant/decision' : '/doctorant/manuscrit'} className="mt-1">
              <Button
                variant="outline"
                size="sm"
                className="bg-white border-peach-text/30 text-peach-text hover:bg-white/80"
              >
                {soutenance ? 'Voir la décision →' : 'Accéder au dépôt →'}
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    </>
  );
}
