// Relecture automatique des lignes de la feuille Google.
//
// La feuille est remplie à plusieurs mains, vite, souvent depuis un téléphone :
// fautes de frappe, espaces en trop, « A définir » sans accent, gras oublié sur
// les rubriques, masculin générique… Plutôt que de compter sur une relecture
// humaine à chaque ligne, le site corrige à l'affichage. La feuille n'est
// jamais réécrite : ce qu'on y a tapé reste tel quel, seul le site se relit.
//
// Trois passes, dans cet ordre :
//   1. les erreurs (orthographe connue, espaces, ponctuation, majuscules) ;
//   2. l'écriture inclusive, au point médian comme le reste du site
//      (« débutant·es », « joueur·euses », « Chacun·e ») ;
//   3. la mise en page, calquée sur les parties déjà publiées et sur la
//      gazette : rubriques en gras chacune sur sa ligne (« **Type** : … »),
//      une ligne vide entre les rubriques et le pitch, titres de jeux en
//      italique, lieux de la Guilde en gras.
//
// Tout est fait de règles prudentes : une règle qui pourrait abîmer un texte
// juste n'a rien à faire ici. Pour une faute qui revient, ajouter une ligne à
// FAUTES_CONNUES ; pour un jeu que l'italique ne reconnaît pas, à JEUX_CONNUS.

const L = '\\p{L}'
// Bornes de mot qui connaissent les accents (`\b` ne voit que l'ASCII).
const AVANT = `(?<![${L}\\d])`
const APRES = `(?![${L}\\d])`

function mot(source, drapeaux = 'gu') {
  return new RegExp(AVANT + source + APRES, drapeaux)
}

/** Remplace en gardant la majuscule initiale du mot trouvé. */
function memeCasse(trouve, remplacement) {
  const premiere = trouve.charAt(0)
  return premiere === premiere.toUpperCase() && premiere !== premiere.toLowerCase()
    ? remplacement.charAt(0).toUpperCase() + remplacement.slice(1)
    : remplacement
}

// --- 1. Erreurs -------------------------------------------------------------

// Fautes relevées dans la feuille, ou trop fréquentes pour attendre qu'elles y
// soient. [motif, correction] — le motif est insensible à la casse et la
// majuscule initiale est conservée.
const FAUTES_CONNUES = [
  ['poour', 'pour'],
  ['compagne en cours', 'campagne en cours'],
  ['première session de la compagne', 'première session de la campagne'],
  ['vous rappelez quelques', 'vous rappeler quelques'],
  ['série TV américaines', 'séries TV américaines'],
  ['pré-tirés', 'prétirés'],
  ['pré-tiré', 'prétiré'],
  ['pré tirés', 'prétirés'],
  ['pré tiré', 'prétiré'],
  ['bievenu', 'bienvenu'],
  ['bievenue', 'bienvenue'],
  ['bievenus', 'bienvenus'],
  ['personnage prétirés', 'personnages prétirés'],
  ['bienvenu à tous', 'bienvenue à tous'],
  ['scénar', 'scénario'],
  ['senario', 'scénario'],
  ['scenario', 'scénario'],
  ['scenarios', 'scénarios'],
  ['evenement', 'événement'],
  ['evènement', 'événement'],
  ['evenements', 'événements'],
  ['débutant accepté', 'débutants acceptés'],
  ['débutants accepté', 'débutants acceptés'],
  ['interessé', 'intéressé'],
  ['interessés', 'intéressés'],
  ['interessée', 'intéressée'],
  ['à partir de 18ans', 'à partir de 18 ans'],
  ['18ans', '18 ans'],
  ['jdr', 'JdR'],
  ['mj', 'MJ'],
  ['mjs', 'MJ'],
  ['pj', 'PJ'],
  ['pjs', 'PJ'],
  ['pnj', 'PNJ'],
  ['pnjs', 'PNJ'],
  ['mp', 'MP'],
  ['os mensuel', 'OS mensuel'],
  ['os mensuelle', 'OS mensuelle'],
].map(([faute, correction]) => [mot(faute.replace(/ /g, '\\s+'), 'giu'), correction])

