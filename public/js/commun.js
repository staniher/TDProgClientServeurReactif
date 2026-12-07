// =====================================================================
//  commun.js : petites fonctions partagées par la page publique et la page admin
// =====================================================================

let decalage = 0;                                               // différence (ms) entre l'horloge du serveur et celle du navigateur

function caler(heureServeur) {                                  // appelée à chaque réception de données du serveur
  if (heureServeur) decalage = heureServeur - Date.now();       // mémorise l'écart pour que le chrono soit juste
}                                                               // fin de la fonction

function el(balise, classe, texte) {                            // crée un élément HTML en une ligne
  const e = document.createElement(balise);                     // crée la balise (div, span, li...)
  if (classe) e.className = classe;                             // lui donne une classe CSS si demandé
  if (texte !== undefined && texte !== null) e.textContent = texte; // texte sûr : textContent n'interprète jamais de HTML
  return e;                                                     // renvoie l'élément prêt à l'emploi
}                                                               // fin de la fonction

function minuteDe(match) {                                      // calcule la minute de jeu côté navigateur
  if (!['MT1', 'MT2'].includes(match.statut) || !match.debut_periode) return null; // pas de chrono hors jeu
  const ecoule = Math.floor((Date.now() + decalage - match.debut_periode) / 60000); // minutes écoulées (horloge calée)
  const minute = match.minute_base + ecoule + 1;                // minute affichée
  if (match.statut === 'MT1' && minute > 45) return '45+' + (minute - 45); // temps additionnel 1re mi-temps
  if (match.statut === 'MT2' && minute > 90) return '90+' + (minute - 90); // temps additionnel 2e mi-temps
  return String(minute);                                        // minute normale
}                                                               // fin de la fonction

function etiquetteStatut(match) {                               // texte court affiché sur la carte d'un match
  const minute = minuteDe(match);                               // minute actuelle (ou null)
  switch (match.statut) {                                       // selon le statut...
    case 'A_VENIR': return heureCourte(match.date_prevue);      // à venir : l'heure prévue
    case 'MT1':                                                 // 1re mi-temps...
    case 'MT2': return minute + "'";                            // ...ou 2e : la minute avec une apostrophe (ex : 37')
    case 'PAUSE': return 'Mi-temps';                            // pause
    case 'TERMINE': return 'Terminé';                           // fin
    default: return match.statut;                               // cas imprévu : le code brut
  }                                                             // fin du switch
}                                                               // fin de la fonction

function estEnDirect(match) {                                   // vrai si le match se joue en ce moment
  return ['MT1', 'PAUSE', 'MT2'].includes(match.statut);        // les trois statuts "en direct"
}                                                               // fin de la fonction

function heureCourte(iso) {                                     // "2026-12-05T15:00" -> "sam. 5 déc., 15:00"
  if (!iso) return '';                                          // pas de date : texte vide
  const d = new Date(iso);                                      // transforme le texte en date
  if (isNaN(d)) return '';                                      // date invalide : texte vide
  return d.toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); // format français
}                                                               // fin de la fonction

const LIBELLES = {                                              // texte lisible de chaque type d'événement
  BUT: 'But',                                                   // but marqué
  CARTON_JAUNE: 'Carton jaune',                                 // avertissement
  CARTON_ROUGE: 'Carton rouge',                                 // expulsion
  COUP_ENVOI: 'Coup d\'envoi',                                  // début du match
  MI_TEMPS: 'Mi-temps',                                         // pause
  REPRISE: 'Reprise',                                           // début de la 2e mi-temps
  FIN: 'Fin du match'                                           // coup de sifflet final
};                                                              // fin de la table
