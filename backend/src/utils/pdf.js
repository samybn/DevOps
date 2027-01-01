import crypto from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import { createHttpError } from './httpError.js';

export const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024; // 50 Mo
export const EMBARGOS_VALIDES = Object.freeze(['aucun', '1an', '2ans']);

export function calculerSha256(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function calculerDateFinEmbargo(embargo, fromDate = new Date()) {
    const clean = String(embargo || 'aucun').trim().toLowerCase();
    if (clean === 'aucun') return null;

    const target = new Date(
        Date.UTC(
            fromDate.getUTCFullYear(),
            fromDate.getUTCMonth(),
            fromDate.getUTCDate()
        )
    );

    if (clean === '1an') {
        target.setUTCFullYear(target.getUTCFullYear() + 1);
    } else if (clean === '2ans') {
        target.setUTCFullYear(target.getUTCFullYear() + 2);
    } else {
        throw createHttpError(
            400,
            `Option d'embargo invalide : "${embargo}". Valeurs autorisées : ${EMBARGOS_VALIDES.join(', ')}.`
        );
    }

    return target.toISOString().slice(0, 10);
}

/**
 * Contrôle réel d'un manuscrit PDF :
 * - taille non nulle et <= 50 Mo
 * - MIME application/pdf
 * - signature magique %PDF-
 * - fichier non chiffré / non protégé par mot de passe et non corrompu
 * - comptage des pages + empreinte SHA-256
 */
export async function analyserPdf(buffer, mimeType) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw createHttpError(400, 'Aucun fichier PDF valide reçu.');
    }

    if (buffer.length > MAX_PDF_SIZE_BYTES) {
        throw createHttpError(
            413,
            'Le fichier PDF dépasse la taille maximale autorisée (50 Mo).'
        );
    }

    const cleanMime = String(mimeType || '').trim().toLowerCase();
    if (cleanMime !== 'application/pdf') {
        throw createHttpError(
            400,
            'Format invalide : seul le format PDF (application/pdf) est accepté.'
        );
    }

    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
        throw createHttpError(
            400,
            'Le contenu du fichier ne correspond pas à un document PDF authentique.'
        );
    }

    let nbPages = 0;
    try {
        const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
        nbPages = pdfDoc.getPageCount();
    } catch (err) {
        const msg = String(err?.message || '').toLowerCase();
        if (msg.includes('encrypt') || msg.includes('password')) {
            throw createHttpError(
                400,
                'Le fichier PDF est verrouillé ou protégé par mot de passe. Veuillez déposer une version non protégée.'
            );
        }
        throw createHttpError(
            400,
            'Le fichier PDF est corrompu ou illisible. Veuillez vérifier votre document.'
        );
    }

    if (nbPages < 1) {
        throw createHttpError(
            400,
            'Le document PDF ne contient aucune page.'
        );
    }

    return {
        nbPages,
        sha256: calculerSha256(buffer),
        tailleOctets: buffer.length,
    };
}

/**
 * Nettoie une chaîne pour rester compatible avec l'encodage WinAnsi des polices standard pdf-lib.
 */
function toPdfSafeText(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\u2026/g, '...')
        .replace(/\u00A0/g, ' ')
        .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ');
}

