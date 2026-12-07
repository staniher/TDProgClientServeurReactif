// =====================================================================
//  admin.js : table de marque (l'arbitre ou le secrétaire du match)
// =====================================================================

let code = sessionStorage.getItem('codeAdmin') || '';           // code mémorisé pour la durée de l'onglet
const matchs = new Map();                                       // matchs connus, par id
let equipes = [];                                               // liste des équipes
let choisi = null;                                              // match en cours de pilotage

const ACTION_SUIVANTE = {                                       // texte du bouton "étape suivante" selon le statut
  A_VENIR: 'Coup d\'envoi',                                     // démarrer le match
  MT1: 'Siffler la mi-temps',                                   // fin de la 1re mi-temps
  PAUSE: 'Reprise (2e mi-temps)',                               // démarrer la 2e mi-temps
  MT2: 'Siffler la fin du match'                                // fin du match
};                                                              // fin de la table

// ---------------------------------------------------------------------
//  Appel à l'API avec le code admin
// ---------------------------------------------------------------------

async function api(methode, url, corps) {                       // envoie une requête au serveur et renvoie la réponse
  const reponse = await fetch(url, {                            // requête HTTP...
    method: methode,                                            // ...GET, POST ou DELETE
    headers: { 'Content-Type': 'application/json', 'x-code-admin': code }, // ...JSON + code secret dans l'en-tête
    body: corps ? JSON.stringify(corps) : undefined             // ...données éventuelles
  });                                                           // fin du fetch
  const donnees = await reponse.json();                         // lit la réponse JSON
  if (!reponse.ok) throw new Error(donnees.erreur || 'Erreur'); // erreur HTTP -> on lance une exception
  return donnees;                                               // succès -> on renvoie les données
}                                                               // fin de la fonction

function message(texte, erreur) {                               // affiche un message en bas de page
  const zone = document.getElementById('message');              // zone de message
  zone.textContent = texte;                                     // le texte
  zone.className = 'message ' + (erreur ? 'erreur' : 'succes'); // rouge ou vert
  setTimeout(() => { zone.textContent = ''; }, 4000);           // efface au bout de 4 secondes
}                                                               // fin de la fonction

// ---------------------------------------------------------------------
//  Connexion
// ---------------------------------------------------------------------

async function essayerCode() {                                  // vérifie le code auprès du serveur
  try {                                                         // l'appel peut échouer
    await api('POST', '/api/verifier-code');                    // le serveur répond 401 si le code est faux
    sessionStorage.setItem('codeAdmin', code);                  // code correct : on le mémorise
    document.getElementById('connexion').classList.add('cachee'); // cache l'écran de connexion
    document.getElementById('tableau-bord').classList.remove('cachee'); // montre le tableau de bord
    await chargerTout();                                        // charge équipes et matchs
  } catch (err) {                                               // code faux ou serveur absent
    document.getElementById('erreur-code').textContent = err.message; // affiche l'erreur
  }                                                             // fin du try/catch
}                                                               // fin de la fonction

document.getElementById('form-code').addEventListener('submit', (e) => { // validation du formulaire de code
  e.preventDefault();                                           // empêche le rechargement de la page
  code = document.getElementById('code').value;                 // lit le code saisi
  essayerCode();                                                // le vérifie
});                                                             // fin de l'écouteur

// ---------------------------------------------------------------------
//  Chargement et affichage
// ---------------------------------------------------------------------

async function chargerTout() {                                  // charge équipes + matchs
  equipes = await (await fetch('/api/equipes')).json();         // liste des équipes
  const liste = await (await fetch('/api/matchs')).json();      // liste des matchs
  matchs.clear();                                               // vide l'ancienne liste
  liste.forEach((m) => matchs.set(m.id, m));                    // range les matchs par id
  if (liste.length) caler(liste[0].heure_serveur);              // cale le chrono
  remplirSelects();                                             // remplit les listes déroulantes
  afficherListe();                                              // dessine la liste
  if (choisi) await chargerPilotage();                          // recharge le match piloté s'il y en a un
}                                                               // fin de la fonction

function remplirSelects() {                                     // remplit les deux listes d'équipes
  for (const id of ['dom', 'ext']) {                            // pour chaque liste...
    const select = document.getElementById(id);                 // ...l'élément <select>
    select.innerHTML = '';                                      // ...vidé
    equipes.forEach((eq) => {                                   // ...puis une option par équipe
      const option = el('option', null, eq.nom + ' (' + eq.sigle + ')'); // texte de l'option
      option.value = eq.id;                                     // valeur envoyée = id de l'équipe
      select.append(option);                                    // ajoute l'option
    });                                                         // fin de la boucle
  }                                                             // fin de la boucle
  if (equipes.length > 1) document.getElementById('ext').selectedIndex = 1; // propose deux équipes différentes par défaut
}                                                               // fin de la fonction

