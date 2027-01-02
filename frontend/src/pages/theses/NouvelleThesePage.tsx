import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FilePlus2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert, Loading } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';

interface ActeurProfil {
  id: string;
  nom: string;
  prenom: string;
  role: string;
  grade?: string | null;
  matricule?: string | null;
  departement?: string | null;
  laboratoire?: string | null;
}

interface ActeursResponse {
  doctorants: ActeurProfil[];
  directeurs: ActeurProfil[];
  coDirecteurs: ActeurProfil[];
}

interface TheseCreee {
  id: string;
  numero_dossier: string;
  titre: string;
}

const REGIMES = ['Doctorat LMD', 'Doctorat en Sciences'] as const;

function genererNumeroDossier() {
  const annee = new Date().getFullYear();
  const suffixe = String(Math.floor(100 + Math.random() * 900));
  return `TH-${annee}-${suffixe}`;
}

export function NouvelleThesePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const isDirecteur = user?.role === 'directeur';
  const retourPath =
    user?.role === 'admin'
      ? '/admin/utilisateurs'
      : user?.role === 'directeur'
        ? '/directeur/doctorants'
        : '/scolarite';

  const [acteurs, setActeurs] = useState<ActeursResponse | null>(null);
  const [loadingActeurs, setLoadingActeurs] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [form, setForm] = useState({
    numero_dossier: genererNumeroDossier(),
    titre: '',
    doctorant_id: '',
    directeur_id: isDirecteur && user ? user.id : '',
    co_directeur_id: '',
    specialite: 'Informatique',
    option_recherche: '',
    regime: 'Doctorat LMD',
    laboratoire: user?.laboratoire || '',
    date_premiere_inscription: new Date().toISOString().slice(0, 10),
    annee_inscription: '1',
    credits_ects: '0',
    resume: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [created, setCreated] = useState<TheseCreee | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingActeurs(true);
    setLoadError(null);

    apiFetch<ActeursResponse>('/api/theses/acteurs')
      .then((data) => {
        if (cancelled) return;
        setActeurs(data);
        if (isDirecteur && user) {
          setForm((prev) => ({
            ...prev,
            directeur_id: user.id,
            laboratoire: prev.laboratoire || user.laboratoire || '',
          }));
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Impossible de charger la liste des doctorants et directeurs.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingActeurs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isDirecteur, user]);

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleReset = () => {
    setCreated(null);
    setErrorMessage(null);
    setForm({
      numero_dossier: genererNumeroDossier(),
      titre: '',
      doctorant_id: '',
      directeur_id: isDirecteur && user ? user.id : '',
      co_directeur_id: '',
      specialite: 'Informatique',
      option_recherche: '',
      regime: 'Doctorat LMD',
      laboratoire: user?.laboratoire || '',
      date_premiere_inscription: new Date().toISOString().slice(0, 10),
      annee_inscription: '1',
      credits_ects: '0',
      resume: '',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const directeurId = isDirecteur && user ? user.id : form.directeur_id;
    if (!form.doctorant_id) {
      setErrorMessage('Veuillez sélectionner un doctorant.');
      return;
    }
    if (!directeurId) {
      setErrorMessage('Veuillez sélectionner un directeur de thèse.');
      return;
    }
    if (form.co_directeur_id && form.co_directeur_id === directeurId) {
      setErrorMessage('Le co-directeur doit être différent du directeur principal.');
      return;
    }

    const annee = Number.parseInt(form.annee_inscription, 10);
    const credits = Number.parseInt(form.credits_ects, 10);

    const payload: Record<string, unknown> = {
      numero_dossier: form.numero_dossier.trim(),
      titre: form.titre.trim(),
      option_recherche: form.option_recherche.trim(),
      date_premiere_inscription: form.date_premiere_inscription,
      laboratoire: form.laboratoire.trim(),
      doctorant_id: form.doctorant_id,
      directeur_id: directeurId,
      regime: form.regime,
      annee_inscription: Number.isInteger(annee) ? annee : 1,
      credits_ects: Number.isInteger(credits) ? credits : 0,
    };

    if (form.specialite.trim()) payload.specialite = form.specialite.trim();
    if (form.co_directeur_id) payload.co_directeur_id = form.co_directeur_id;
    if (form.resume.trim()) payload.resume = form.resume.trim();

    setSubmitting(true);
    try {
      const data = await apiFetch<TheseCreee>('/api/theses', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (isDirecteur) {
        navigate(`/directeur/these/${data.id}`);
        return;
      }
      setCreated(data);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Impossible de créer le dossier de thèse.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Link
        to={retourPath}
        className="flex items-center gap-2 text-caption text-app-text-secondary hover:text-app-text w-fit"
      >
        <ArrowLeft size={18} />
        <span>Retour</span>
      </Link>

      <div className="flex flex-col gap-2">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Inscription doctorale
        </span>
        <h1 className="font-serif text-h1 text-app-text">Nouveau dossier de thèse</h1>
        <p className="text-body text-app-text-secondary">
          Créez un dossier de thèse afin de lancer le parcours de dépôt, de jury et de soutenance.
        </p>
      </div>

      {loadingActeurs && <Loading />}
      {loadError && <Alert type="error" message={loadError} />}

      {created && (
        <Card className="gap-4">
          <div className="flex items-start gap-3 text-decision-admis-text">
            <CheckCircle2 size={22} className="shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <h2 className="text-title text-app-text">Dossier créé avec succès</h2>
              <p className="text-body-sm text-app-text-secondary">
                Dossier <strong>{created.numero_dossier}</strong> — « {created.titre} » (statut :{' '}
                <strong>PROPOSE</strong>). Le doctorant et le directeur ont été notifiés.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={handleReset} icon={<FilePlus2 size={16} />}>
              Créer une autre thèse
            </Button>
            <Link to={retourPath}>
              <Button type="button" variant="outline">
                Retour au tableau de bord
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {!loadingActeurs && !loadError && !created && acteurs && (
        <Card className="gap-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5 w-full">
            {errorMessage && <Alert type="error" message={errorMessage} />}

            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <Input
                id="these-numero"
                label="Numéro de dossier *"
                required
                value={form.numero_dossier}
                onChange={(e) => handleChange('numero_dossier', e.currentTarget.value)}
                placeholder="TH-2027-001"
              />
              <Input
                id="these-date"
                label="Date de première inscription *"
                type="date"
                required
                value={form.date_premiere_inscription}
                onChange={(e) => handleChange('date_premiere_inscription', e.currentTarget.value)}
              />
            </div>

            <Input
              id="these-titre"
              label="Titre de la thèse *"
              required
              value={form.titre}
              onChange={(e) => handleChange('titre', e.currentTarget.value)}
              placeholder="Ex. Optimisation distribuée des réseaux intelligents"
            />

            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <div className="flex flex-col gap-2 w-full">
                <label htmlFor="these-doctorant" className="text-label text-app-text">
                  Doctorant *
                </label>
                <select
                  id="these-doctorant"
                  required
                  value={form.doctorant_id}
                  onChange={(e) => handleChange('doctorant_id', e.currentTarget.value)}
                  className="min-h-12 px-3 w-full bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action"
                >
                  <option value="">Sélectionner un doctorant…</option>
                  {acteurs.doctorants.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.prenom} {d.nom}
                      {d.matricule ? ` (${d.matricule})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {isDirecteur ? (
                <div className="flex flex-col gap-2 w-full">
                  <span className="text-label text-app-text">Directeur de thèse</span>
                  <div className="flex items-center min-h-12 px-3 bg-app-nested rounded-field border border-app-border text-body-sm text-app-text">
                    {user?.prenom} {user?.nom} (vous)
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2 w-full">
                  <label htmlFor="these-directeur" className="text-label text-app-text">
                    Directeur de thèse *
                  </label>
                  <select
                    id="these-directeur"
                    required
                    value={form.directeur_id}
                    onChange={(e) => handleChange('directeur_id', e.currentTarget.value)}
                    className="min-h-12 px-3 w-full bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action"
                  >
                    <option value="">Sélectionner un directeur…</option>
                    {acteurs.directeurs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.prenom} {d.nom}
                        {d.grade ? ` — ${d.grade}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <div className="flex flex-col gap-2 w-full">
                <label htmlFor="these-codirecteur" className="text-label text-app-text">
                  Co-directeur (optionnel)
                </label>
                <select
                  id="these-codirecteur"
                  value={form.co_directeur_id}
                  onChange={(e) => handleChange('co_directeur_id', e.currentTarget.value)}
                  className="min-h-12 px-3 w-full bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action"
                >
                  <option value="">Aucun</option>
                  {acteurs.coDirecteurs
                    .filter((d) => d.id !== (isDirecteur && user ? user.id : form.directeur_id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.prenom} {d.nom}
                        {d.grade ? ` — ${d.grade}` : ''}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex flex-col gap-2 w-full">
                <label htmlFor="these-regime" className="text-label text-app-text">
                  Régime *
                </label>
                <select
                  id="these-regime"
                  value={form.regime}
                  onChange={(e) => handleChange('regime', e.currentTarget.value)}
                  className="min-h-12 px-3 w-full bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action"
                >
                  {REGIMES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-1">
              <Input
                id="these-specialite"
                label="Spécialité"
                value={form.specialite}
                onChange={(e) => handleChange('specialite', e.currentTarget.value)}
                placeholder="Informatique"
              />
              <Input
                id="these-option"
                label="Option de recherche *"
                required
                value={form.option_recherche}
                onChange={(e) => handleChange('option_recherche', e.currentTarget.value)}
                placeholder="Intelligence Artificielle"
              />
              <Input
                id="these-labo"
                label="Laboratoire *"
                required
                value={form.laboratoire}
                onChange={(e) => handleChange('laboratoire', e.currentTarget.value)}
                placeholder="Laboratoire LIMED"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <Input
                id="these-annee"
                label="Année d'inscription (1 à 6)"
                type="number"
                min={1}
                max={6}
                value={form.annee_inscription}
                onChange={(e) => handleChange('annee_inscription', e.currentTarget.value)}
              />
              <Input
                id="these-ects"
                label="Crédits ECTS (0 à 180)"
                type="number"
                min={0}
                max={180}
                value={form.credits_ects}
                onChange={(e) => handleChange('credits_ects', e.currentTarget.value)}
              />
            </div>

            <div className="flex flex-col gap-2 w-full">
              <label htmlFor="these-resume" className="text-label text-app-text">
                Résumé (optionnel)
              </label>
              <textarea
                id="these-resume"
                rows={4}
                value={form.resume}
                onChange={(e) => handleChange('resume', e.currentTarget.value)}
                placeholder="Présentation synthétique du sujet de thèse…"
                className="p-3 w-full bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Link to={retourPath}>
                <Button type="button" variant="outline">
                  Annuler
                </Button>
              </Link>
              <Button type="submit" disabled={submitting} icon={<FilePlus2 size={16} />}>
                {submitting ? 'Création…' : 'Créer le dossier de thèse'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}