// Fautes qui dépendent de ce qui suit : « l'accès a l'événement » prend
// l'accent, « l'accès a été ouvert » non.
const FAUTES_EN_CONTEXTE = [
  [/(accès|rendez-vous|bienvenue) a (?=l['’]|la |le |les |tou)/giu, '$1 à '],
  [/(?<![\p{L}])([Oo])ne[ -]?([Ss])hots?(?![\p{L}])/gu, '$1ne-$2hot'],
]

// Ligatures : « oeuvre » s'écrit « œuvre ». Une liste fermée : ailleurs, « oe »
// est légitime (« poète », « moelle », « coexister »).
const LIGATURES = mot(
  '(?:' +
    [
      'oeuvres?', 'oeil', 'oeufs?', 'coeurs?', 'soeurs?', 'noeuds?', 'boeufs?', 'voeux?',
      'choeurs?', 'moeurs', 'manoeuvres?', 'rancoeurs?',
    ].join('|') +
    ')',
  'giu',
)
function ligature(trouve) {
  return trouve.replace('oe', 'œ').replace('Oe', 'Œ').replace('OE', 'Œ')
}

// Majuscules accentuées oubliées en début de mot : « Evénement », « Equipe »…
const MAJUSCULES_ACCENTUEES = [
  ['Evénements?|Evènements?|Evenements?', (m) => 'É' + m.slice(1).replace(/^v[eè]nement/, 'vénement')],
  ['Episodes?|Equipes?|Epiques?|Egalement|Etape|Etapes|Ecole|Etrange|Etranges|Etre|Elu|Elue|Elus|Elues|Epreuves?|Epée|Epées', (m) => 'É' + m.slice(1)],
].map(([motif, f]) => [mot(motif, 'gu'), f])

// « A » isolé en début de phrase est toujours la préposition : « A définir ».
const A_SANS_ACCENT = new RegExp(`(^|[.!?…:]\\s+|\\n\\s*|\\*\\*)A(?=\\s+[${L}])`, 'gu')

// Abréviations après lesquelles une minuscule n'ouvre pas une phrase.
const ABREVIATIONS = /^\(?(?:etc|ex|cf|env|min|max|nb|p|vol|éd|réf|av|apr|J\.-C)\.$/i

/** Corrige une ligne de texte, sans toucher aux liens qu'elle contient. */
function corrigerErreurs(texte) {
  return horsDesLiens(texte, (morceau) => {
    let t = morceau
      // Espaces : jamais deux d'affilée, jamais en bout de ligne.
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ +\n/g, '\n')
      .replace(/\n +/g, '\n')
      // Points de suspension en un seul signe.
      .replace(/\.{3,}/g, '…')
      // Pas d'espace avant la virgule ni le point, une après la virgule.
      .replace(/ +([,.…])/g, '$1')
      .replace(new RegExp(`,(?=[${L}])`, 'gu'), ', ')
      // Espace avant la ponctuation haute (la typographie la rend insécable).
      .replace(new RegExp(`([${L})*»])([!?;:])`, 'gu'), '$1 $2')
      .replace(/([!?;:])(?=[\p{L}«])/gu, '$1 ')

    for (const [motif, correction] of FAUTES_CONNUES) {
      t = t.replace(motif, (trouve) => memeCasse(trouve, correction))
    }
    for (const [motif, correction] of FAUTES_EN_CONTEXTE) t = t.replace(motif, correction)

    t = t.replace(LIGATURES, ligature)

    for (const [motif, f] of MAJUSCULES_ACCENTUEES) t = t.replace(motif, f)
    t = t.replace(A_SANS_ACCENT, '$1À')

    // Majuscule en début de phrase, sauf après une abréviation. Pas après « … » :
    // la phrase continue souvent (« pendant la nuit… pour ne jamais revenir »).
    t = t.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (tout, avant, lettre, decalage, chaine) => {
      const precedent = chaine.slice(0, decalage + avant.trimEnd().length)
      if (avant && ABREVIATIONS.test(precedent.split(/\s/).pop())) return tout
      return avant + lettre.toUpperCase()
    })

    return t
  })
}

// Les liens (Discord, sites des jeux…) traversent la relecture intacts : une
// règle sur la ponctuation casserait « https://… ».
const LIEN = /(https?:\/\/\S+|www\.\S+)/g
function horsDesLiens(texte, transformer) {
  return String(texte)
    .split(LIEN)
    .map((morceau, i) => (i % 2 ? morceau : transformer(morceau)))
    .join('')
}

// --- 2. Écriture inclusive --------------------------------------------------

// Terminaisons féminines reconnues derrière un séparateur : « joueur.euses »,
// « débutant-e-s », « ami/es », « inscrit(e)s ».
const SUFFIXES = 'euses?|rices?|ices?|ères?|e|es|se|ses|ne|nes|le|les|te|tes|ve|ves'
// Le trait d'union sert aussi à « dis-le », « donne-les », « peut-être » : on ne
// le prend que devant les suffixes qui n'existent pas comme mots.
const SUFFIXES_TRAIT = 'euses?|rices?|ices?|e|es'

const NOTATIONS = [
  // inscrit(e)s, joueur(euse)s → inscrit·es, joueur·euses
  [new RegExp(`(\\p{Ll})\\((${SUFFIXES})\\)(s?)${APRES}`, 'gu'), '$1·$2$3'],
  // joueur.euses, débutant.e.s, ami/es → point médian
  [new RegExp(`(\\p{Ll})\\.(?=(?:${SUFFIXES})(?:[./·]s)?${APRES})`, 'gu'), '$1·'],
  // La barre sert aussi à « le/les », « sa/se » : seulement les vrais suffixes.
  [new RegExp(`(\\p{Ll})/(?=(?:${SUFFIXES_TRAIT}|nes?|ères?)(?:[/·]s)?${APRES})`, 'gu'), '$1·'],
  [new RegExp(`(\\p{Ll})-(?=(?:${SUFFIXES_TRAIT})(?:-s)?${APRES})`, 'gu'), '$1·'],
  [new RegExp(`·(${SUFFIXES})[./\\-·]s${APRES}`, 'gu'), '·$1s'],
  // « joueurs·euses » : le pluriel se porte une fois, à la fin.
  [new RegExp(`s·(euses|rices|ices|ères|es|nes|les|tes|ses)${APRES}`, 'gu'), '·$1'],
  // « joueur·se·s » → « joueur·euses », la forme du reste du site.
  [new RegExp(`eur·se(s?)${APRES}`, 'gu'), 'eur·euse$1'],
  // Majuscules : « joueur·EUSE·S » reste rare, mais le point médian se tape
  // parfois en « • » ou « ∙ ».
  [/(\p{Ll})[•∙⋅](?=\p{Ll})/gu, '$1·'],
]

// Masculins génériques → forme inclusive. Pluriels seulement : un singulier
// désigne souvent quelqu'un de précis (« le MJ, un joueur de la table »), qu'il
// serait faux de démultiplier.
const INCLUSIFS = [
  ['ouvert à tous', 'ouvert à toutes et tous'],
  ['ouverte à tous', 'ouverte à toutes et tous'],
  ['ouverts à tous', 'ouverts à toutes et tous'],
  ['bienvenue à tous', 'bienvenue à toutes et tous'],
  ['merci à tous', 'merci à toutes et tous'],
  ['pour tous', 'pour toutes et tous'],
  ['chacun', 'chacun·e'],
  ['tous les joueurs', 'toutes et tous les joueur·euses'],
  ['joueurs', 'joueur·euses'],
  ['nouveaux joueurs', 'nouveaux·elles joueur·euses'],
  ['débutants', 'débutant·es'],
  ['bienvenus', 'bienvenu·es'],
  ['participants', 'participant·es'],
  ['adhérents', 'adhérent·es'],
  ['inscrits', 'inscrit·es'],
  ['intéressés', 'intéressé·es'],
  ['initiés', 'initié·es'],
  ['habitués', 'habitué·es'],
  ['confirmés', 'confirmé·es'],
  ['expérimentés', 'expérimenté·es'],
  ['acceptés', 'accepté·es'],
  ['vétérans', 'vétéran·es'],
  ['amateurs', 'amateur·ices'],
  ['conteurs', 'conteur·ices'],
  ['animateurs', 'animateur·ices'],
  ['organisateurs', 'organisateur·ices'],
  ['connaisseurs', 'connaisseur·euses'],
  ['aventuriers', 'aventurier·es'],
  ['étudiants', 'étudiant·es'],
  ['passionnés', 'passionné·es'],
  ['explorateurs', 'explorateur·ices'],
  ['invités', 'invité·es'],
  ['comédiens', 'comédien·nes'],
  ['exposants', 'exposant·es'],
  ['amis', 'ami·es'],
]
  // Le plus long d'abord : « tous les joueurs » avant « joueurs ».
  .sort((a, b) => b[0].length - a[0].length)
  .map(([masculin, inclusif]) => [
    // Pas déjà inclusif : ni suivi d'un point médian, ni d'une autre lettre.
    // « à tous », « pour tous » : seulement en fin de groupe — « pour tous
    // les niveaux » n'a rien à gagner à devenir « pour toutes et tous… ».
    new RegExp(
      AVANT +
        masculin.replace(/ /g, '\\s+') +
        (masculin.endsWith(' tous') ? '(?=\\s*(?:[,.;:!?…)]|$))' : `(?![${L}\\d·])`),
      'giu',
    ),
    inclusif,
  ])

function rendreInclusif(texte) {
  return horsDesLiens(texte, (morceau) => {
    let t = morceau
    for (const [motif, remplacement] of NOTATIONS) t = t.replace(motif, remplacement)
    for (const [motif, inclusif] of INCLUSIFS) {
      t = t.replace(motif, (trouve) => memeCasse(trouve, inclusif))
    }
    return t
  })
}

// --- 3. Mise en page --------------------------------------------------------

// Rubriques que les MJ posent en tête de leur annonce, comme dans les parties
// déjà publiées : « **Type** : enquête / drame ».
const RUBRIQUES =
  'Type|Genre|Univers|Ambiance|Thèmes?|Difficulté|Niveau|Public|Âge|Restrictions?|' +
  'Avertissements?|Personnages|Système|Règles|Durée|Prérequis|Matériel|Inscriptions?|' +
  'Places|Lieu|Horaires?|Attention|Important|Remarque|Note|Tarif|Prix'

const ETIQUETTE = /^\*\*[^*\n]{1,32}\*\* : /

function estRubrique(ligne) {
  return ETIQUETTE.test(ligne)
}

// Lieux de la Guilde : en gras dans les descriptions, comme dans la gazette.
const LIEUX_EN_GRAS = [
  "l'Annexe de la Maison Phare",
  'Annexe de la Maison Phare',
  'Annexe Maison Phare',
  'Maison Phare',
  'Espace Baudelaire',
  'Dionysos',
  'Le Cellier',
]

// Jeux reconnus en italique même quand aucune ligne de l'agenda ne les nomme.
const JEUX_CONNUS = [
  'Vampire : La Mascarade',
  'Donjons et Dragons',
  'Donjons & Dragons',
  'Dungeons & Dragons',
  "L'Appel de Cthulhu",
  'Appel de Cthulhu',
  'Légende des Cinq Anneaux',
  'Les 6 Anneaux du Dragon',
  'Chroniques Oubliées',
  'Chroniques oubliées',
  'Pathfinder',
  'Brindlewood Bay',
  'Heresia',
  'Knight',
  'Dragonlance',
  'The Last of Us',
  'Nexora',
  'Warhammer',
  'Shadowrun',
  'Cyberpunk RED',
  'Blades in the Dark',
  'Kids on Bikes',
  'Tales from the Loop',
]

// Jeux qui ne prennent pas d'italique : ce sont des mots de tous les jours.
const PAS_UN_TITRE = new Set(['À définir', 'Divers', 'Plusieurs', 'Libre', 'Jeux de société'])

/**
 * Applique `transformer` aux seuls passages sans mise en forme : un mot déjà
 * en gras ou en italique ne se voit pas ajouter une seconde marque.
 */
function horsDesMarques(texte, transformer) {
  return texte
    .split(/(\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|https?:\/\/\S+)/g)
    .map((morceau, i) => (i % 2 ? morceau : transformer(morceau)))
    .join('')
}

function echapper(texte) {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function entourer(texte, expressions, marque) {
  const liste = [...new Set(expressions)]
    .filter((e) => e && e.length >= 3)
    .sort((a, b) => b.length - a.length)
  if (!liste.length) return texte

  const motif = new RegExp(AVANT + '(' + liste.map(echapper).join('|') + ')' + APRES, 'gu')
  return horsDesMarques(texte, (morceau) => morceau.replace(motif, `${marque}$1${marque}`))
}

function mettreEnPage(texte, jeux) {
  let t = texte
    .replace(/\r\n?/g, '\n')
    // Puces homogènes : « - », « * », « • » en tête de ligne.
    .replace(/^[ \t]*[-*•–][ \t]+/gm, '• ')
    // « **Type:** », « **Type :** », « **Type**: » → « **Type** : »
    .replace(/\*\*([^*\n]+?)\s*:\s*\*\*[ \t]*/g, '**$1** : ')
    .replace(/\*\*([^*\n]+?)\*\*[ \t]*:[ \t]*/g, '**$1** : ')

  // Rubrique connue écrite sans gras en tête de ligne : « Type : enquête ».
  t = t.replace(
    new RegExp(`^((?:${RUBRIQUES})(?: [${L}'’]+){0,2}) ?: ?(?=\\S)`, 'gimu'),
    (tout, nom) => `**${nom}** : `,
  )
  // Rubrique qui suit une phrase sur la même ligne : elle passe à la ligne.
  t = t.replace(/([.!?…)])[ \t]+(\*\*[^*\n]{1,32}\*\* : )/g, '$1\n$2')
  t = t.replace(
    new RegExp(`([.!?…)])[ \\t]+((?:${RUBRIQUES})) ?: ?(?=\\S)`, 'gu'),
    (tout, fin, nom) => `${fin}\n**${nom}** : `,
  )
  // Le nom de la rubrique commence par une majuscule.
  t = t.replace(/^\*\*(\p{Ll})/gmu, (tout, lettre) => '**' + lettre.toUpperCase())

  // Une ligne vide sépare le bloc des rubriques du texte qui l'entoure.
  const lignes = t.split('\n')
  const sortie = []
  lignes.forEach((ligne, i) => {
    const precedente = sortie[sortie.length - 1]
    if (
      i > 0 &&
      ligne.trim() &&
      precedente &&
      precedente.trim() &&
      estRubrique(ligne) !== estRubrique(precedente)
    ) {
      sortie.push('')
    }
    sortie.push(ligne)
  })
  t = sortie.join('\n')

  // Phrase laissée sans point final.
  t = t
    .split('\n')
    .map((ligne) =>
      !estRubrique(ligne) &&
      !ligne.startsWith('• ') &&
      ligne.trim().split(/\s+/).length >= 4 &&
      /[\p{L}\d»]$/u.test(ligne)
        ? ligne + '.'
        : ligne,
    )
    .join('\n')

  // Titres de jeux en italique, lieux en gras — comme dans la gazette.
  t = entourer(t, [...jeux, ...JEUX_CONNUS], '*')
  t = entourer(t, LIEUX_EN_GRAS, '**')

  return t.replace(/\n{3,}/g, '\n\n').trim()
}

// --- Champs courts ------------------------------------------------------------

const A_DEFINIR = /^(?:[aà]\s*d[ée]finir|tbd|\?+)$/i
// Un tiret seul veut dire « rien » : la cellule est traitée comme vide.
const VIDE = /^[-–—]+$/

// Lieux saisis en abrégé → leur nom complet.
const LIEUX = [
  [/^(?:l['’]\s*)?annexe(?:\s+(?:de\s+la\s+)?maison\s+phare)?$/i, 'Annexe Maison Phare'],
  [/^(?:l['’]\s*)?(?:espace\s+)?baudelaire$/i, 'Espace Baudelaire'],
]

// Jeux saisis en abrégé → leur titre complet.
const JEUX = [
  [/^pf\s*2\s*e?$/i, 'Pathfinder 2e'],
  [/^(?:l5a|l5r)$/i, 'Légende des Cinq Anneaux'],
  [/^(?:dd|d&d|dnd)\s*5\s*e?$/i, 'D&D 5e'],
  [/^(?:adc|cthulhu)$/i, "L'Appel de Cthulhu"],
  [/^chroniques oubli[ée]es(\s+contemporain|\s+fantasy|\s+galactica)?$/i, (tout, suite) =>
    'Chroniques Oubliées' + (suite ? ' ' + suite.trim().charAt(0).toUpperCase() + suite.trim().slice(1).toLowerCase() : '')],
  [/^vtm$/i, 'Vampire : La Mascarade'],
]

function champCourt(valeur, { lieu = false, jeu = false } = {}) {
  let t = corrigerErreurs(String(valeur || '').trim()).replace(/\.$/, '')
  if (!t || VIDE.test(t)) return ''
  if (A_DEFINIR.test(t)) return 'À définir'

  for (const [motif, nom] of lieu ? LIEUX : jeu ? JEUX : []) {
    if (motif.test(t)) return t.replace(motif, nom)
  }

  return t.charAt(0).toUpperCase() + t.slice(1)
}

/**
 * Description relue : erreurs, écriture inclusive, mise en page.
 * `jeux` : titres à mettre en italique (ceux de l'agenda entier).
 */
export function corrigerDescription(valeur, jeux = []) {
  const texte = String(valeur || '').trim()
  if (!texte) return ''

  const corrige = texte
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((ligne) => rendreInclusif(corrigerErreurs(ligne.trim())))
    .join('\n')

  return mettreEnPage(corrige, jeux.filter((j) => j && !PAS_UN_TITRE.has(j)))
}

/** Une ligne brute de la feuille, relue champ par champ. */
export function corrigerLigne(ligne, jeux = []) {
  const jeu = champCourt(ligne.jeu, { jeu: true })
  return {
    ...ligne,
    titre: champCourt(ligne.titre),
    jeu,
    lieu: champCourt(ligne.lieu, { lieu: true }),
    mj: champCourt(ligne.mj),
    description: corrigerDescription(ligne.description, [jeu, ...jeux]),
  }
}

/** Titres de jeux de tout l'agenda, une fois corrigés : l'italique s'en sert. */
export function jeuxDeLAgenda(lignes) {
  return lignes.map((l) => champCourt(l.jeu, { jeu: true })).filter(Boolean)
}
