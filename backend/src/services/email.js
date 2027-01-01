const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normaliserDestinataires(to) {
    const liste = Array.isArray(to) ? to : [to];
    const propres = liste
        .map((email) => String(email || '').trim().toLowerCase())
        .filter(Boolean);

    if (propres.length === 0) {
        throw new Error("Au moins un destinataire e-mail ('to') est requis.");
    }
    for (const email of propres) {
        if (!EMAIL_REGEX.test(email)) {
            throw new Error(`Adresse e-mail invalide : "${email}".`);
        }
    }
    return propres;
}

/**
 * Détermine le fournisseur e-mail actif selon les variables d'environnement.
 * - EMAIL_PROVIDER='mock' -> force le mode simulation (console)
 * - EMAIL_PROVIDER='sendio' ou SENDIO_API_KEY définie -> utilise l'API HTTP send.io
 * - Sinon -> mode mock (permet de développer et tester avant de choisir un fournisseur)
 */
export function getEmailProvider() {
    const force = String(process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
    if (force === 'mock') return 'mock';
    if (force === 'sendio') return 'sendio';
    // Toute autre valeur explicite (ex. ancienne valeur 'resend') est signalée à l'envoi
    if (force) return force;
    if (process.env.SENDIO_API_KEY) return 'sendio';
    return 'mock';
}

/**
 * Envoie un e-mail via le fournisseur configuré (send.io HTTP ou simulation locale).
 * Aucune dépendance npm supplémentaire requise : compatible Node 22+.
 */
export async function envoyerEmail(
    { to, subject, html = '', text = '', from = null, replyTo = null, attachments = [] },
    options = {}
) {
    const destinataires = normaliserDestinataires(to);
    const sujet = String(subject || '').trim();
    if (!sujet) {
        throw new Error("L'objet de l'e-mail ('subject') est requis.");
    }
    if (!html && !text) {
        throw new Error(
            "Le contenu de l'e-mail ('html' ou 'text') est requis."
        );
    }

    const expediteur =
        from ||
        process.env.EMAIL_FROM ||
        'Soutenances Doctorat <no-reply@univ-demo.dz>';
    const provider = options.provider || getEmailProvider();

    if (provider === 'mock') {
        const messageId = `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        console.info(
            `[EMAIL MOCK] id=${messageId} | to=${destinataires.join(',')} | subject="${sujet}"`
        );
        return {
            ok: true,
            provider: 'mock',
            messageId,
            to: destinataires,
        };
    }

    if (provider === 'sendio') {
        const apiKey = options.apiKey || process.env.SENDIO_API_KEY;
        if (!apiKey) {
            throw new Error(
                'SENDIO_API_KEY manquante pour envoyer des e-mails via send.io.'
            );
        }

        const fetchFn = options.fetchImpl || globalThis.fetch;
        const payload = {
            from: expediteur,
            to: destinataires,
            subject: sujet,
            ...(html ? { html } : {}),
            ...(text ? { text } : {}),
            ...(replyTo ? { reply_to: replyTo } : {}),
            ...(attachments.length ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content })) } : {}),
        };

        const response = await fetchFn('https://api.send.io/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });

        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(
                `Échec envoi e-mail send.io (${response.status}) : ${body?.message || 'Erreur inconnue'}`
            );
        }

        return {
            ok: true,
            provider: 'sendio',
            messageId: body?.id || null,
            to: destinataires,
        };
    }

    throw new Error(`Fournisseur e-mail non supporté : "${provider}".`);
}
