import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { useApi } from '@/hooks/useApi';
import { useAction } from '@/hooks/useAction';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/these';
import { champ, nomComplet, type Personne } from '@/lib/scolarite';

const BASE = '/api/scolarite/archives';

interface TheseACloturer {
  id: string;
  numero_dossier: string;
  titre: string;
  doctorant: Personne | null;
}

interface ArchiveItem {
  id: string;
  date_cloture: string;
  cerist_reference: string | null;
  pack_taille: string;
  these: (Omit<TheseACloturer, 'id'> & { directeur: Personne | null }) | null;
}

export function ScolariteArchives() {
  const [q, setQ] = useState('');
  const aCloturer = useApi<TheseACloturer[]>(`${BASE}/theses-a-cloturer`);
  const archives = useApi<ArchiveItem[]>(`${BASE}/recherche?q=${encodeURIComponent(q)}`);
  const action = useAction(() => {
    aCloturer.reload();
    archives.reload();
  });

  const cloturer = (theseId: string) => {
    const reference = window.prompt('Référence CERIST (facultative). La clôture est définitive.');
    if (reference === null) return;
    action.run(
      () =>
        apiFetch(`${BASE}/cloturer/${theseId}`, {
          method: 'POST',
          body: JSON.stringify({ cerist_reference: reference || null }),
        }),
      'Thèse clôturée et pack d’archive généré.'
    );
  };

  const modifierCerist = (a: ArchiveItem) => {
    const reference = window.prompt('Référence CERIST', a.cerist_reference ?? '');
    if (reference === null) return;
    action.run(
      () =>
        apiFetch(`${BASE}/${a.id}/cerist`, {
          method: 'PATCH',
          body: JSON.stringify({ cerist_reference: reference || null }),
        }),
      'Référence enregistrée.'
    );
  };

  const telecharger = (id: string) =>
    action.run(async () => {
      const { url } = await apiFetch<{ url: string }>(`${BASE}/${id}/telecharger`);
      window.location.assign(url);
    });

  return (
    <>
      <h1 className="font-serif text-h1 text-app-text">Archives numériques des thèses</h1>
      <Alert message={action.error ?? aCloturer.error ?? archives.error} />
      <Alert type="success" message={action.success} />

      <Card className="gap-3 w-full">
        <h2 className="text-title text-app-text">Dossiers à clôturer</h2>
        {aCloturer.data?.length === 0 && <p className="text-caption">Aucun dossier prêt.</p>}
        {aCloturer.data?.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 w-full">
            <span className="text-body-sm">
              {nomComplet(t.doctorant)} · {t.numero_dossier}
            </span>
            <Button size="sm" disabled={action.busy} onClick={() => cloturer(t.id)}>
              Clôturer
            </Button>
          </div>
        ))}
      </Card>

      <Card className="gap-4 w-full">
        <input
          type="search"
          aria-label="Rechercher une thèse archivée"
          placeholder="Rechercher (dossier, titre, nom, CERIST)…"
          maxLength={100}
          className={champ}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex flex-col w-full divide-y divide-app-border">
          {archives.data?.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex flex-col gap-1">
                <span className="text-label text-app-text">
                  {nomComplet(a.these?.doctorant)} · Direction : {nomComplet(a.these?.directeur)}
                </span>
                <span className="text-caption text-app-text-secondary">{a.these?.titre}</span>
                <span className="text-tiny text-app-text-secondary">
                  Clos le {formatDate(a.date_cloture)} ·{' '}
                  {(Number(a.pack_taille) / 1024 / 1024).toFixed(1)} Mo · CERIST :{' '}
                  {a.cerist_reference ?? 'non renseignée'}
                </span>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" disabled={action.busy} onClick={() => modifierCerist(a)}>
                  CERIST
                </Button>
                <Button variant="outline" size="sm" disabled={action.busy} onClick={() => telecharger(a.id)}>
                  Télécharger le pack (ZIP)
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
