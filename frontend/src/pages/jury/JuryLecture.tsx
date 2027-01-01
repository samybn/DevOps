import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Lock } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert, Loading } from '@/components/ui/Feedback';
import { apiFetch } from '@/lib/api';

type Doc = {
  manuscrit: {
    nom_fichier: string;
    version: string;
    sha256: string;
    nb_pages: number;
  };
  url: string;
  expiresIn: number;
};

export function JuryLecture() {
  const { id } = useParams();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    apiFetch<Doc>(`/api/jury/${id}/manuscrit`)
      .then(setDoc)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : 'Impossible de charger le manuscrit.')
      )
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <>
      <Link
        to="/jury/theses"
        className="flex items-center gap-2 text-caption text-app-text-secondary hover:text-app-text w-fit"
      >
        <ArrowLeft size={18} />
        <span>Retour à mes thèses</span>
      </Link>

      <h1 className="font-serif text-h1 text-app-text">Lecture du manuscrit</h1>

      {loading && <Loading />}
      {error && <Alert type="error" message={error} />}

      {!loading && doc && (
        <>
          <Card className="gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <b className="text-body-sm text-app-text">
                {doc.manuscrit.nom_fichier} · {doc.manuscrit.version}
              </b>
              <a href={doc.url} target="_blank" rel="noreferrer">
                <Button size="sm" icon={<Download size={14} />}>
                  Ouvrir le PDF (lien {doc.expiresIn} s)
                </Button>
              </a>
            </div>
            <p className="text-caption text-app-text-secondary">
              {doc.manuscrit.nb_pages} pages · SHA-256 :{' '}
              <code className="break-all text-app-text">{doc.manuscrit.sha256}</code>
            </p>
            <p className="flex items-center gap-1.5 text-caption text-app-text-secondary">
              <Lock size={14} className="shrink-0" />
              L&apos;URL signée expire après {doc.expiresIn} secondes. Rechargez cette page pour en
              générer une nouvelle.
            </p>
          </Card>

          <iframe
            title="Manuscrit PDF"
            src={doc.url}
            className="w-full h-[75vh] border border-app-border rounded-card bg-app-surface"
          />
        </>
      )}
    </>
  );
}
