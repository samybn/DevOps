export function validate(schema, donnees) {

    const resultat = schema.safeParse(donnees)

    if (resultat.success) {
        return resultat.data
    }

    const erreur = new Error('Données invalides')
    erreur.statusCode = 400

    erreur.details = resultat.error.issues.map((issue) => ({
        champ: issue.path.join('.') || 'requête',
        message: issue.message,
    }));

    throw erreur
}