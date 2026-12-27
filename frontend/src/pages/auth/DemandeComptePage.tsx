import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { apiFetch, ApiError } from '@/lib/api';

const ROLES_DEMANDABLES = [
  { value: 'doctorant', label: 'Doctorant' },
  { value: 'directeur', label: 'Directeur de thèse' },
  { value: 'departement', label: 'Responsable de département' },
  { value: 'jury', label: 'Membre de jury' },
  { value: 'scolarite', label: 'Scolarité' },
];

const GRADES = ['Professeur', 'MCA', 'MCB', 'Docteur', 'Autre'];

export function DemandeComptePage() {
  const [form, setForm] = useState({
    prenom: '',
    nom: '',
    email: '',
    role: 'doctorant',
    grade: '',
    hdr: false,
    etablissement: 'Université Abderrahmane Mira',
    departement: 'Informatique',
    laboratoire: '',
    matricule: '',
    date_naissance: '',
    telephone: '',
    motif: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const showAcademicGrade =
    form.role === 'directeur' || form.role === 'jury' || form.role === 'departement';

  const handleChange = (field: string, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const data = await apiFetch<{ ok: boolean; message: string }>(
        '/api/auth/request-account',
        {
          method: 'POST',
          body: JSON.stringify({
            prenom: form.prenom.trim(),
            nom: form.nom.trim(),
            email: form.email.trim(),
            role: form.role,
            grade: showAcademicGrade && form.grade ? form.grade : null,
            hdr: showAcademicGrade ? form.hdr : false,
            etablissement: form.etablissement.trim(),
            departement: form.departement.trim(),
            laboratoire: form.laboratoire.trim() || null,
            matricule: form.matricule.trim(),
            date_naissance: form.date_naissance,
            telephone: form.telephone.trim() || null,
            motif: form.motif.trim() || null,
          }),
          skipAuthRedirect: true,
        }
      );
      setSuccessMessage(data.message);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Impossible d’envoyer la demande. Veuillez réessayer.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <span className="text-caption text-app-text-secondary tracking-wide">
        DEMANDE D&apos;ACCÈS
      </span>
      <h2 className="font-serif text-h1 text-app-text">Demander un compte.</h2>
      <p className="text-body text-app-text-secondary">
        Renseignez vos informations afin que l&apos;administrateur vérifie votre profil et crée vos accès.
      </p>

      {successMessage ? (
        <div className="flex flex-col gap-5 w-full">
          <div
            role="status"
            className="flex items-start gap-3 p-4 rounded-field bg-decision-admis-bg text-decision-admis-text text-caption"
          >
            <CheckCircle2 size={20} className="shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
          <Link to="/connexion">
            <Button variant="primary">Retour à la connexion →</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption"
            >
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Input
              id="req-prenom"
              label="Prénom"
              required
              value={form.prenom}
              onChange={(e) => handleChange('prenom', e.currentTarget.value)}
              placeholder="Amira"
            />
            <Input
              id="req-nom"
              label="Nom"
              required
              value={form.nom}
              onChange={(e) => handleChange('nom', e.currentTarget.value)}
              placeholder="Benali"
            />
          </div>

          <Input
            id="req-email"
            label="Adresse e-mail"
            type="email"
            required
            value={form.email}
            onChange={(e) => handleChange('email', e.currentTarget.value)}
            placeholder="prenom.nom@gmail.com"
          />

          <div className="flex flex-col gap-2 w-full">
            <label htmlFor="req-role" className="text-label text-app-text">
              Rôle souhaité
            </label>
            <select
              id="req-role"
              value={form.role}
              onChange={(e) => handleChange('role', e.currentTarget.value)}
              className="min-h-12 px-3 w-full bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action"
            >
              {ROLES_DEMANDABLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {showAcademicGrade && (
            <div className="grid grid-cols-2 gap-3 items-end max-sm:grid-cols-1">
              <div className="flex flex-col gap-2 w-full">
                <label htmlFor="req-grade" className="text-label text-app-text">
                  Grade
                </label>
                <select
                  id="req-grade"
                  value={form.grade}
                  onChange={(e) => handleChange('grade', e.currentTarget.value)}
                  className="min-h-12 px-3 w-full bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action"
                >
                  <option value="">Sélectionner…</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 min-h-12 px-3 bg-app-nested rounded-field cursor-pointer text-caption text-app-text">
                <input
                  type="checkbox"
                  checked={form.hdr}
                  onChange={(e) => handleChange('hdr', e.currentTarget.checked)}
                  className="w-4 h-4 accent-app-action"
                />
                Titulaire de l&apos;HDR
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Input
              id="req-matricule"
              label="Matricule"
              required
              value={form.matricule}
              onChange={(e) => handleChange('matricule', e.currentTarget.value)}
              placeholder="2026-DOC-001"
            />
            <Input
              id="req-dob"
              label="Date de naissance"
              type="date"
              required
              value={form.date_naissance}
              onChange={(e) => handleChange('date_naissance', e.currentTarget.value)}
            />
          </div>

          <Input
            id="req-etab"
            label="Établissement"
            required
            value={form.etablissement}
            onChange={(e) => handleChange('etablissement', e.currentTarget.value)}
          />

          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Input
              id="req-dept"
              label="Département"
              required
              value={form.departement}
              onChange={(e) => handleChange('departement', e.currentTarget.value)}
            />
            <Input
              id="req-labo"
              label="Laboratoire (optionnel)"
              value={form.laboratoire}
              onChange={(e) => handleChange('laboratoire', e.currentTarget.value)}
              placeholder="LIMED"
            />
          </div>

          <Input
            id="req-tel"
            label="Téléphone (optionnel)"
            type="tel"
            value={form.telephone}
            onChange={(e) => handleChange('telephone', e.currentTarget.value)}
            placeholder="0550 00 00 00"
          />

          <div className="flex flex-col gap-2 w-full">
            <label htmlFor="req-motif" className="text-label text-app-text">
              Précision / justificatif (optionnel)
            </label>
            <textarea
              id="req-motif"
              rows={2}
              value={form.motif}
              onChange={(e) => handleChange('motif', e.currentTarget.value)}
              placeholder="Ex : Doctorant 2e année, sujet encadré par…"
              className="p-3 w-full bg-app-surface rounded-field border border-app-border text-body-sm text-app-text outline-none focus:border-app-action resize-none"
            />
          </div>

          <Button type="submit" disabled={submitting} icon={<UserPlus size={18} />}>
            {submitting ? 'Envoi en cours…' : 'Envoyer la demande'}
          </Button>
        </form>
      )}

      <Link to="/connexion" className="text-label text-app-link">
        ← Retour à la connexion
      </Link>
    </AuthLayout>
  );
}
