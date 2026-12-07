// =====================================================================
//  public.js : page des spectateurs (liste des matchs, détail, classement)
// =====================================================================

const matchs = new Map();                                       // tous les matchs connus, rangés par id
let choisi = null;                                              // id du match affiché dans le détail
const recents = new Set();                                      // ids des matchs qui viennent de changer (effet "flash")

const liste = document.getElementById('liste-matchs');          // conteneur des cartes de matchs
const detail = document.getElementById('detail');               // conteneur du détail
const corpsClassement = document.getElementById('corps-classement'); // corps du tableau de classement

// ---------------------------------------------------------------------
//  1) Chargement initial (HTTP) : on demande l'état actuel au serveur
// ---------------------------------------------------------------------

async function chargerMatchs() {                                // fonction asynchrone (async/await, voir le cours)
  const reponse = await fetch('/api/matchs');                   // requête HTTP GET vers le serveur
  const donnees = await reponse.json();                         // transforme la réponse JSON en tableau JavaScript
  matchs.clear();                                               // vide l'ancienne liste
  donnees.forEach((m) => matchs.set(m.id, m));                  // range chaque match par son id
  if (donnees.length) caler(donnees[0].heure_serveur);          // cale le chrono sur l'horloge du serveur
  const depuisAdresse = Number(location.hash.replace('#match-', '')); // match demandé dans l'adresse (ex : #match-3)
  if (matchs.has(depuisAdresse)) choisi = depuisAdresse;        // si ce match existe, on l'ouvre
  else if (!choisi && donnees.length) choisi = donnees[0].id;   // sinon : le premier (un match en direct s'il y en a)
  afficherListe();                                              // dessine la liste
  await chargerDetail();                                        // charge et dessine le détail
}                                                               // fin de la fonction

async function chargerDetail() {                                // récupère le détail complet (avec événements) du match choisi
  if (!choisi) return afficherDetail();                         // aucun match : on affiche le message par défaut
  const reponse = await fetch('/api/matchs/' + choisi);         // GET /api/matchs/<id>
  if (!reponse.ok) return;                                      // match supprimé ou erreur : on ne fait rien
  const m = await reponse.json();                               // le match avec ses événements
  matchs.set(m.id, m);                                          // remplace la version courte par la version complète
  caler(m.heure_serveur);                                       // recale le chrono
  afficherDetail();                                             // dessine le détail
}                                                               // fin de la fonction

async function chargerClassement() {                            // récupère le classement
  const reponse = await fetch('/api/classement');               // GET /api/classement
  afficherClassement(await reponse.json());                     // dessine le tableau
}                                                               // fin de la fonction

// ---------------------------------------------------------------------
//  2) Affichage
// ---------------------------------------------------------------------

function blocEquipe(nom, sigle, couleur) {                      // petit bloc "pastille de couleur + nom" d'une équipe
  const bloc = el('div', 'equipe');                             // conteneur
  const pastille = el('span', 'pastille', sigle);               // rond coloré avec le sigle
  pastille.style.background = couleur;                          // couleur de l'équipe
  bloc.append(pastille, el('span', 'nom-equipe', nom));         // pastille + nom
  return bloc;                                                  // renvoie le bloc
}                                                               // fin de la fonction

