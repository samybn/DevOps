import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Download, FileText, Users, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert, Loading } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useApi } from '@/hooks/useApi';
import { apiDownload, apiFetch } from '@/lib/api';
import {
  AVIS_LABELS,
  JURY_LABELS,
  STATUT_LABELS,
  badgeStatut,
  formatDate,
  type JuryStatut,
  type ProfilResume,
  type TheseStatut,
} from '@/lib/these';

interface Fiche {
  these: {
    id: string;
    numero_dossier: string;
    titre: string;
    statut: TheseStatut;
    laboratoire: string | null;
    specialite: string | null;
    annee_inscription: number | null;
    credits_ects: number | null;
    date_premiere_inscription: string | null;
    article_qualite_valide: boolean | null;
    article_reference: string | null;
    communications_validees: boolean | null;
    avis_directeur: string | null;
    avis_directeur_motif: string | null;
    avis_directeur_date: string | null;
  };
  doctorant: ProfilResume | null;
  coDirecteur: ProfilResume | null;
  manuscrit: { version: string; nom_fichier: string; nb_pages: number; depose_le: string } | null;
  rapports: { id: string; nom_complet: string; statut: string; depose_le: string | null }[];
  prerequis: { code: string; libelle: string; ok: boolean }[];
  complet: boolean;
  nbMembresJury: number;
  validation: { statut: JuryStatut; motif: string | null } | null;
  soutenance: { date_soutenance: string; heure_debut: string } | null;
  modifiable: boolean;
}

