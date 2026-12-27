import { useCallback, useEffect, useState } from 'react';
import {
  UserCog,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  KeyRound,
  Link2,
  Copy,
  Check,
  AlertCircle,
  X,
  Pencil,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { apiFetch, ApiError, ROLE_LABELS, type UserRole } from '@/lib/api';

interface AdminUser {
  id: string;
  email: string;
  nom: string;
  prenom: string;
  role: UserRole;
  grade: string | null;
  hdr: boolean;
  etablissement: string;
  departement: string;
  laboratoire: string | null;
  matricule: string;
  date_naissance: string;
  telephone: string | null;
  actif: boolean;
  hasPassword: boolean;
  demandeEnAttente: boolean;
  demande: {
    statut?: string;
    date?: string;
    motif?: string;
  } | null;
  statutCompte: 'en_attente' | 'actif' | 'non_active' | 'inactif';
}

interface Stats {
  total: number;
  enAttente: number;
  actifs: number;
  nonActives: number;
  inactifs: number;
}

const ROLES: UserRole[] = [
  'doctorant',
  'directeur',
  'departement',
  'jury',
  'scolarite',
  'admin',
];

const GRADES = ['Professeur', 'MCA', 'MCB', 'Docteur', 'Autre'];

const STATUT_BADGES: Record<
  AdminUser['statutCompte'],
  { label: string; cls: string }
> = {
  en_attente: {
    label: 'Demande en attente',
    cls: 'bg-peach-bg text-peach-text',
  },
  actif: {
    label: 'Actif',
    cls: 'bg-status-soutenu-bg text-status-soutenu-text',
  },
  non_active: {
    label: 'Non activé',
    cls: 'bg-status-valide-bg text-status-valide-text',
  },
  inactif: {
    label: 'Désactivé',
    cls: 'bg-app-nested text-app-text-secondary',
  },
};

export function AdminUtilisateurs() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    enAttente: 0,
    actifs: 0,
    nonActives: 0,
    inactifs: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'en_attente' | 'non_active' | 'actif' | 'inactif'>('all');
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
    activationUrl?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Modales
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [approveTarget, setApproveTarget] = useState<AdminUser | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminUser | null>(null);
  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [pwdTarget, setPwdTarget] = useState<AdminUser | null>(null);

  const [createForm, setCreateForm] = useState({
    prenom: '',
    nom: '',
    email: '',
    role: 'doctorant' as UserRole,
    grade: '',
    hdr: false,
    etablissement: 'Université Abderrahmane Mira',
    departement: 'Informatique',
    laboratoire: '',
    matricule: '',
    date_naissance: '1999-01-01',
    telephone: '',
    modeAcces: 'password' as 'password' | 'activation',
    password: '',
  });
  const [approveMode, setApproveMode] = useState<'password' | 'activation'>('password');
  const [approvePassword, setApprovePassword] = useState('');
  const [rejectMotif, setRejectMotif] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [editForm, setEditForm] = useState({
    role: 'doctorant' as UserRole,
    grade: '',
    hdr: false,
    etablissement: '',
    departement: '',
    laboratoire: '',
    telephone: '',
    actif: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (tab !== 'all') params.set('statut', tab);
      if (search.trim()) params.set('q', search.trim());
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiFetch<{ utilisateurs: AdminUser[]; stats: Stats }>(
        `/api/admin/utilisateurs${query}`
      );
      setUsers(data.utilisateurs);
      setStats(data.stats);
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Impossible de charger les utilisateurs.',
      });
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    const timer = setTimeout(loadUsers, 200);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencieux
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const data = await apiFetch<{
        ok: boolean;
        utilisateur: AdminUser;
        activation?: { activationUrl?: string; expiresIn: string; provider: string };
      }>('/api/admin/utilisateurs', {
        method: 'POST',
        body: JSON.stringify({
          ...createForm,
          grade: createForm.grade || null,
          laboratoire: createForm.laboratoire || null,
          telephone: createForm.telephone || null,
        }),
      });
      setShowCreateModal(false);
      setCreateForm((prev) => ({ ...prev, prenom: '', nom: '', email: '', matricule: '', password: '' }));
      setBanner({
        type: 'success',
        message:
          createForm.modeAcces === 'activation'
            ? `Compte créé pour ${data.utilisateur.email}. Lien d'activation 48 h généré.`
            : `Compte créé pour ${data.utilisateur.email}. L'utilisateur peut se connecter immédiatement.`,
        activationUrl: data.activation?.activationUrl,
      });
      await loadUsers();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : 'Erreur lors de la création.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setModalError(null);
    setSubmitting(true);
    try {
      const data = await apiFetch<{
        ok: boolean;
        utilisateur: AdminUser;
        activation?: { activationUrl?: string };
      }>(`/api/admin/utilisateurs/${approveTarget.id}/approuver`, {
        method: 'POST',
        body: JSON.stringify({
          modeAcces: approveMode,
          ...(approveMode === 'password' ? { password: approvePassword } : {}),
        }),
      });
      setApproveTarget(null);
      setApprovePassword('');
      setBanner({
        type: 'success',
        message:
          approveMode === 'activation'
            ? `Demande de ${data.utilisateur.prenom} ${data.utilisateur.nom} approuvée. Lien d'activation 48 h prêt.`
            : `Demande de ${data.utilisateur.prenom} ${data.utilisateur.nom} approuvée avec mot de passe défini.`,
        activationUrl: data.activation?.activationUrl,
      });
      await loadUsers();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Erreur lors de l'approbation."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setModalError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/utilisateurs/${rejectTarget.id}/refuser`, {
        method: 'DELETE',
        body: JSON.stringify({ motif: rejectMotif.trim() || null }),
      });
      setBanner({
        type: 'success',
        message: `Demande de ${rejectTarget.prenom} ${rejectTarget.nom} refusée et supprimée.`,
      });
      setRejectTarget(null);
      setRejectMotif('');
      await loadUsers();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : 'Erreur lors du refus.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (u: AdminUser) => {
    setModalError(null);
    setEditTarget(u);
    setEditForm({
      role: u.role,
      grade: u.grade || '',
      hdr: u.hdr,
      etablissement: u.etablissement,
      departement: u.departement,
      laboratoire: u.laboratoire || '',
      telephone: u.telephone || '',
      actif: u.actif,
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setModalError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/utilisateurs/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...editForm,
          grade: editForm.grade || null,
          laboratoire: editForm.laboratoire || null,
          telephone: editForm.telephone || null,
        }),
      });
      setBanner({
        type: 'success',
        message: `Profil de ${editTarget.prenom} ${editTarget.nom} mis à jour.`,
      });
      setEditTarget(null);
      await loadUsers();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwdTarget) return;
    setModalError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/utilisateurs/${pwdTarget.id}/set-password`, {
        method: 'POST',
        body: JSON.stringify({ password: newPasswordInput }),
      });
      setBanner({
        type: 'success',
        message: `Mot de passe défini pour ${pwdTarget.email}. L'utilisateur peut maintenant se connecter.`,
      });
      setPwdTarget(null);
      setNewPasswordInput('');
      await loadUsers();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : 'Erreur lors du changement.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendActivationLink = async (u: AdminUser) => {
    setBanner(null);
    try {
      const data = await apiFetch<{
        ok: boolean;
        activationUrl?: string;
        expiresIn: string;
        provider: string;
      }>(`/api/admin/utilisateurs/${u.id}/activation-link`, { method: 'POST' });
      setBanner({
        type: 'success',
        message: `Lien d'activation (${data.expiresIn}) généré pour ${u.email}.`,
        activationUrl: data.activationUrl,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : "Impossible de générer le lien d'activation.",
      });
    }
  };

  return (
    <>
      <div className="flex items-start justify-between w-full max-sm:flex-col max-sm:gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Administration du portail
          </span>
          <h1 className="font-serif text-h1 text-app-text">Comptes et droits d&apos;accès</h1>
          <p className="text-body text-app-text-secondary">
            Validez les demandes de comptes, créez les accès institutionnels et gérez les rôles.
          </p>
        </div>

        <Button
          variant="primary"
          icon={<Plus size={16} />}
          onClick={() => {
            setModalError(null);
            setShowCreateModal(true);
          }}
        >
          Créer un compte
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
        {[
          { label: 'Total comptes', value: stats.total },
          { label: 'Demandes en attente', value: stats.enAttente },
          { label: 'Non activés (sans mdp)', value: stats.nonActives },
          { label: 'Actifs prêts', value: stats.actifs },
        ].map((s) => (
          <Card key={s.label} className="p-5 gap-1">
            <span className="text-caption text-app-text-secondary">{s.label}</span>
            <span className="font-serif text-display text-app-text leading-none">{s.value}</span>
          </Card>
        ))}
      </div>

      {banner && (
        <div
          role="status"
          className={`flex flex-col gap-2 p-4 rounded-field text-caption ${
            banner.type === 'success'
              ? 'bg-decision-admis-bg text-decision-admis-text'
              : 'bg-decision-ajourne-bg text-decision-ajourne-text'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {banner.type === 'success' ? (
                <CheckCircle2 size={18} />
              ) : (
                <AlertCircle size={18} />
              )}
              <span>{banner.message}</span>
            </div>
            <button type="button" onClick={() => setBanner(null)} aria-label="Fermer">
              <X size={16} />
            </button>
          </div>
          {banner.activationUrl && (
            <div className="flex items-center gap-2 p-2.5 bg-app-surface rounded-field border border-app-border text-app-text">
              <Link2 size={16} className="shrink-0 text-app-action" />
              <span className="font-mono text-tiny truncate flex-1">{banner.activationUrl}</span>
              <Button
                variant="outline"
                size="sm"
                icon={copied ? <Check size={14} /> : <Copy size={14} />}
                onClick={() => handleCopy(banner.activationUrl!)}
              >
                {copied ? 'Copié' : 'Copier le lien'}
              </Button>
            </div>
          )}
        </div>
      )}

      <Card className="gap-5">
        <div className="flex items-center justify-between w-full gap-4 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { id: 'all', label: `Tous (${stats.total})` },
              { id: 'en_attente', label: `Demandes (${stats.enAttente})` },
              { id: 'non_active', label: `Non activés (${stats.nonActives})` },
              { id: 'actif', label: `Actifs (${stats.actifs})` },
              { id: 'inactif', label: `Inactifs (${stats.inactifs})` },
            ].map((item) => (
              <Button
                key={item.id}
                variant={tab === item.id ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setTab(item.id as typeof tab)}
              >
                {item.label}
              </Button>
            ))}
          </div>

          <div className="flex items-center gap-2 p-2 bg-app-nested rounded-field">
            <Search size={16} className="text-app-text-secondary" />
            <input
              type="search"
              placeholder="Rechercher par nom, email, rôle…"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              className="bg-transparent outline-none text-caption text-app-text placeholder:text-app-text-secondary w-60"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-body-sm text-app-text-secondary">
            Chargement des comptes…
          </div>
        ) : users.length === 0 ? (
          <div className="py-8 text-center text-body-sm text-app-text-secondary flex flex-col items-center gap-2">
            <UserCog size={28} className="opacity-40" />
            <span>Aucun compte trouvé pour ce filtre.</span>
          </div>
        ) : (
          <div className="flex flex-col w-full divide-y divide-app-border text-body-sm">
            {users.map((u) => {
              const badge = STATUT_BADGES[u.statutCompte];
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0 gap-4 max-lg:flex-col max-lg:items-start"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-app-text">
                        {u.prenom} {u.nom}
                      </span>
                      {u.grade && (
                        <span className="text-tiny px-2 py-0.5 rounded-pill bg-app-nested text-app-text-secondary">
                          {u.grade}{u.hdr ? ' (HDR)' : ''}
                        </span>
                      )}
                      <span className="text-tiny px-2 py-0.5 rounded-pill bg-status-valide-bg text-status-valide-text font-medium">
                        {ROLE_LABELS[u.role]}
                      </span>
                      <span className={`text-tiny px-2 py-0.5 rounded-pill font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <span className="text-caption text-app-text-secondary">
                      {u.email} · {u.matricule} · {u.etablissement}
                    </span>
                    {u.demandeEnAttente && u.demande?.motif && (
                      <span className="text-tiny text-peach-text">
                        Motif : {u.demande.motif}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {u.demandeEnAttente ? (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<CheckCircle2 size={14} />}
                          onClick={() => {
                            setModalError(null);
                            setApproveMode('password');
                            setApprovePassword('');
                            setApproveTarget(u);
                          }}
                        >
                          Approuver
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<XCircle size={14} />}
                          onClick={() => {
                            setModalError(null);
                            setRejectMotif('');
                            setRejectTarget(u);
                          }}
                        >
                          Refuser
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<KeyRound size={14} />}
                          onClick={() => {
                            setModalError(null);
                            setNewPasswordInput('');
                            setPwdTarget(u);
                          }}
                        >
                          Mot de passe
                        </Button>
                        {u.actif && (
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Link2 size={14} />}
                            onClick={() => handleSendActivationLink(u)}
                          >
                            Lien 48 h
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Pencil size={14} />}
                          onClick={() => openEditModal(u)}
                        >
                          Modifier
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Modale Créer un compte */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-app-surface rounded-card border border-app-border p-6 flex flex-col gap-4 my-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-title text-app-text">Créer un compte</h2>
              <button type="button" onClick={() => setShowCreateModal(false)} aria-label="Fermer">
                <X size={20} className="text-app-text-secondary" />
              </button>
            </div>
            {modalError && (
              <div className="p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption">
                {modalError}
              </div>
            )}
            <form onSubmit={handleCreateSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  id="cu-prenom"
                  label="Prénom"
                  required
                  value={createForm.prenom}
                  onChange={(e) => setCreateForm({ ...createForm, prenom: e.currentTarget.value })}
                />
                <Input
                  id="cu-nom"
                  label="Nom"
                  required
                  value={createForm.nom}
                  onChange={(e) => setCreateForm({ ...createForm, nom: e.currentTarget.value })}
                />
              </div>
              <Input
                id="cu-email"
                label="Adresse e-mail"
                type="email"
                required
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.currentTarget.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cu-role" className="text-label text-app-text">Rôle</label>
                  <select
                    id="cu-role"
                    value={createForm.role}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, role: e.currentTarget.value as UserRole })
                    }
                    className="min-h-12 px-3 bg-app-surface rounded-field border border-app-border text-body-sm"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cu-grade" className="text-label text-app-text">Grade</label>
                  <select
                    id="cu-grade"
                    value={createForm.grade}
                    onChange={(e) => setCreateForm({ ...createForm, grade: e.currentTarget.value })}
                    className="min-h-12 px-3 bg-app-surface rounded-field border border-app-border text-body-sm"
                  >
                    <option value="">Aucun</option>
                    {GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  id="cu-mat"
                  label="Matricule"
                  required
                  value={createForm.matricule}
                  onChange={(e) => setCreateForm({ ...createForm, matricule: e.currentTarget.value })}
                />
                <Input
                  id="cu-dob"
                  label="Date de naissance"
                  type="date"
                  required
                  value={createForm.date_naissance}
                  onChange={(e) => setCreateForm({ ...createForm, date_naissance: e.currentTarget.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  id="cu-etab"
                  label="Établissement"
                  required
                  value={createForm.etablissement}
                  onChange={(e) => setCreateForm({ ...createForm, etablissement: e.currentTarget.value })}
                />
                <Input
                  id="cu-dept"
                  label="Département"
                  required
                  value={createForm.departement}
                  onChange={(e) => setCreateForm({ ...createForm, departement: e.currentTarget.value })}
                />
              </div>
              <label className="inline-flex items-center gap-2 text-caption text-app-text">
                <input
                  type="checkbox"
                  checked={createForm.hdr}
                  onChange={(e) => setCreateForm({ ...createForm, hdr: e.currentTarget.checked })}
                  className="accent-app-action"
                />
                Titulaire de l&apos;HDR
              </label>

              <div className="flex gap-2 p-1 bg-app-nested rounded-field">
                <button
                  type="button"
                  onClick={() => setCreateForm({ ...createForm, modeAcces: 'password' })}
                  className={`flex-1 py-2 rounded-field text-caption font-medium ${
                    createForm.modeAcces === 'password' ? 'bg-app-surface text-app-text' : 'text-app-text-secondary'
                  }`}
                >
                  Définir mot de passe
                </button>
                <button
                  type="button"
                  onClick={() => setCreateForm({ ...createForm, modeAcces: 'activation' })}
                  className={`flex-1 py-2 rounded-field text-caption font-medium ${
                    createForm.modeAcces === 'activation' ? 'bg-app-surface text-app-text' : 'text-app-text-secondary'
                  }`}
                >
                  Lien d&apos;activation 48 h
                </button>
              </div>

              {createForm.modeAcces === 'password' && (
                <Input
                  id="cu-password"
                  label="Mot de passe initial"
                  type="text"
                  required
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.currentTarget.value })}
                  placeholder="Min. 8 caractères (lettre + chiffre)"
                />
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Création…' : 'Créer le compte'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale Approuver une demande */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-app-surface rounded-card border border-app-border p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-title text-app-text">Approuver la demande</h2>
              <button type="button" onClick={() => setApproveTarget(null)} aria-label="Fermer">
                <X size={20} className="text-app-text-secondary" />
              </button>
            </div>
            <p className="text-caption text-app-text-secondary">
              {approveTarget.prenom} {approveTarget.nom} ({ROLE_LABELS[approveTarget.role]}) — {approveTarget.email}
            </p>
            {modalError && (
              <div className="p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption">
                {modalError}
              </div>
            )}
            <form onSubmit={handleApproveSubmit} className="flex flex-col gap-4">
              <div className="flex gap-2 p-1 bg-app-nested rounded-field">
                <button
                  type="button"
                  onClick={() => setApproveMode('password')}
                  className={`flex-1 py-2 rounded-field text-caption font-medium ${
                    approveMode === 'password' ? 'bg-app-surface text-app-text' : 'text-app-text-secondary'
                  }`}
                >
                  Définir mot de passe
                </button>
                <button
                  type="button"
                  onClick={() => setApproveMode('activation')}
                  className={`flex-1 py-2 rounded-field text-caption font-medium ${
                    approveMode === 'activation' ? 'bg-app-surface text-app-text' : 'text-app-text-secondary'
                  }`}
                >
                  Lien d&apos;activation 48 h
                </button>
              </div>
              {approveMode === 'password' ? (
                <Input
                  id="app-pwd"
                  label="Mot de passe initial à transmettre"
                  type="text"
                  required
                  value={approvePassword}
                  onChange={(e) => setApprovePassword(e.currentTarget.value)}
                  placeholder="Min. 8 caractères (lettre + chiffre)"
                />
              ) : (
                <p className="text-caption text-app-text-secondary">
                  Un lien unique valable 48 heures permettra à l&apos;utilisateur de choisir lui-même son mot de passe.
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setApproveTarget(null)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Validation…' : 'Valider et activer'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale Refuser une demande */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-app-surface rounded-card border border-app-border p-6 flex flex-col gap-4">
            <h2 className="text-title text-app-text">Refuser la demande</h2>
            <p className="text-caption text-app-text-secondary">
              La demande de {rejectTarget.prenom} {rejectTarget.nom} ({rejectTarget.email}) sera supprimée.
            </p>
            {modalError && (
              <div className="p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption">
                {modalError}
              </div>
            )}
            <form onSubmit={handleRejectSubmit} className="flex flex-col gap-4">
              <Input
                id="rej-motif"
                label="Motif (optionnel)"
                value={rejectMotif}
                onChange={(e) => setRejectMotif(e.currentTarget.value)}
                placeholder="Ex : Matricule non reconnu"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Suppression…' : 'Confirmer le refus'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale Modifier utilisateur */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-app-surface rounded-card border border-app-border p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-title text-app-text">Modifier {editTarget.prenom} {editTarget.nom}</h2>
              <button type="button" onClick={() => setEditTarget(null)} aria-label="Fermer">
                <X size={20} className="text-app-text-secondary" />
              </button>
            </div>
            {modalError && (
              <div className="p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption">
                {modalError}
              </div>
            )}
            <form onSubmit={handleEditSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ed-role" className="text-label text-app-text">Rôle</label>
                  <select
                    id="ed-role"
                    value={editForm.role}
                    onChange={(e) => setEditForm({ ...editForm, role: e.currentTarget.value as UserRole })}
                    className="min-h-12 px-3 bg-app-surface rounded-field border border-app-border text-body-sm"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ed-grade" className="text-label text-app-text">Grade</label>
                  <select
                    id="ed-grade"
                    value={editForm.grade}
                    onChange={(e) => setEditForm({ ...editForm, grade: e.currentTarget.value })}
                    className="min-h-12 px-3 bg-app-surface rounded-field border border-app-border text-body-sm"
                  >
                    <option value="">Aucun</option>
                    {GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>
              <Input
                id="ed-etab"
                label="Établissement"
                value={editForm.etablissement}
                onChange={(e) => setEditForm({ ...editForm, etablissement: e.currentTarget.value })}
              />
              <Input
                id="ed-dept"
                label="Département"
                value={editForm.departement}
                onChange={(e) => setEditForm({ ...editForm, departement: e.currentTarget.value })}
              />
              <div className="flex items-center gap-6 text-caption text-app-text">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editForm.hdr}
                    onChange={(e) => setEditForm({ ...editForm, hdr: e.currentTarget.checked })}
                    className="accent-app-action"
                  />
                  HDR
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editForm.actif}
                    onChange={(e) => setEditForm({ ...editForm, actif: e.currentTarget.checked })}
                    className="accent-app-action"
                  />
                  Compte actif
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale Définir mot de passe */}
      {pwdTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-app-surface rounded-card border border-app-border p-6 flex flex-col gap-4">
            <h2 className="text-title text-app-text">Définir le mot de passe</h2>
            <p className="text-caption text-app-text-secondary">
              {pwdTarget.prenom} {pwdTarget.nom} ({pwdTarget.email})
            </p>
            {modalError && (
              <div className="p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption">
                {modalError}
              </div>
            )}
            <form onSubmit={handleSetPasswordSubmit} className="flex flex-col gap-4">
              <Input
                id="sp-pwd"
                label="Nouveau mot de passe"
                type="text"
                required
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.currentTarget.value)}
                placeholder="Min. 8 caractères (lettre + chiffre)"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPwdTarget(null)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Enregistrement…' : 'Définir'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