function afficherListe() {                                      // dessine toutes les cartes de matchs
  liste.innerHTML = '';                                         // vide la liste
  if (matchs.size === 0) {                                      // aucun match programmé...
    liste.append(el('div', 'carte vide', 'Aucun match programmé pour le moment.')); // ...message
    return;                                                     // on s'arrête là
  }                                                             // fin du if
  let groupe = '';                                              // titre du groupe en cours (En direct / À venir / Terminés)
  for (const m of matchs.values()) {                            // pour chaque match, dans l'ordre reçu du serveur
    const titre = estEnDirect(m) ? 'En direct' : (m.statut === 'A_VENIR' ? 'À venir' : 'Terminés'); // son groupe
    if (titre !== groupe) {                                     // nouveau groupe ?
      liste.append(el('h3', 'groupe', titre));                  // on écrit son titre
      groupe = titre;                                           // et on le mémorise
    }                                                           // fin du if
    const carte = el('button', 'carte-match');                  // la carte est un bouton (cliquable au clavier aussi)
    if (m.id === choisi) carte.classList.add('choisie');        // met en évidence le match ouvert
    if (recents.has(m.id)) carte.classList.add('flash');        // effet visuel si le match vient de changer
    const ligneDom = el('div', 'ligne');                        // ligne de l'équipe à domicile
    ligneDom.append(blocEquipe(m.nom_dom, m.sigle_dom, m.couleur_dom), el('span', 'score', m.statut === 'A_VENIR' ? '' : m.score_dom)); // nom + score
    const ligneExt = el('div', 'ligne');                        // ligne de l'équipe à l'extérieur
    ligneExt.append(blocEquipe(m.nom_ext, m.sigle_ext, m.couleur_ext), el('span', 'score', m.statut === 'A_VENIR' ? '' : m.score_ext)); // nom + score
    const etat = el('div', estEnDirect(m) ? 'etat direct' : 'etat', etiquetteStatut(m)); // minute, "Mi-temps", heure ou "Terminé"
    carte.append(ligneDom, ligneExt, etat);                     // assemble la carte
    carte.addEventListener('click', () => {                     // au clic sur la carte...
      choisi = m.id;                                            // ...ce match devient le match choisi
      location.hash = 'match-' + m.id;                          // ...l'adresse change (lien partageable)
      afficherListe();                                          // ...on redessine la liste (surbrillance)
      chargerDetail();                                          // ...on charge son détail
    });                                                         // fin de l'écouteur
    liste.append(carte);                                        // ajoute la carte à la liste
  }                                                             // fin de la boucle
}                                                               // fin de la fonction

function afficherDetail() {                                     // dessine la grande carte du match choisi
  const m = matchs.get(choisi);                                 // le match choisi
  if (!m) {                                                     // aucun match...
    detail.className = 'detail vide';                           // ...style "vide"
    detail.textContent = 'Choisis un match pour voir le détail.'; // ...message
    return;                                                     // fin
  }                                                             // fin du if
  detail.className = 'detail carte';                            // style normal
  detail.innerHTML = '';                                        // vide l'ancien contenu
  detail.append(el('div', 'infos', (m.lieu || '') + ' · ' + heureCourte(m.date_prevue))); // lieu et date

  const tableau = el('div', 'tableau-score');                   // la zone "équipe | score | équipe"
  const gauche = el('div', 'cote');                             // côté domicile
  gauche.append(blocEquipe(m.nom_dom, m.sigle_dom, m.couleur_dom)); // équipe à domicile
  const centre = el('div', 'centre');                           // centre : score + statut
  centre.append(el('div', 'gros-score', m.statut === 'A_VENIR' ? 'vs' : m.score_dom + ' - ' + m.score_ext)); // le score (ou "vs" avant le match)
  centre.append(el('div', estEnDirect(m) ? 'etat direct' : 'etat', (estEnDirect(m) ? 'EN DIRECT · ' : '') + etiquetteStatut(m))); // statut
  const droite = el('div', 'cote');                             // côté extérieur
  droite.append(blocEquipe(m.nom_ext, m.sigle_ext, m.couleur_ext)); // équipe à l'extérieur
  tableau.append(gauche, centre, droite);                       // assemble les trois parties
  detail.append(tableau);                                       // ajoute au détail

  const evs = m.evenements || [];                               // les événements (absents dans la version courte)
  const buteurs = el('div', 'buteurs');                         // la ligne des buteurs sous chaque équipe
  for (const idEquipe of [m.equipe_dom, m.equipe_ext]) {        // pour chacune des deux équipes...
    const col = el('div', 'col-buteurs');                       // ...une colonne
    evs.filter((e) => e.type === 'BUT' && e.equipe_id === idEquipe) // ...ses buts
      .forEach((e) => col.append(el('div', null, (e.joueur || 'But') + ' ' + (e.minute || '') + "'"))); // ...« Joueur 12' »
    buteurs.append(col);                                        // ajoute la colonne
  }                                                             // fin de la boucle
  detail.append(buteurs);                                       // ajoute les buteurs au détail

  detail.append(el('h3', 'titre-chrono', 'Déroulé du match'));  // titre de la chronologie
  const chrono = el('ul', 'chronologie');                       // liste des événements
  if (evs.length === 0) chrono.append(el('li', 'calme', 'Le match n\'a pas encore commencé.')); // aucun événement
  [...evs].reverse().forEach((e) => {                           // du plus récent au plus ancien (comme Google)
    const li = el('li', 'ev ev-' + e.type);                     // une ligne, avec une classe selon le type (couleur)
    li.append(el('span', 'minute', e.minute ? e.minute + "'" : '')); // la minute
    li.append(el('span', 'icone'));                             // petite icône dessinée en CSS (rond, carton...)
    const equipe = e.equipe_id === m.equipe_dom ? m.sigle_dom : (e.equipe_id === m.equipe_ext ? m.sigle_ext : ''); // sigle de l'équipe concernée
    li.append(el('span', 'texte', LIBELLES[e.type] + (e.joueur ? ' · ' + e.joueur : '') + (equipe ? ' (' + equipe + ')' : ''))); // « But · Kambale (FSI) »
    chrono.append(li);                                          // ajoute la ligne
  });                                                           // fin de la boucle
  detail.append(chrono);                                        // ajoute la chronologie au détail
}                                                               // fin de la fonction

