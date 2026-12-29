export type BadgeStatus =
  | 'propose'
  | 'valide'
  | 'convoque'
  | 'soutenu'
  | 'clos'
  | 'admis'
  | 'corrections'
  | 'ajourne';

export function mapTheseStatus(statut: string | null | undefined): {
  status: BadgeStatus;
  label: string;
} {
  switch (String(statut || '').toUpperCase()) {
    case 'PROPOSE':
      return { status: 'propose', label: 'Proposé' };
    case 'VALIDE':
      return { status: 'valide', label: 'Jury validé' };
    case 'CONVOQUE':
      return { status: 'convoque', label: 'Convoqué' };
    case 'SOUTENU':
      return { status: 'soutenu', label: 'Soutenu' };
    case 'CLOS':
      return { status: 'clos', label: 'Clos' };
    case 'REJETE':
      return { status: 'ajourne', label: 'Jury à réviser' };
    default:
      return { status: 'propose', label: statut || 'En cours' };
  }
}

export function mapDecisionStatus(decision: string | null | undefined): {
  status: BadgeStatus;
  label: string;
} {
  switch (String(decision || '').toUpperCase()) {
    case 'ADMIS':
      return { status: 'admis', label: 'Admis' };
    case 'ADMIS_AVEC_CORRECTIONS':
      return { status: 'corrections', label: 'Corrections requises' };
    case 'AJOURNE':
      return { status: 'ajourne', label: 'Ajourné' };
    default:
      return { status: 'propose', label: 'En attente' };
  }
}

export function formatDateFr(value: string | null | undefined): string {
  if (!value) return '—';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00`
    : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatDateTimeFr(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatHeure(value: string | null | undefined): string {
  if (!value) return '—';
  return String(value).slice(0, 5);
}

export function formatBytes(octets: number | null | undefined): string {
  if (!octets || octets <= 0) return '—';
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(1)} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(2)} Mo`;
}

export function formatRelativeDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return "À l'instant";
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Il y a ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  return `Il y a ${diffD} j`;
}

export function formatEmbargoLabel(embargo: string | null | undefined, dateFin?: string | null): string {
  switch (String(embargo || 'aucun').toLowerCase()) {
    case '1an':
      return dateFin ? `1 an d'embargo (jusqu'au ${formatDateFr(dateFin)})` : "1 an d'embargo";
    case '2ans':
      return dateFin ? `2 ans d'embargo (jusqu'au ${formatDateFr(dateFin)})` : "2 ans d'embargo";
    default:
      return 'Aucun embargo (Diffusion ouverte)';
  }
}

export function openSignedUrl(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
