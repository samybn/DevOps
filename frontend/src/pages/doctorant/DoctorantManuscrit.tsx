import { useCallback, useEffect, useRef, useState } from 'react';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  Download,
  Lock,
  AlertCircle,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, ApiError } from '@/lib/api';
import {
  formatBytes,
  formatDateTimeFr,
  formatEmbargoLabel,
  openSignedUrl,
} from '@/lib/doctorant';

const MAX_SIZE_BYTES = 50 * 1024 * 1024;

interface ManuscritItem {
  id: string;
  version: string;
  nom_fichier: string;
  taille_octets: number | null;
  nb_pages: number;
  sha256: string;
  embargo: 'aucun' | '1an' | '2ans';
  date_fin_embargo: string | null;
  statut: string;
  est_verrouille: boolean;
  created_at: string;
}

interface ManuscritsResponse {
  these: {
    id: string;
    numero_dossier: string;
    titre: string;
    statut: string;
  } | null;
  manuscrits: ManuscritItem[];
  depot: {
    autorise: boolean;
    mode: 'initial' | 'corrections' | null;
    raison: string | null;
  };
}

function mapManuscritBadge(statut: string): {
  status: 'propose' | 'valide' | 'clos';
  label: string;
} {
  switch (String(statut || '').toLowerCase()) {
    case 'valide':
      return { status: 'valide', label: 'Validé' };
    case 'archive':
      return { status: 'clos', label: 'Archivé' };
    default:
      return { status: 'propose', label: 'Déposé' };
  }
}