function afficherListe() {                                      // liste compacte des matchs à gauche
  const zone = document.getElementById('liste-admin');          // conteneur
  zone.innerHTML = '';                                          // vidé
  for (const m of matchs.values()) {                            // pour chaque match
    const b = el('button', 'carte-match compacte' + (m.id === choisi ? ' choisie' : '')); // bouton cliquable
    b.append(el('div', null, m.sigle_dom + '  ' + (m.statut === 'A_VENIR' ? 'vs' : m.score_dom + ' - ' + m.score_ext) + '  ' + m.sigle_ext)); // « FSI 2 - 1 DRT »
    b.append(el('div', estEnDirect(m) ? 'etat direct' : 'etat', etiquetteStatut(m))); // statut
    b.addEventListener('click', () => { choisi = m.id; afficherListe(); chargerPilotage(); }); // clic : piloter ce match
    zone.append(b);                                             // ajoute le bouton
  }                                                             // fin de la boucle
}                                                               // fin de la fonction

async function chargerPilotage() {                              // charge le détail du match piloté
  const m = await (await fetch('/api/matchs/' + choisi)).json(); // GET /api/matchs/<id>
  matchs.set(m.id, m);                                          // met à jour la version connue
  afficherPilotage();                                           // dessine le panneau
}                                                               // fin de la fonction

function afficherPilotage() {                                   // panneau de commande du match choisi
  const zone = document.getElementById('pilotage');             // conteneur de droite
  const m = matchs.get(choisi);                                 // le match
  if (!m) return;                                               // rien à afficher
  zone.className = 'detail carte';                              // style normal
  zone.innerHTML = '';                                          // vide le panneau
  zone.append(el('h2', null, m.nom_dom + ' – ' + m.nom_ext));   // titre : les deux équipes
  zone.append(el('div', 'gros-score', m.score_dom + ' - ' + m.score_ext)); // score actuel
  const etat = el('div', estEnDirect(m) ? 'etat direct' : 'etat', etiquetteStatut(m)); // statut et minute
  etat.id = 'etat-pilotage';                                    // id : le chrono le met à jour sans tout redessiner
  zone.append(etat);                                            // ajoute le statut

  if (ACTION_SUIVANTE[m.statut]) {                              // s'il reste une étape (le match n'est pas fini)
    const suivant = el('button', 'bouton principal large', ACTION_SUIVANTE[m.statut]); // bouton "étape suivante"
    suivant.addEventListener('click', async () => {             // au clic :
      if (m.statut === 'MT2' && !confirm('Terminer définitivement le match ?')) return; // confirmation avant la fin
      try { await api('POST', `/api/matchs/${m.id}/statut`); }  // demande au serveur de passer à l'étape suivante
      catch (err) { message(err.message, true); }               // affiche l'erreur éventuelle
    });                                                         // fin de l'écouteur
    zone.append(suivant);                                       // ajoute le bouton
  }                                                             // fin du if

  if (['MT1', 'MT2'].includes(m.statut)) {                      // saisie possible seulement pendant le jeu
    const grille = el('div', 'grille-saisie');                  // deux colonnes, une par équipe
    for (const [idEq, nom] of [[m.equipe_dom, m.sigle_dom], [m.equipe_ext, m.sigle_ext]]) { // pour chaque équipe...
      const col = el('div', 'col-saisie');                      // ...une colonne
      col.append(el('h3', null, nom));                          // ...son sigle
      const joueur = el('input');                               // ...champ "nom du joueur"
      joueur.placeholder = 'Joueur (facultatif)';               // texte d'aide
      col.append(joueur);                                       // ajoute le champ
      for (const [type, texte, classe] of [['BUT', 'But', 'but'], ['CARTON_JAUNE', 'Jaune', 'jaune'], ['CARTON_ROUGE', 'Rouge', 'rouge']]) { // trois boutons
        const b = el('button', 'bouton ' + classe, texte);      // bouton coloré
        b.addEventListener('click', async () => {               // au clic :
          try {                                                 // l'appel peut échouer
            await api('POST', `/api/matchs/${m.id}/evenements`, { type, equipe_id: idEq, joueur: joueur.value }); // envoie l'événement
            joueur.value = '';                                  // vide le champ
            message(texte + ' enregistré');                     // confirmation
          } catch (err) { message(err.message, true); }         // erreur
        });                                                     // fin de l'écouteur
        col.append(b);                                          // ajoute le bouton
      }                                                         // fin de la boucle des boutons
      grille.append(col);                                       // ajoute la colonne
    }                                                           // fin de la boucle des équipes
    zone.append(grille);                                        // ajoute la grille
  }                                                             // fin du if

  const annuler = el('button', 'bouton discret', 'Annuler la dernière saisie (but ou carton)'); // bouton d'annulation
  annuler.addEventListener('click', async () => {               // au clic :
    try { await api('DELETE', `/api/matchs/${m.id}/evenements/dernier`); message('Dernière saisie annulée'); } // demande l'annulation
    catch (err) { message(err.message, true); }                 // erreur (ex : rien à annuler)
  });                                                           // fin de l'écouteur
  zone.append(annuler);                                         // ajoute le bouton

  const chrono = el('ul', 'chronologie');                       // rappel des événements du match
  [...(m.evenements || [])].reverse().forEach((e) => {          // du plus récent au plus ancien
    const sigle = e.equipe_id === m.equipe_dom ? m.sigle_dom : (e.equipe_id === m.equipe_ext ? m.sigle_ext : ''); // équipe concernée
    const li = el('li', 'ev ev-' + e.type);                     // une ligne colorée selon le type
    li.append(el('span', 'minute', e.minute ? e.minute + "'" : '')); // minute
    li.append(el('span', 'icone'));                             // icône CSS
    li.append(el('span', 'texte', LIBELLES[e.type] + (e.joueur ? ' · ' + e.joueur : '') + (sigle ? ' (' + sigle + ')' : ''))); // description
    chrono.append(li);                                          // ajoute la ligne
  });                                                           // fin de la boucle
  zone.append(chrono);                                          // ajoute la chronologie
}                                                               // fin de la fonction