function afficherClassement(lignes) {                           // remplit le tableau du classement
  corpsClassement.innerHTML = '';                               // vide le tableau
  lignes.forEach((l, i) => {                                    // pour chaque équipe (déjà triée par le serveur)
    const tr = el('tr');                                        // une ligne
    tr.append(el('td', null, i + 1));                           // le rang
    const cellule = el('td');                                   // cellule du nom
    cellule.append(blocEquipe(l.nom, l.sigle, l.couleur));      // pastille + nom
    tr.append(cellule);                                         // ajoute la cellule
    [l.j, l.g, l.n, l.p, l.bp, l.bc, (l.diff > 0 ? '+' : '') + l.diff].forEach((v) => tr.append(el('td', null, v))); // les chiffres
    tr.append(el('td', 'points', l.pts));                       // les points, en gras
    corpsClassement.append(tr);                                 // ajoute la ligne
  });                                                           // fin de la boucle
}                                                               // fin de la fonction

// ---------------------------------------------------------------------
//  3) Temps réel (WebSocket) : le serveur nous POUSSE les changements
// ---------------------------------------------------------------------

const socket = io();                                            // ouvre la connexion WebSocket avec le serveur

socket.on('match_maj', (m) => {                                 // ÉVÉNEMENT : un match a changé (but, carton, statut, nouveau match)
  caler(m.heure_serveur);                                       // recale le chrono
  const nouveau = !matchs.has(m.id);                            // est-ce un match qu'on ne connaissait pas ?
  matchs.set(m.id, m);                                          // enregistre la nouvelle version
  recents.add(m.id);                                            // le marque comme "récent" (effet flash)
  setTimeout(() => { recents.delete(m.id); afficherListe(); }, 3000); // retire l'effet après 3 secondes
  if (nouveau) chargerMatchs();                                 // nouveau match : on recharge la liste pour garder le bon ordre
  else afficherListe();                                         // sinon : on redessine simplement la liste
  if (m.id === choisi) afficherDetail();                        // si c'est le match ouvert, on redessine le détail
});                                                             // fin de l'écouteur

socket.on('classement_maj', afficherClassement);                // ÉVÉNEMENT : nouveau classement -> on redessine le tableau
socket.on('equipes_maj', chargerClassement);                    // ÉVÉNEMENT : nouvelle équipe -> elle apparaît au classement
socket.on('spectateurs', (n) => {                               // ÉVÉNEMENT : nombre de connectés
  document.getElementById('spectateurs').textContent = n + (n > 1 ? ' connectés' : ' connecté'); // affiche le nombre
});                                                             // fin de l'écouteur
socket.on('connect', () => chargerMatchs());                    // (re)connexion : on recharge tout, au cas où on aurait raté des événements

// ---------------------------------------------------------------------
//  4) Onglets et chronomètre
// ---------------------------------------------------------------------

document.querySelectorAll('.onglet').forEach((bouton) => {      // pour chaque onglet...
  bouton.addEventListener('click', () => {                      // ...au clic :
    document.querySelectorAll('.onglet').forEach((b) => b.classList.toggle('actif', b === bouton)); // souligne l'onglet cliqué
    document.getElementById('vue-matchs').classList.toggle('cachee', bouton.dataset.vue !== 'matchs'); // montre/cache la vue Matchs
    document.getElementById('vue-classement').classList.toggle('cachee', bouton.dataset.vue !== 'classement'); // montre/cache le Classement
  });                                                           // fin de l'écouteur
});                                                             // fin de la boucle

setInterval(() => {                                             // toutes les 5 secondes (macrotâche, voir l'Event Loop)...
  afficherListe();                                              // ...on redessine la liste pour faire avancer les minutes
  afficherDetail();                                             // ...et le détail
}, 5000);                                                       // 5000 ms = 5 s

chargerClassement();                                            // premier chargement du classement
