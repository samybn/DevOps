import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CriteresJury, type Evaluation } from '@/components/ui/CriteresJury';
import { Alert, Loading } from '@/components/ui/Feedback';
import { ListeMembres, QUALITE_LABELS, estEncadrant, type Membre } from '@/components/ui/ListeMembres';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useApi } from '@/hooks/useApi';
import { apiFetch } from '@/lib/api';
import { JURY_BADGES, JURY_LABELS, type JuryStatut, type ProfilResume } from '@/lib/these';

interface Composition {
  these: { id: string; numero_dossier: string; titre: string; doctorant: string | null };
  membres: Membre[];
  candidats: ProfilResume[];
  grades: string[];
  evaluation: Evaluation;
  validation: { statut: JuryStatut; motif: string | null } | null;
  modifiable: boolean;
}

const externeVide = { nom_complet: '', email: '', grade: 'Professeur', hdr: false, etablissement: '' };
const champ = 'w-full p-2.5 rounded-field border border-app-border bg-app-surface text-body-sm';

export function DirecteurJury() {
  const { id } = useParams();
  const base = `/api/direction/theses/${id}/jury`;
  const { data, error, loading, reload } = useApi<Composition>(base);

  const [membres, setMembres] = useState<Membre[]>([]);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState<'interne' | 'externe'>('interne');
  const [qualite, setQualite] = useState('EXAMINATEUR');
  const [candidatId, setCandidatId] = useState('');
  const [externe, setExterne] = useState(externeVide);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setMembres(data.membres);
    setEvaluation(data.evaluation);
    setDirty(false);
  }, [data]);

  const saisie = (liste: Membre[]) => ({ membres: liste.filter((m) => !estEncadrant(m)) });

  const modifier = async (liste: Membre[]) => {
    setMembres(liste);
    setDirty(true);
    setMessage(null);
    try {
      setEvaluation(
        await apiFetch<Evaluation>(`${base}/evaluer`, {
          method: 'POST',
          body: JSON.stringify(saisie(liste)),
        })
      );
    } catch (err) {
      setMessage({ type: 'error', text: (err as Error).message });
    }
  };

  const ajouter = () => {
    const candidat = data?.candidats.find((c) => c.id === candidatId);
    if (mode === 'interne' && !candidat) {
      setMessage({ type: 'error', text: 'Choisissez un enseignant dans la liste.' });
      return;
    }
    const email = externe.email.trim().toLowerCase();
    if (
      mode === 'externe' &&
      (!externe.nom_complet.trim() || !/^\S+@\S+\.\S+$/.test(email) || !externe.etablissement.trim())
    ) {
      setMessage({ type: 'error', text: 'Nom, e-mail valide et établissement sont obligatoires.' });
      return;
    }
    const nouveau: Membre = candidat && mode === 'interne'
      ? {
          membre_id: candidat.id,
          nom_complet: candidat.nom_complet,
          email: candidat.email,
          grade: candidat.grade,
          hdr: candidat.hdr,
          etablissement: candidat.etablissement,
          qualite,
          est_externe:
            candidat.etablissement !== membres.find((m) => m.qualite === 'DIRECTEUR')?.etablissement,
        }
      : {
          ...externe,
          email,
          membre_id: null,
          qualite,
          est_externe:
            externe.etablissement.trim() !==
            membres.find((m) => m.qualite === 'DIRECTEUR')?.etablissement,
        };
    const existe = membres.some(
      (m) =>
        (nouveau.membre_id && m.membre_id === nouveau.membre_id) ||
        (nouveau.email && m.email?.toLowerCase() === nouveau.email.toLowerCase())
    );
    if (existe) {
      setMessage({ type: 'error', text: 'Cette personne fait déjà partie du jury.' });
      return;
    }
    setCandidatId('');
    setExterne(externeVide);
    modifier([...membres, nouveau]);
  };

  const envoyer = async (soumettre: boolean) => {
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch(base, { method: 'PUT', body: JSON.stringify(saisie(membres)) });
      if (soumettre) await apiFetch(`${base}/soumettre`, { method: 'POST' });
      setMessage({
        type: 'success',
        text: soumettre ? 'Jury soumis au département.' : 'Brouillon enregistré.',
      });
      reload();
    } catch (err) {
      setMessage({ type: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  // Membres saisis à la main dont l'e-mail ne correspond à aucun compte
  const sansCompte = membres.filter(
    (m) =>
      !m.membre_id &&
      !data?.candidats.some((c) => c.email?.toLowerCase() === m.email?.toLowerCase())
  );

  const retour = (
    <Link to={`/directeur/these/${id}`} className="flex items-center gap-2 text-caption text-app-text-secondary">
      <ArrowLeft size={18} /> Retour au dossier de thèse
    </Link>
  );

  if (!data) {
    return (
      <>
        {retour}
        {loading && <Loading />}
        <Alert message={error} />
      </>
    );
  }

  return (
    <>
      {retour}
      <div className="flex items-start justify-between w-full max-sm:flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            {data.these.numero_dossier} · {data.these.doctorant}
          </span>
          <h1 className="font-serif text-h1 text-app-text">Composition du jury</h1>
          <p className="text-body text-app-text-secondary">{data.these.titre}</p>
        </div>
        {data.validation && (
          <StatusBadge status={JURY_BADGES[data.validation.statut]} label={JURY_LABELS[data.validation.statut]} />
        )}
      </div>

      {message && <Alert type={message.type} message={message.text} />}
      {data.modifiable && sansCompte.length > 0 && (
        <Alert
          type="warning"
          message={`Sans compte, ces membres ne pourront pas accéder à leur espace jury : ${sansCompte.map((m) => m.nom_complet).join(', ')}. Demandez à l'administrateur de créer leur compte avec le même e-mail, puis enregistrez à nouveau le jury avant de le soumettre.`}
        />
      )}
      {data.validation?.statut === 'REFUSE' && (
        <Alert type="warning" message={`Motif du refus : ${data.validation.motif}`} />
      )}

      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        <div className="col-span-2 flex flex-col gap-6 max-lg:col-span-1">
          <Card className="gap-4">
            <h2 className="text-title text-app-text">Membres ({membres.length})</h2>
            <ListeMembres
              membres={membres}
              onRemove={data.modifiable ? (i) => modifier(membres.filter((_, j) => j !== i)) : undefined}
            />
            {data.modifiable && (
              <div className="flex flex-wrap justify-end gap-3 w-full">
                <Button variant="outline" disabled={busy} onClick={() => envoyer(false)}>
                  Enregistrer le brouillon
                </Button>
                <Button disabled={busy || !evaluation?.conforme} onClick={() => envoyer(true)}>
                  Soumettre au département
                </Button>
              </div>
            )}
            {dirty && <p className="text-tiny text-app-text-secondary">Modifications non enregistrées.</p>}
          </Card>

          {data.modifiable && (
            <Card className="gap-4">
              <h2 className="text-title text-app-text">Ajouter un membre</h2>
              <div className="flex gap-2">
                <Button size="sm" variant={mode === 'interne' ? 'primary' : 'outline'} onClick={() => setMode('interne')}>
                  Enseignant inscrit
                </Button>
                <Button size="sm" variant={mode === 'externe' ? 'primary' : 'outline'} onClick={() => setMode('externe')}>
                  Saisie manuelle (externe)
                </Button>
              </div>

              {mode === 'interne' ? (
                <select aria-label="Enseignant" value={candidatId} onChange={(e) => setCandidatId(e.target.value)} className={champ}>
                  <option value="">Choisir un enseignant…</option>
                  {data.candidats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom_complet} · {c.grade || 'grade ?'} · {c.etablissement}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="grid grid-cols-2 gap-3 w-full max-sm:grid-cols-1">
                  <input aria-label="Nom complet" placeholder="Nom complet" className={champ} value={externe.nom_complet} onChange={(e) => setExterne({ ...externe, nom_complet: e.target.value })} />
                  <input aria-label="E-mail" type="email" placeholder="E-mail" className={champ} value={externe.email} onChange={(e) => setExterne({ ...externe, email: e.target.value })} />
                  <input aria-label="Établissement" placeholder="Établissement" className={champ} value={externe.etablissement} onChange={(e) => setExterne({ ...externe, etablissement: e.target.value })} />
                  <select aria-label="Grade" className={champ} value={externe.grade} onChange={(e) => setExterne({ ...externe, grade: e.target.value })}>
                    {data.grades.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 text-body-sm">
                    <input type="checkbox" checked={externe.hdr} onChange={(e) => setExterne({ ...externe, hdr: e.target.checked })} />
                    Titulaire de l'HDR
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 w-full">
                <select aria-label="Qualité" value={qualite} onChange={(e) => setQualite(e.target.value)} className={`${champ} max-w-xs`}>
                  {['PRESIDENT', 'RAPPORTEUR', 'EXAMINATEUR'].map((q) => (
                    <option key={q} value={q}>
                      {QUALITE_LABELS[q]}
                    </option>
                  ))}
                </select>
                <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={ajouter}>
                  Ajouter
                </Button>
              </div>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {evaluation && <CriteresJury evaluation={evaluation} />}
          <Card peach className="gap-2">
            <p className="text-body-sm text-peach-text">
              La soumission exige les prérequis validés, votre avis et un jury conforme.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