// ---------------------------------------------------------------------
//  Formulaires "programmer un match" et "ajouter une équipe"
// ---------------------------------------------------------------------

document.getElementById('form-match').addEventListener('submit', async (e) => { // programmer un match
  e.preventDefault();                                           // pas de rechargement
  try {                                                         // l'appel peut échouer
    const m = await api('POST', '/api/matchs', {                // envoie le nouveau match
      equipe_dom: document.getElementById('dom').value,         // équipe à domicile
      equipe_ext: document.getElementById('ext').value,         // équipe à l'extérieur
      lieu: document.getElementById('lieu').value,              // lieu
      date_prevue: document.getElementById('date').value        // date et heure
    });                                                         // fin des données
    choisi = m.id;                                              // on pilote directement ce nouveau match
    message('Match programmé');                                 // confirmation
  } catch (err) { message(err.message, true); }                 // erreur (ex : deux fois la même équipe)
});                                                             // fin de l'écouteur

document.getElementById('form-equipe').addEventListener('submit', async (e) => { // ajouter une équipe
  e.preventDefault();                                           // pas de rechargement
  try {                                                         // l'appel peut échouer
    await api('POST', '/api/equipes', {                         // envoie la nouvelle équipe
      nom: document.getElementById('nom-equipe').value,         // nom complet
      sigle: document.getElementById('sigle').value,            // sigle
      couleur: document.getElementById('couleur').value         // couleur
    });                                                         // fin des données
    e.target.reset();                                           // vide le formulaire
    message('Équipe ajoutée');                                  // confirmation
  } catch (err) { message(err.message, true); }                 // erreur (ex : équipe déjà existante)
});                                                             // fin de l'écouteur

// ---------------------------------------------------------------------
//  Temps réel : la table de marque se met aussi à jour toute seule
//  (utile si deux personnes pilotent en même temps)
// ---------------------------------------------------------------------

const socket = io();                                            // connexion WebSocket
socket.on('match_maj', (m) => {                                 // un match a changé
  caler(m.heure_serveur);                                       // recale le chrono
  const nouveau = !matchs.has(m.id);                            // match inconnu ?
  matchs.set(m.id, m);                                          // enregistre la nouvelle version
  if (nouveau && code) chargerTout();                           // nouveau match : on recharge pour garder l'ordre
  else afficherListe();                                         // sinon : on redessine la liste
  if (m.id === choisi) afficherPilotage();                      // et le panneau si c'est le match piloté
});                                                             // fin de l'écouteur
socket.on('equipes_maj', () => { if (code) chargerTout(); });   // nouvelle équipe : on recharge les listes déroulantes

setInterval(() => {                                             // toutes les 5 secondes...
  afficherListe();                                              // ...on fait avancer les minutes de la liste
  const etat = document.getElementById('etat-pilotage');        // ...et seulement le statut du panneau
  if (etat && matchs.get(choisi)) etat.textContent = etiquetteStatut(matchs.get(choisi)); // (redessiner tout effacerait le nom de joueur en cours de saisie)
}, 5000);                                                       // 5000 ms

const maintenant = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); // heure locale (corrige le fuseau)
document.getElementById('date').value = maintenant.toISOString().slice(0, 16); // pré-remplit la date avec "maintenant"
if (code) essayerCode();                                        // code déjà mémorisé : connexion automatique