export function DirecteurThese() {
  const { id } = useParams();
  const { data, error, loading, reload } = useApi<Fiche>(`/api/direction/theses/${id}`);
  const [article, setArticle] = useState(false);
  const [reference, setReference] = useState('');
  const [communications, setCommunications] = useState(false);
  const [avis, setAvis] = useState('FAVORABLE');
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setArticle(Boolean(data.these.article_qualite_valide));
    setReference(data.these.article_reference || '');
    setCommunications(Boolean(data.these.communications_validees));
    setAvis(data.these.avis_directeur || 'FAVORABLE');
    setMotif(data.these.avis_directeur_motif || '');
  }, [data]);

  const executer = async (action: () => Promise<unknown>, succes: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ type: 'success', text: succes });
      reload();
    } catch (err) {
      setMessage({ type: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const enregistrerPrerequis = () =>
    executer(
      () =>
        apiFetch(`/api/direction/theses/${id}/prerequis`, {
          method: 'PATCH',
          body: JSON.stringify({
            article_qualite_valide: article,
            article_reference: reference,
            communications_validees: communications,
          }),
        }),
      'Prérequis enregistrés.'
    );

  const envoyerAvis = () =>
    executer(
      () =>
        apiFetch(`/api/direction/theses/${id}/avis`, {
          method: 'POST',
          body: JSON.stringify({ avis, motif }),
        }),
      'Votre avis a été enregistré.'
    );

  if (!data) {
    return (
      <>
        <Link to="/directeur/doctorants" className="text-body-sm text-app-link">
          ← Retour à la liste
        </Link>
        {loading && <Loading />}
        <Alert message={error} />
      </>
    );
  }

  const { these, doctorant, manuscrit, rapports, modifiable, validation } = data;

  return (
    <>
      <Link to="/directeur/doctorants" className="flex items-center gap-2 text-caption text-app-text-secondary">
        <ArrowLeft size={18} /> Retour à la liste des doctorants
      </Link>

      <div className="flex items-start justify-between w-full max-sm:flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Dossier {these.numero_dossier}
          </span>
          <h1 className="font-serif text-h1 text-app-text">{doctorant?.nom_complet}</h1>
          <p className="text-body text-app-text-secondary">{these.titre}</p>
        </div>
        <StatusBadge status={badgeStatut(these.statut)} label={STATUT_LABELS[these.statut]} />
      </div>

      {message && <Alert type={message.type} message={message.text} />}
      {validation?.statut === 'REFUSE' && (
        <Alert type="warning" message={`Jury refusé par le département : ${validation.motif}`} />
      )}

      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        <div className="col-span-2 flex flex-col gap-6 max-lg:col-span-1">
          <Card className="gap-4">
            <h2 className="text-title text-app-text">Synthèse</h2>
            <dl className="grid grid-cols-2 gap-4 w-full text-body-sm max-sm:grid-cols-1">
              {[
                ['Laboratoire', these.laboratoire || '—'],
                ['Spécialité', these.specialite || '—'],
                ['Première inscription', formatDate(these.date_premiere_inscription)],
                ['Année d’inscription', these.annee_inscription ? these.annee_inscription === 1 ? '1re année' : `${these.annee_inscription}e année` : '—'],
                ['Crédits ECTS', these.credits_ects ?? '—'],
                ['Co-directeur', data.coDirecteur?.nom_complet || '—'],
                [
                  'Manuscrit',
                  manuscrit ? `${manuscrit.version} · ${manuscrit.nb_pages ?? '?'} pages` : 'Non déposé',
                ],
                [
                  'Soutenance',
                  data.soutenance
                    ? `${formatDate(data.soutenance.date_soutenance)} à ${data.soutenance.heure_debut}`
                    : 'Non planifiée',
                ],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col p-3 bg-app-nested rounded-field">
                  <dt className="text-tiny text-app-text-secondary">{label}</dt>
                  <dd className="font-medium text-app-text">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card className="gap-4">
            <h2 className="text-title text-app-text">Validation des prérequis</h2>
            <label className="flex items-center gap-2 text-body-sm">
              <input type="checkbox" checked={article} disabled={!modifiable} onChange={(e) => setArticle(e.target.checked)} />
              Article de qualité validé
            </label>
            <input
              aria-label="Référence de l'article"
              placeholder="Référence de l'article (revue, année)"
              value={reference}
              disabled={!modifiable}
              onChange={(e) => setReference(e.target.value)}
              className="w-full p-3 rounded-field border border-app-border bg-app-surface text-body-sm"
            />
            <label className="flex items-center gap-2 text-body-sm">
              <input type="checkbox" checked={communications} disabled={!modifiable} onChange={(e) => setCommunications(e.target.checked)} />
              Communications scientifiques validées
            </label>
            <Button variant="outline" size="sm" disabled={!modifiable || busy} onClick={enregistrerPrerequis}>
              Enregistrer les prérequis
            </Button>
          </Card>

          <Card className="gap-4">
            <h2 className="text-title text-app-text">Avis du directeur</h2>
            {these.avis_directeur && (
              <p className="text-caption text-app-text-secondary">
                Avis actuel : {AVIS_LABELS[these.avis_directeur] ?? these.avis_directeur} (
                {formatDate(these.avis_directeur_date)})
              </p>
            )}
            <div className="flex flex-wrap gap-4">
              {['FAVORABLE', 'RESERVES', 'DEFAVORABLE'].map((value) => (
                <label key={value} className="flex items-center gap-2 text-body-sm">
                  <input type="radio" name="avis" value={value} checked={avis === value} disabled={!modifiable} onChange={() => setAvis(value)} />
                  {AVIS_LABELS[value]}
                </label>
              ))}
            </div>
            <textarea
              aria-label="Motif"
              rows={3}
              placeholder={avis === 'FAVORABLE' ? 'Commentaire facultatif' : 'Motif obligatoire (10 caractères minimum)'}
              value={motif}
              disabled={!modifiable}
              onChange={(e) => setMotif(e.target.value)}
              className="w-full p-3 rounded-field border border-app-border bg-app-surface text-body-sm resize-none"
            />
            <Button disabled={!modifiable || busy} onClick={envoyerAvis}>
              Enregistrer l'avis
            </Button>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="gap-3">
            <h2 className="text-label text-app-text">Prérequis</h2>
            {data.prerequis.map((p) => (
              <div key={p.code} className="flex items-center gap-2 text-caption text-app-text-secondary">
                {p.ok ? (
                  <CheckCircle2 size={14} className="text-status-soutenu-text shrink-0" />
                ) : (
                  <XCircle size={14} className="text-decision-ajourne-text shrink-0" />
                )}
                {p.libelle}
              </div>
            ))}
          </Card>

          <Card className="gap-3">
            <div className="flex items-center gap-2 text-label text-app-text">
              <Users size={18} /> Jury
            </div>
            <p className="text-caption text-app-text-secondary">
              {data.nbMembresJury} membre(s) · {validation ? JURY_LABELS[validation.statut] : 'Non soumis'}
            </p>
            <Link to={`/directeur/these/${these.id}/jury`}>
              <Button variant="outline" size="sm">
                Composer / voir le jury →
              </Button>
            </Link>
          </Card>

          <Card className="gap-3">
            <div className="flex items-center gap-2 text-label text-app-text">
              <FileText size={18} /> Manuscrit et rapports
            </div>
            {rapports.map((r) => (
              <p key={r.id} className="text-caption text-app-text-secondary">
                {r.nom_complet} : {AVIS_LABELS[r.statut] ?? r.statut}
              </p>
            ))}
            <Button
              variant="outline"
              size="sm"
              icon={<Download size={14} />}
              disabled={!manuscrit || busy}
              onClick={() =>
                executer(
                  () => apiDownload(`/api/direction/theses/${these.id}/pack`, `pack_${these.numero_dossier}.pdf`),
                  'Pack téléchargé.'
                )
              }
            >
              Télécharger le pack (PDF)
            </Button>
          </Card>
        </div>
      </div>
    </>
  );
}
