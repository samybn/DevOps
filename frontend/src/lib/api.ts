export type UserRole =
  | 'doctorant'
  | 'directeur'
  | 'departement'
  | 'jury'
  | 'scolarite'
  | 'admin';

export interface AuthUser {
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
  preferences: {
    notifications?: boolean;
    langue?: string;
    theme?: string;
    [key: string]: unknown;
  };
  updated_at: string | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  these_id: string | null;
  titre: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  lien: string | null;
  lu: boolean;
  created_at: string;
}

export const ROLE_HOME_PATHS: Record<UserRole, string> = {
  doctorant: '/doctorant',
  directeur: '/directeur/doctorants',
  departement: '/departement/validations',
  jury: '/jury/theses',
  scolarite: '/scolarite',
  admin: '/admin/utilisateurs',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  doctorant: 'Doctorant',
  directeur: 'Directeur de thèse',
  departement: 'Responsable de département',
  jury: 'Membre de jury',
  scolarite: 'Scolarité',
  admin: 'Administrateur',
};

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

interface ApiFetchOptions extends RequestInit {
  skipAuthRedirect?: boolean;
}

/**
 * Wrapper HTTP partagé par toute l'équipe (cookie HttpOnly + erreurs JSON homogènes).
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { skipAuthRedirect = false, headers, body, ...rest } = options;

  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;

  const mergedHeaders = new Headers(headers);
  if (!isFormData && body !== undefined && !mergedHeaders.has('Content-Type')) {
    mergedHeaders.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...rest,
    body,
    headers: mergedHeaders,
    credentials: 'include',
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    if (response.status === 401 && !skipAuthRedirect && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null) || `Erreur serveur (${response.status}).`;
    throw new ApiError(response.status, message);
  }

  return data as T;
}

export function getUserInitials(user: Pick<AuthUser, 'prenom' | 'nom'> | null): string {
  if (!user) return '?';
  const p = user.prenom?.trim()?.[0] || '';
  const n = user.nom?.trim()?.[0] || '';
  return `${p}${n}`.toUpperCase() || '?';
}

/** Télécharge un fichier protégé (cookie de session) et l'enregistre sur le poste. */
export async function apiDownload(path: string, filename: string): Promise<void> {
  const response = await fetch(path, { credentials: 'include' });
  if (!response.ok) {
    if (response.status === 401) unauthorizedHandler?.();
    const data = await response.json().catch(() => null);
    throw new ApiError(response.status, data?.error || `Erreur serveur (${response.status}).`);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