function wrapText(text, font, fontSize, maxWidth) {
    const words = toPdfSafeText(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';

    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
            current = candidate;
        } else {
            if (current) lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(current);
    return lines;
}

/**
 * Génère un PDF d'attestation provisoire de succès avec QR code de vérification intégré.
 */
export async function genererAttestationPdf({
    attestation,
    these,
    doctorant,
    soutenance,
    verificationUrl,
}) {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
    const { width, height } = page.getSize();

    const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
    const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
    const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const dark = rgb(0.11, 0.11, 0.12);
    const muted = rgb(0.42, 0.42, 0.45);
    const accent = rgb(0, 0.44, 0.89);
    const border = rgb(0.84, 0.84, 0.86);

    // Cadre institutionnel
    page.drawRectangle({
        x: 34,
        y: 34,
        width: width - 68,
        height: height - 68,
        borderColor: border,
        borderWidth: 1.5,
    });
    page.drawRectangle({
        x: 42,
        y: 42,
        width: width - 84,
        height: height - 84,
        borderColor: accent,
        borderWidth: 0.6,
    });

    const drawCentered = (text, y, font, size, color = dark) => {
        const safe = toPdfSafeText(text);
        const w = font.widthOfTextAtSize(safe, size);
        page.drawText(safe, {
            x: (width - w) / 2,
            y,
            size,
            font,
            color,
        });
    };

    let y = height - 92;
    drawCentered('République Algérienne Démocratique et Populaire', y, serifBold, 13);
    y -= 18;
    drawCentered(
        "Ministère de l'Enseignement Supérieur et de la Recherche Scientifique",
        y,
        sans,
        9.5,
        muted
    );
    y -= 18;
    drawCentered(
        doctorant?.etablissement || 'Université Abderrahmane Mira - Béjaïa',
        y,
        sansBold,
        10.5
    );

    y -= 26;
    page.drawLine({
        start: { x: 80, y },
        end: { x: width - 80, y },
        thickness: 0.8,
        color: border,
    });

    y -= 42;
    drawCentered('ATTESTATION PROVISOIRE DE SUCCÈS', y, sansBold, 10, accent);
    y -= 30;
    drawCentered(
        `Grade de Docteur (${these?.regime || 'Doctorat'})`,
        y,
        serifBold,
        22
    );

    y -= 42;
    drawCentered('Il est attesté que le/la candidat(e) :', y, serif, 12, muted);
    y -= 32;
    drawCentered(
        `${doctorant?.prenom || ''} ${doctorant?.nom || ''}`.trim() || '—',
        y,
        serifBold,
        20
    );
    y -= 20;
    drawCentered(
        `Né(e) le : ${doctorant?.date_naissance || '—'}  |  Matricule : ${doctorant?.matricule || '—'}`,
        y,
        sans,
        10,
        muted
    );

    y -= 42;
    const bodyText = `a soutenu avec succès sa thèse de Doctorat le ${soutenance?.date_soutenance || '—'} dans la spécialité ${these?.specialite || '—'} (${these?.laboratoire || '—'}), intitulée :`;
    for (const line of wrapText(bodyText, serif, 12, width - 140)) {
        drawCentered(line, y, serif, 12, dark);
        y -= 18;
    }

    y -= 8;
    for (const line of wrapText(`« ${these?.titre || '—'} »`, serifBold, 12.5, width - 130)) {
        drawCentered(line, y, serifBold, 12.5, dark);
        y -= 18;
    }

    y -= 26;
    drawCentered('MENTION DÉCERNÉE', y, sansBold, 8.5, muted);
    y -= 26;
    page.drawRectangle({
        x: 110,
        y: y - 10,
        width: width - 220,
        height: 36,
        color: rgb(0.94, 0.96, 0.99),
        borderColor: accent,
        borderWidth: 0.7,
    });
    drawCentered(
        soutenance?.mention || 'Admis',
        y + 3,
        serifBold,
        15,
        dark
    );

    y -= 52;
    page.drawText(
        toPdfSafeText(`N° d'attestation : ${attestation.numero_attestation}`),
        { x: 76, y, size: 10, font: sansBold, color: dark }
    );
    y -= 16;
    page.drawText(
        toPdfSafeText(`Date de délivrance : ${attestation.date_delivrance}`),
        { x: 76, y, size: 10, font: sans, color: muted }
    );
    y -= 16;
    page.drawText(
        toPdfSafeText(`Statut du document : ${attestation.statut}`),
        { x: 76, y, size: 10, font: sans, color: muted }
    );

    // QR code réel de vérification
    const qrBuffer = await QRCode.toBuffer(verificationUrl, {
        type: 'png',
        width: 160,
        margin: 1,
        errorCorrectionLevel: 'M',
    });
    const qrImage = await pdfDoc.embedPng(qrBuffer);
    const qrSize = 96;
    const qrX = width - 76 - qrSize;
    const qrY = 84;

    page.drawImage(qrImage, {
        x: qrX,
        y: qrY,
        width: qrSize,
        height: qrSize,
    });

    page.drawText(toPdfSafeText('Code de vérification numérique :'), {
        x: 76,
        y: qrY + 52,
        size: 9,
        font: sans,
        color: muted,
    });
    page.drawText(toPdfSafeText(attestation.code_verification), {
        x: 76,
        y: qrY + 34,
        size: 11,
        font: sansBold,
        color: dark,
    });
    page.drawText(
        toPdfSafeText('Scannez le QR code pour vérifier l’authenticité en ligne.'),
        { x: 76, y: qrY + 14, size: 8.5, font: sans, color: muted }
    );

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
}

/**
 * Génère un PDF officiel de convocation à une soutenance de thèse (avec accents français).
 */
export async function genererConvocationPdf({ soutenance, convocation }) {
    const these = soutenance?.these || {};
    const doctorant = these.doctorant || {};
    const salle = soutenance?.salle || null;

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
    const { width, height } = page.getSize();

    const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
    const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
    const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const dark = rgb(0.11, 0.11, 0.12);
    const muted = rgb(0.42, 0.42, 0.45);
    const accent = rgb(0, 0.44, 0.89);
    const border = rgb(0.84, 0.84, 0.86);

    // Cadre institutionnel
    page.drawRectangle({
        x: 36,
        y: 36,
        width: width - 72,
        height: height - 72,
        borderColor: border,
        borderWidth: 1.2,
    });
    page.drawRectangle({
        x: 42,
        y: 42,
        width: width - 84,
        height: height - 84,
        borderColor: accent,
        borderWidth: 0.6,
    });

    const drawCentered = (text, y, font, size, color = dark) => {
        const safe = toPdfSafeText(text);
        const w = font.widthOfTextAtSize(safe, size);
        page.drawText(safe, {
            x: (width - w) / 2,
            y,
            size,
            font,
            color,
        });
    };

    let y = height - 92;
    drawCentered('République Algérienne Démocratique et Populaire', y, serifBold, 13);
    y -= 18;
    drawCentered(
        "Ministère de l'Enseignement Supérieur et de la Recherche Scientifique",
        y,
        sans,
        9.5,
        muted
    );
    y -= 28;
    page.drawLine({
        start: { x: 80, y },
        end: { x: width - 80, y },
        thickness: 0.8,
        color: border,
    });

    y -= 42;
    drawCentered('CONVOCATION À UNE SOUTENANCE DE THÈSE', y, sansBold, 11, accent);
    y -= 22;
    drawCentered(
        `Dossier n° ${these.numero_dossier || '—'}`,
        y,
        sans,
        10,
        muted
    );

    y -= 44;
    const xLabel = 76;
    const drawField = (label, value, { multiline = false } = {}) => {
        page.drawText(toPdfSafeText(`${label} :`), {
            x: xLabel,
            y,
            size: 10.5,
            font: sansBold,
            color: muted,
        });
        const maxWidth = width - xLabel - 210;
        if (multiline) {
            const lines = wrapText(value || '—', serif, 11.5, maxWidth);
            for (const line of lines) {
                page.drawText(line, { x: xLabel + 130, y, size: 11.5, font: serif, color: dark });
                y -= 16;
            }
            y -= 6;
        } else {
            page.drawText(toPdfSafeText(value || '—'), {
                x: xLabel + 130,
                y,
                size: 11,
                font: serif,
                color: dark,
            });
            y -= 22;
        }
    };

    drawField('Destinataire', convocation?.destinataire_nom || '—');
    drawField('Qualité', convocation?.role_destinataire || '—');
    drawField(
        'Doctorant(e)',
        `${doctorant.prenom || ''} ${doctorant.nom || ''}`.trim() || '—'
    );
    drawField('Sujet de thèse', `« ${these.titre || '—'} »`, { multiline: true });

    y -= 12;
    page.drawRectangle({
        x: xLabel,
        y: y - 78,
        width: width - xLabel * 2,
        height: 92,
        color: rgb(0.96, 0.97, 0.99),
        borderColor: accent,
        borderWidth: 0.7,
    });
    y -= 10;
    const salleLabel = salle
        ? `Salle ${salle.numero} - Bloc ${salle.bloc}${salle.localisation ? ` (${salle.localisation})` : ''}`
        : 'À préciser';
    page.drawText(toPdfSafeText(`Date de soutenance : ${soutenance?.date_soutenance || '—'}`), {
        x: xLabel + 18,
        y,
        size: 11,
        font: sansBold,
        color: dark,
    });
    y -= 22;
    page.drawText(toPdfSafeText(`Heure de début : ${soutenance?.heure_debut || '—'}`), {
        x: xLabel + 18,
        y,
        size: 11,
        font: sansBold,
        color: dark,
    });
    y -= 22;
    page.drawText(toPdfSafeText(`Lieu : ${salleLabel}`), {
        x: xLabel + 18,
        y,
        size: 11,
        font: sans,
        color: dark,
    });

    y -= 62;
    const corps =
        'Vous êtes cordialement prié(e) d’assister à la soutenance de thèse de doctorat selon la date, l’horaire et le lieu indiqués ci-dessus. Merci de bien vouloir vous munir de la présente convocation.';
    for (const line of wrapText(corps, serif, 11.5, width - xLabel * 2)) {
        page.drawText(line, { x: xLabel, y, size: 11.5, font: serif, color: dark });
        y -= 18;
    }

    y = 112;
    page.drawLine({
        start: { x: xLabel, y: y + 26 },
        end: { x: width - xLabel, y: y + 26 },
        thickness: 0.6,
        color: border,
    });
    page.drawText(
        toPdfSafeText(
            `Document édité le ${new Date().toISOString().slice(0, 10)} — Service de la Scolarité`
        ),
        { x: xLabel, y, size: 9, font: sans, color: muted }
    );
    page.drawText(toPdfSafeText('Cachet et signature'), {
        x: width - xLabel - 105,
        y,
        size: 9.5,
        font: sansBold,
        color: muted,
    });

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
}

/** Génération PDF minimale, sans dépendance native (utilisée par les convocations). */
function escapePdf(value) {
    return String(value ?? '')
        .normalize('NFKD')
        .replace(/[^\x20-\x7E]/g, '?')
        .replace(/[\\()]/g, '\\$&');
}

export function creerPdfTexte(titre, lignes = []) {
    const content = [
        'BT',
        '/F1 16 Tf',
        '50 790 Td',
        `(${escapePdf(titre)}) Tj`,
        '/F1 10 Tf',
    ];
    for (const ligne of lignes) {
        content.push('0 -22 Td', `(${escapePdf(ligne).slice(0, 110)}) Tj`);
    }
    content.push('ET');
    const stream = content.join('\n');
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`,
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (let i = 0; i < objects.length; i++) {
        offsets.push(Buffer.byteLength(pdf, 'ascii'));
        pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }
    const xref = Buffer.byteLength(pdf, 'ascii');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets.slice(1)) {
        pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Buffer.from(pdf, 'ascii');
}