export function DoctorantManuscrit() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [data, setData] = useState<ManuscritsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedEmbargo, setSelectedEmbargo] = useState<'aucun' | '1an' | '2ans'>('aucun');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadManuscrits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ManuscritsResponse>('/api/doctorant/manuscrits');
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Impossible de charger l'historique des manuscrits."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadManuscrits();
  }, [loadManuscrits]);

  const selectFile = (file: File | null) => {
    setFeedback(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setFeedback({
        type: 'error',
        message: 'Seuls les fichiers PDF (.pdf) sont acceptés.',
      });
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setFeedback({
        type: 'error',
        message: 'Le fichier dépasse la limite maximale de 50 Mo.',
      });
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile || !data?.depot.autorise) return;
    setUploading(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('embargo', selectedEmbargo);

      const res = await apiFetch<{
        ok: boolean;
        mode: string;
        manuscrit: ManuscritItem;
      }>('/api/doctorant/manuscrits', {
        method: 'POST',
        body: formData,
      });

      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({
        type: 'success',
        message: `Version ${res.manuscrit.version} déposée (${res.manuscrit.nb_pages} pages, SHA-256 certifié).`,
      });
      await loadManuscrits();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Erreur lors du téléversement du manuscrit.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (item: ManuscritItem) => {
    setDownloadingId(item.id);
    setFeedback(null);
    try {
      const res = await apiFetch<{ url: string; expiresIn: number }>(
        `/api/doctorant/manuscrits/${item.id}/download`
      );
      openSignedUrl(res.url);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Impossible de télécharger ce manuscrit.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <Card className="p-8 items-center text-body-sm text-app-text-secondary">
        Chargement de vos manuscrits…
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
        <Button variant="outline" size="sm" onClick={loadManuscrits}>
          Réessayer
        </Button>
      </Card>
    );
  }

  const depotAutorise = data.depot.autorise;

  return (
    <>
      <div className="flex flex-col gap-3">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Dépôt des documents{data.these ? ` · ${data.these.numero_dossier}` : ''}
        </span>
        <h1 className="font-serif text-h1 text-app-text">
          {data.depot.mode === 'corrections'
            ? 'Dépôt du manuscrit corrigé'
            : 'Dépôt du manuscrit'}
        </h1>
        <p className="text-body text-app-text-secondary">
          Téléversez votre manuscrit de thèse au format PDF pour instruction et transmission aux experts.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 p-4 rounded-field text-caption ${
            feedback.type === 'success'
              ? 'bg-decision-admis-bg text-decision-admis-text'
              : 'bg-decision-ajourne-bg text-decision-ajourne-text'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={18} />
            ) : (
              <AlertCircle size={18} />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Fermer">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        <div className="col-span-2 flex flex-col gap-6 max-lg:col-span-1">
          <Card className="gap-6">
            <div className="flex items-center justify-between w-full gap-3 flex-wrap">
              <h2 className="text-title text-app-text">
                {data.depot.mode === 'corrections'
                  ? 'Déposer la version finale corrigée'
                  : 'Déposer une nouvelle version du manuscrit'}
              </h2>
              {!depotAutorise && (
                <span className="inline-flex items-center gap-1.5 text-tiny px-2.5 py-1 rounded-pill bg-peach-bg text-peach-text font-medium">
                  <Lock size={12} />
                  Dépôt verrouillé
                </span>
              )}
            </div>

            {!depotAutorise ? (
              <div className="p-4 rounded-field bg-app-nested text-body-sm text-app-text-secondary w-full">
                {data.depot.raison}
              </div>
            ) : (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  onChange={(e) => selectFile(e.currentTarget.files?.[0] || null)}
                />

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    selectFile(e.dataTransfer.files?.[0] || null);
                  }}
                  className={`w-full flex flex-col items-center justify-center gap-4 p-8 border-2 border-dashed rounded-card transition-colors cursor-pointer ${
                    isDragging
                      ? 'border-app-action bg-app-nested'
                      : 'border-app-border hover:border-app-action/50 bg-app-nested/30'
                  }`}
                >
                  <div className="flex w-14 h-14 items-center justify-center bg-app-surface rounded-full shadow-sm">
                    <UploadCloud size={28} className="text-app-action" />
                  </div>
                  <div className="flex flex-col items-center gap-1 text-center">
                    {selectedFile ? (
                      <>
                        <span className="text-label text-app-text">{selectedFile.name}</span>
                        <span className="text-caption text-status-soutenu-text">
                          {formatBytes(selectedFile.size)} · Prêt pour l&apos;envoi (cliquez pour changer)
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-label text-app-text">
                          Glissez-déposez votre fichier PDF ici, ou{' '}
                          <span className="text-app-link">parcourez votre disque</span>
                        </span>
                        <span className="text-caption text-app-text-secondary">
                          Format PDF uniquement · Taille max 50 Mo · Non protégé par mot de passe
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-4 w-full">
                  <span className="text-label text-app-text">
                    Contrôles automatiques appliqués au dépôt :
                  </span>
                  <div className="grid grid-cols-2 gap-3 text-caption text-app-text-secondary max-sm:grid-cols-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={16} className="text-status-soutenu-text shrink-0" />
                      <span>Vérification MIME et signature %PDF-</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={16} className="text-status-soutenu-text shrink-0" />
                      <span>Calcul d&apos;empreinte SHA-256 côté serveur</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={16} className="text-status-soutenu-text shrink-0" />
                      <span>Comptage automatique du nombre de pages</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={16} className="text-status-soutenu-text shrink-0" />
                      <span>Rejet des PDF chiffrés ou corrompus</span>
                    </div>
                  </div>
                </div>

                <hr className="w-full border-0 h-px bg-app-border" />

                <div className="flex flex-col gap-3 w-full">
                  <span className="text-label text-app-text">
                    Période d&apos;embargo (Confidentialité)
                  </span>
                  <p className="text-caption text-app-text-secondary">
                    Si vos travaux comportent des aspects confidentiels ou brevetables, demandez un embargo temporaire de diffusion publique.
                  </p>
                  <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
                    {[
                      { id: 'aucun' as const, label: 'Aucun embargo', sub: 'Diffusion ouverte après soutenance' },
                      { id: '1an' as const, label: '1 an d’embargo', sub: 'Accès réservé 12 mois' },
                      { id: '2ans' as const, label: '2 ans d’embargo', sub: 'Accord du conseil requis' },
                    ].map((opt) => (
                      <label
                        key={opt.id}
                        className={`flex flex-col p-3 rounded-field border cursor-pointer transition-colors ${
                          selectedEmbargo === opt.id
                            ? 'border-app-action bg-app-nested'
                            : 'border-app-border bg-app-surface hover:bg-app-nested/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-body-sm font-medium text-app-text">{opt.label}</span>
                          <input
                            type="radio"
                            name="embargo"
                            value={opt.id}
                            checked={selectedEmbargo === opt.id}
                            onChange={() => setSelectedEmbargo(opt.id)}
                            className="sr-only"
                          />
                          <span
                            className={`w-3.5 h-3.5 rounded-full border ${
                              selectedEmbargo === opt.id
                                ? 'border-app-action bg-app-action'
                                : 'border-app-border'
                            }`}
                          />
                        </div>
                        <span className="text-tiny text-app-text-secondary mt-1">{opt.sub}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <Button
                  type="button"
                  disabled={!selectedFile || uploading}
                  onClick={handleUpload}
                  className="self-end"
                >
                  {uploading ? 'Téléversement et vérification…' : 'Confirmer et téléverser le document'}
                </Button>
              </>
            )}
          </Card>

          <Card className="gap-5">
            <h2 className="text-title text-app-text">
              Historique des versions déposées ({data.manuscrits.length})
            </h2>

            {data.manuscrits.length === 0 ? (
              <p className="text-body-sm text-app-text-secondary py-4">
                Aucun manuscrit déposé pour le moment.
              </p>
            ) : (
              <div className="flex flex-col gap-4 w-full divide-y divide-app-border">
                {data.manuscrits.map((item, idx) => {
                  const badge = mapManuscritBadge(item.statut);
                  return (
                    <div key={item.id} className="flex flex-col gap-3 pt-4 first:pt-0">
                      <div className="flex items-start justify-between gap-4 max-sm:flex-col">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="flex w-10 h-10 items-center justify-center bg-app-nested rounded-field shrink-0">
                            <FileText size={20} className="text-app-text" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-label text-app-text break-all">
                                {item.nom_fichier}
                              </span>
                              <span className="text-badge px-2 py-0.5 rounded-pill bg-app-nested text-app-text">
                                {item.version}{idx === 0 ? ' (Actuelle)' : ''}
                              </span>
                            </div>
                            <span className="text-caption text-app-text-secondary">
                              {formatBytes(item.taille_octets)} · {item.nb_pages} pages · Déposé le{' '}
                              {formatDateTimeFr(item.created_at)}
                            </span>
                            <span className="text-tiny text-app-text-secondary mt-0.5">
                              {formatEmbargoLabel(item.embargo, item.date_fin_embargo)}
                            </span>
                          </div>
                        </div>
                        <StatusBadge status={badge.status} label={badge.label} />
                      </div>

                      <div className="flex items-center justify-between gap-3 text-caption bg-app-nested/60 p-3 rounded-field max-sm:flex-col max-sm:items-start">
                        <span className="font-mono text-tiny text-app-text-secondary truncate max-w-full">
                          SHA-256 : {item.sha256}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={downloadingId === item.id}
                          onClick={() => handleDownload(item)}
                          icon={<Download size={14} />}
                        >
                          {downloadingId === item.id
                            ? 'Génération…'
                            : 'Télécharger (Lien 60s)'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="gap-3">
            <div className="flex items-center gap-2 text-label text-app-text">
              <Lock size={18} className="text-app-action" />
              <span>Stockage sécurisé</span>
            </div>
            <p className="text-caption text-app-text-secondary leading-relaxed">
              Tous les manuscrits sont stockés dans un compartiment privé. L&apos;accès est strictement contrôlé via des URL signées temporaires valables 60 secondes.
            </p>
          </Card>

          <Card peach className="gap-3">
            <span className="text-caption font-semibold tracking-wide uppercase text-peach-text">
              Note importante
            </span>
            <p className="text-body-sm text-peach-text">
              Une fois le jury convoqué, le dépôt est verrouillé automatiquement sauf si le jury prononce une admission avec corrections requises.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
