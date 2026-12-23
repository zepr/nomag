/**
 * Génère la banque de 200 scénarios français variés pour @nomag/logigramme.
 * Licence : Apache 2.0 (œuvre originale du projet NoMag).
 */
import fs from 'node:fs';
import path from 'node:path';

export interface ScenarioCategory {
  name: string;
  /** Nom court utilisé dans les phrases d'indices : "a pour <phraseName> ..." */
  phraseName: string;
  ordered?: boolean;
  /** Verbe comparatif si ordered=true : "<sujet> <beforeVerb> <objet>" */
  beforeVerb?: string;
  adjBeforeVerb?: string;
  /** 5 éléments courts (max ~13 car. pour un rendu impeccable sur grille web & PDF) */
  items: [string, string, string, string, string];
}

export interface LogigrammeScenario {
  id: string;
  theme: string;
  title: string;
  story: string;
  /** Nom générique d'une ligne de la solution, ex: "le participant", "le voyageur" */
  entityNoun: string;
  categories: [ScenarioCategory, ScenarioCategory, ScenarioCategory, ScenarioCategory];
}

interface OrderedScale {
  name: string;
  phraseName: string;
  beforeVerb: string;
  adjBeforeVerb: string;
  items: [string, string, string, string, string];
}

interface ThemeDef {
  theme: string;
  entityNoun: string;
  titles: string[];
  stories: string[];
  scales: OrderedScale[];
  catAOptions: { name: string; phraseName: string; items: [string, string, string, string, string] }[];
  catBOptions: { name: string; phraseName: string; items: [string, string, string, string, string] }[];
}

const NAME_POOLS: [string, string, string, string, string][] = [
  ['Alice', 'Bruno', 'Chloé', 'David', 'Emma'],
  ['Amine', 'Béatrice', 'Cédric', 'Diane', 'Enzo'],
  ['Anaïs', 'Bastien', 'Claire', 'Damien', 'Éva'],
  ['Arthur', 'Camille', 'Denis', 'Élise', 'Félix'],
  ['Aurore', 'Clément', 'Estelle', 'Fabien', 'Gaëlle'],
  ['Benoît', 'Céline', 'Florent', 'Hélène', 'Hugo'],
  ['Carole', 'Émile', 'Fanny', 'Gilles', 'Inès'],
  ['Célia', 'Étienne', 'Garance', 'Henri', 'Jade'],
  ['Charlotte', 'Franck', 'Iris', 'Jules', 'Karine'],
  ['Coline', 'Gabriel', 'Jeanne', 'Kévin', 'Laura'],
  ['Coralie', 'Guillaume', 'Julie', 'Léo', 'Lucie'],
  ['Delphine', 'Hervé', 'Laure', 'Louis', 'Manon'],
  ['Élodie', 'Ivan', 'Léa', 'Lucas', 'Marine'],
  ['Émilie', 'Jérôme', 'Lina', 'Maël', 'Maud'],
  ['Florence', 'Julien', 'Lise', 'Marc', 'Nadia'],
  ['Géraldine', 'Laurent', 'Louise', 'Mathis', 'Nina'],
  ['Hanna', 'Loïc', 'Maëlle', 'Maxime', 'Nora'],
  ['Isabelle', 'Luka', 'Margaux', 'Nathan', 'Océane'],
  ['Justine', 'Martin', 'Marion', 'Nicolas', 'Olivia'],
  ['Laetitia', 'Mehdi', 'Mélanie', 'Noé', 'Pauline'],
  ['Léonie', 'Michaël', 'Morgane', 'Olivier', 'Rachel'],
  ['Lola', 'Nathaniel', 'Myriam', 'Oscar', 'Romane'],
  ['Lou', 'Nolan', 'Naomi', 'Paul', 'Salomé'],
  ['Maëlys', 'Omar', 'Noémie', 'Pierre', 'Sarah'],
  ['Margot', 'Patrice', 'Ophélie', 'Quentin', 'Sonia'],
  ['Mathilde', 'Philippe', 'Perrine', 'Raphaël', 'Sophie'],
  ['Mélissa', 'Rémi', 'Roxane', 'Robin', 'Théa'],
  ['Nadine', 'Romain', 'Sabine', 'Samuel', 'Valérie'],
  ['Natacha', 'Sébastien', 'Sandrine', 'Simon', 'Victoire'],
  ['Odile', 'Stéphane', 'Soline', 'Théo', 'Yasmine'],
  ['Pascale', 'Sylvain', 'Stéphanie', 'Thomas', 'Zoé'],
  ['Priscille', 'Tanguy', 'Tatiana', 'Timothée', 'Agathe'],
  ['Sabrina', 'Thibault', 'Tiphaine', 'Tristan', 'Albane'],
  ['Ségolène', 'Ulysse', 'Valentine', 'Valentin', 'Aline'],
  ['Sonia', 'Victor', 'Vanessa', 'Vincent', 'Amélie'],
  ['Sylvie', 'Xavier', 'Virginie', 'Yann', 'Apolline'],
  ['Thaïs', 'Yanis', 'Wendy', 'Yohan', 'Ariane'],
  ['Tessa', 'Youssef', 'Yael', 'Zacharie', 'Astrid'],
  ['Violaine', 'Adrien', 'Zélie', 'Abel', 'Capucine'],
  ['Yolande', 'Alban', 'Adèle', 'Achille', 'Céleste'],
];

const THEMES: ThemeDef[] = [
  {
    theme: 'Voyages',
    entityNoun: 'le voyageur',
    titles: [
      'Départs en gare du Nord',
      'Escapades de printemps',
      'Carnet de route européen',
      'Vacances sur les rails',
      'Tour des régions de France',
      'Billets pour l’aventure',
      'Week-ends prolongés',
      'Correspondances matinales',
      'Itinéraires d’été',
      'Grand départ en vacances',
    ],
    stories: [
      'Plusieurs amis partent en escapade avec chacun une destination, un moyen de transport et un créneau propres.',
      'À la veille des congés, chaque voyageur a réservé un trajet différent selon un ordre précis.',
      'Retrouvez l’itinéraire complet de chaque voyageur grâce aux indices laissés sur leurs billets.',
    ],
    scales: [
      { name: 'Départ', phraseName: 'horaire de départ', beforeVerb: 'part avant', adjBeforeVerb: 'part juste avant', items: ['7 h', '8 h', '9 h', '10 h', '11 h'] },
      { name: 'Durée', phraseName: 'durée de séjour', beforeVerb: 'reste moins longtemps que', adjBeforeVerb: 'reste un jour de moins que', items: ['2 jours', '3 jours', '4 jours', '5 jours', '6 jours'] },
      { name: 'Jour', phraseName: 'jour de départ', beforeVerb: 'part avant', adjBeforeVerb: 'part la veille de', items: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'] },
      { name: 'Budget', phraseName: 'budget', beforeVerb: 'dépense moins que', adjBeforeVerb: 'a un budget juste inférieur à', items: ['150 €', '250 €', '350 €', '450 €', '550 €'] },
    ],
    catAOptions: [
      { name: 'Ville', phraseName: 'destination', items: ['Annecy', 'Biarritz', 'Colmar', 'Lille', 'Nîmes'] },
      { name: 'Pays', phraseName: 'pays visité', items: ['Grèce', 'Irlande', 'Italie', 'Norvège', 'Portugal'] },
      { name: 'Région', phraseName: 'région', items: ['Alsace', 'Bretagne', 'Corse', 'Jura', 'Savoie'] },
      { name: 'Île', phraseName: 'île choisie', items: ['Crète', 'Malte', 'Oléron', 'Ré', 'Sicile'] },
    ],
    catBOptions: [
      { name: 'Transport', phraseName: 'transport', items: ['Avion', 'Bus', 'Train', 'Vélo', 'Voiture'] },
      { name: 'Logement', phraseName: 'hébergement', items: ['Auberge', 'Chalet', 'Gîte', 'Hôtel', 'Tente'] },
      { name: 'Souvenir', phraseName: 'souvenir', items: ['Affiche', 'Aimant', 'Carnet', 'Mug', 'Savon'] },
    ],
  },
  {
    theme: 'Gastronomie',
    entityNoun: 'le chef',
    titles: [
      'Concours du meilleur bistrot',
      'Finalistes aux fourneaux',
      'Saveurs du marché',
      'Menu dégustation',
      'Défi pâtisserie',
      'Table des régions',
      'Brigade du soir',
      'Recettes d’automne',
      'Grand prix culinaire',
      'Atelier des gourmets',
    ],
    stories: [
      'Lors d’un concours culinaire, chaque chef présente une spécialité unique selon un ordre de passage déterminé.',
      'Retrouvez quel chef cuisine quel plat, avec quel ingrédient phare et à quel rang.',
      'Le jury a mélangé ses fiches de dégustation : reconstituez le tableau complet des candidats.',
    ],
    scales: [
      { name: 'Passage', phraseName: 'ordre de passage', beforeVerb: 'passe avant', adjBeforeVerb: 'passe juste avant', items: ['1er', '2e', '3e', '4e', '5e'] },
      { name: 'Cuisson', phraseName: 'temps de cuisson', beforeVerb: 'cuit moins longtemps que', adjBeforeVerb: 'cuit 10 min de moins que', items: ['15 min', '25 min', '35 min', '45 min', '55 min'] },
      { name: 'Table', phraseName: 'numéro de table', beforeVerb: 'a un numéro inférieur à', adjBeforeVerb: 'est à la table précédant', items: ['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Table 5'] },
    ],
    catAOptions: [
      { name: 'Plat', phraseName: 'plat', items: ['Gratin', 'Quiche', 'Risotto', 'Tajine', 'Velouté'] },
      { name: 'Dessert', phraseName: 'dessert', items: ['Clafoutis', 'Éclair', 'Flan', 'Opéra', 'Tarte'] },
      { name: 'Fromage', phraseName: 'fromage', items: ['Brie', 'Comté', 'Reblochon', 'Roquefort', 'Tomme'] },
    ],
    catBOptions: [
      { name: 'Épice', phraseName: 'aromate', items: ['Basilic', 'Cumin', 'Menthe', 'Safran', 'Thym'] },
      { name: 'Boisson', phraseName: 'boisson', items: ['Cidre', 'Eau', 'Infusion', 'Jus', 'Thé'] },
      { name: 'Fruit', phraseName: 'fruit', items: ['Abricot', 'Cerise', 'Figue', 'Poire', 'Prune'] },
    ],
  },
  {
    theme: 'Enquêtes',
    entityNoun: 'le témoin',
    titles: [
      'Mystère au manoir',
      'Le vol de la galerie',
      'Alibis sous la pluie',
      'Dossier du commissaire',
      'Disparition à l’opéra',
      'L’énigme du chalet',
      'Témoignages croisés',
      'Rendez-vous secret',
      'Le coffre de la banque',
      'Indices dans le train',
    ],
    stories: [
      'L’inspecteur recoupe les déclarations de plusieurs témoins présents sur les lieux à différents moments.',
      'Pour élucider cette affaire sans accroc, associez chaque témoin au lieu, à l’objet et à l’heure exacte.',
      'Chaque indice écarte un faux alibi : retrouvez la chronologie complète de la soirée.',
    ],
    scales: [
      { name: 'Heure', phraseName: 'heure observée', beforeVerb: 'a été vu avant', adjBeforeVerb: 'a été vu une heure avant', items: ['18 h', '19 h', '20 h', '21 h', '22 h'] },
      { name: 'Étage', phraseName: 'étage', beforeVerb: 'était plus bas que', adjBeforeVerb: 'était un étage sous', items: ['RDC', '1er ét.', '2e ét.', '3e ét.', '4e ét.'] },
      { name: 'Entretien', phraseName: 'ordre d’audition', beforeVerb: 'a été entendu avant', adjBeforeVerb: 'a été entendu juste avant', items: ['1er', '2e', '3e', '4e', '5e'] },
    ],
    catAOptions: [
      { name: 'Pièce', phraseName: 'pièce', items: ['Bureau', 'Cave', 'Cuisine', 'Jardin', 'Salon'] },
      { name: 'Lieu', phraseName: 'lieu', items: ['Banque', 'Gare', 'Musée', 'Parc', 'Théâtre'] },
      { name: 'Rôle', phraseName: 'profession', items: ['Avocat', 'Gardien', 'Majordome', 'Notaire', 'Peintre'] },
    ],
    catBOptions: [
      { name: 'Indice', phraseName: 'objet retrouvé', items: ['Bague', 'Clé', 'Foulard', 'Lettre', 'Montre'] },
      { name: 'Accessoire', phraseName: 'accessoire', items: ['Chapeau', 'Gants', 'Lunettes', 'Parapluie', 'Valise'] },
      { name: 'Couleur', phraseName: 'manteau', items: ['Beige', 'Bleu', 'Gris', 'Noir', 'Vert'] },
    ],
  },
  {
    theme: 'Sport',
    entityNoun: 'le sportif',
    titles: [
      'Podium du marathon',
      'Tournoi des cinq clubs',
      'Régate sur le lac',
      'Championnat d’athlétisme',
      'Étape de montagne',
      'Rencontres multisports',
      'Finales olympiques',
      'Coupe de la ville',
      'Défi triathlon',
      'Classement de la saison',
    ],
    stories: [
      'À l’issue d’une journée de compétition, retrouvez le classement, la discipline et l’équipement de chaque athlète.',
      'Les feuilles de résultats ont été mélangées : reconstituez le palmarès complet de l’épreuve.',
      'Grâce aux notes des arbitres, déterminez la place exacte et les caractéristiques de chaque sportif.',
    ],
    scales: [
      { name: 'Rang', phraseName: 'classement', beforeVerb: 'finit devant', adjBeforeVerb: 'finit juste devant', items: ['1er', '2e', '3e', '4e', '5e'] },
      { name: 'Dossard', phraseName: 'dossard', beforeVerb: 'porte un dossard inférieur à', adjBeforeVerb: 'précède d’un rang', items: ['N° 10', 'N° 20', 'N° 30', 'N° 40', 'N° 50'] },
      { name: 'Score', phraseName: 'score', beforeVerb: 'obtient moins de points que', adjBeforeVerb: 'a 5 points de moins que', items: ['70 pts', '75 pts', '80 pts', '85 pts', '90 pts'] },
    ],
    catAOptions: [
      { name: 'Sport', phraseName: 'discipline', items: ['Aviron', 'Escrime', 'Judo', 'Natation', 'Tennis'] },
      { name: 'Club', phraseName: 'club', items: ['Bordeaux', 'Lyon', 'Nantes', 'Rennes', 'Toulouse'] },
      { name: 'Épreuve', phraseName: 'épreuve', items: ['Course', 'Disque', 'Haies', 'Perche', 'Relais'] },
    ],
    catBOptions: [
      { name: 'Maillot', phraseName: 'couleur de maillot', items: ['Blanc', 'Bleu', 'Jaune', 'Rouge', 'Vert'] },
      { name: 'Médaille', phraseName: 'trophée', items: ['Bronze', 'Coupe', 'Diplôme', 'Fanion', 'Or'] },
      { name: 'Terrain', phraseName: 'surface', items: ['Gazon', 'Glace', 'Parquet', 'Piste', 'Sable'] },
    ],
  },
  {
    theme: 'Musique',
    entityNoun: 'le musicien',
    titles: [
      'Récital au conservatoire',
      'Festival d’été',
      'Auditions de l’orchestre',
      'Soirée jazz et classique',
      'Répétition générale',
      'Scène ouverte du parc',
      'Quintuor en tournée',
      'Concours de solistes',
      'Nuit des harmonies',
      'Enregistrement en studio',
    ],
    stories: [
      'Plusieurs musiciens se succèdent sur scène avec chacun un instrument et un style musical propres.',
      'Le programme du concert a disparu : retrouvez l’ordre de passage et le répertoire de chaque artiste.',
      'Reconstituez l’affiche complète de la soirée musicale à l’aide des indices du régisseur.',
    ],
    scales: [
      { name: 'Passage', phraseName: 'ordre sur scène', beforeVerb: 'joue avant', adjBeforeVerb: 'joue juste avant', items: ['1er', '2e', '3e', '4e', '5e'] },
      { name: 'Séance', phraseName: 'horaire de concert', beforeVerb: 'se produit avant', adjBeforeVerb: 'se produit une heure avant', items: ['17 h', '18 h', '19 h', '20 h', '21 h'] },
      { name: 'Durée', phraseName: 'durée du morceau', beforeVerb: 'joue moins longtemps que', adjBeforeVerb: 'joue 5 min de moins que', items: ['10 min', '15 min', '20 min', '25 min', '30 min'] },
    ],
    catAOptions: [
      { name: 'Instrument', phraseName: 'instrument', items: ['Flûte', 'Guitare', 'Harpe', 'Piano', 'Violon'] },
      { name: 'Style', phraseName: 'style musical', items: ['Blues', 'Classique', 'Folk', 'Jazz', 'Rock'] },
      { name: 'Cuivre', phraseName: 'instrument', items: ['Alto', 'Cor', 'Hautbois', 'Orgue', 'Saxo'] },
    ],
    catBOptions: [
      { name: 'Salle', phraseName: 'salle', items: ['Atrium', 'Kiosque', 'Opéra', 'Parvis', 'Studio'] },
      { name: 'Tempo', phraseName: 'tempo', items: ['Adagio', 'Allegro', 'Andante', 'Largo', 'Presto'] },
      { name: 'Tenue', phraseName: 'tenue', items: ['Blazer', 'Chemise', 'Gilet', 'Robe', 'Veste'] },
    ],
  },
  {
    theme: 'Cinéma',
    entityNoun: 'le cinéaste',
    titles: [
      'Sélection du festival',
      'Soirée courts-métrages',
      'Projections en plein air',
      'Palmarès du jury',
      'Salles obscures',
      'Rétrospective d’automne',
      'Avant-premières',
      'Tournages en cours',
      'Prix du public',
      'Nuit du septième art',
    ],
    stories: [
      'Un festival projette plusieurs films réalisés par différents cinéastes dans des genres variés.',
      'Associez chaque cinéaste à son genre de prédilection, sa salle et son créneau de projection.',
      'Retrouvez le programme exact du festival à partir des notes de la commission de sélection.',
    ],
    scales: [
      { name: 'Séance', phraseName: 'séance', beforeVerb: 'est projeté avant', adjBeforeVerb: 'est projeté juste avant', items: ['14 h', '16 h', '18 h', '20 h', '22 h'] },
      { name: 'Année', phraseName: 'année de sortie', beforeVerb: 'est sorti avant', adjBeforeVerb: 'est sorti un an avant', items: ['2021', '2022', '2023', '2024', '2025'] },
      { name: 'Salle', phraseName: 'numéro de salle', beforeVerb: 'est dans une salle inférieure à', adjBeforeVerb: 'est dans la salle avant', items: ['Salle 1', 'Salle 2', 'Salle 3', 'Salle 4', 'Salle 5'] },
    ],
    catAOptions: [
      { name: 'Genre', phraseName: 'genre', items: ['Action', 'Comédie', 'Drame', 'Polar', 'Sci-fi'] },
      { name: 'Format', phraseName: 'format', items: ['Animé', 'Court', 'Docu', 'Muet', 'Série'] },
    ],
    catBOptions: [
      { name: 'Prix', phraseName: 'récompense', items: ['Caméra', 'Étoile', 'Palme', 'Plume', 'Trophée'] },
      { name: 'Pays', phraseName: 'pays d’origine', items: ['Belgique', 'Canada', 'Espagne', 'France', 'Japon'] },
      { name: 'Décor', phraseName: 'décor principal', items: ['Désert', 'Forêt', 'Île', 'Neige', 'Ville'] },
    ],
  },
  {
    theme: 'Sciences',
    entityNoun: 'le chercheur',
    titles: [
      'Colloque au laboratoire',
      'Prix de la découverte',
      'Expériences en série',
      'Observatoire des étoiles',
      'Congrès scientifique',
      'Bourses de recherche',
      'Expédition polaire',
      'Atelier de physique',
      'Symposium d’hiver',
      'Archives du muséum',
    ],
    stories: [
      'Lors d’un colloque, chaque chercheur présente ses travaux dans une discipline distincte.',
      'Reconstituez l’emploi du temps des conférences scientifiques en reliant chercheurs, domaines et équipements.',
      'Les badges du laboratoire ont été intervertis : retrouvez l’affectation exacte de chacun.',
    ],
    scales: [
      { name: 'Créneau', phraseName: 'créneau', beforeVerb: 'intervient avant', adjBeforeVerb: 'intervient juste avant', items: ['9 h', '10 h', '11 h', '14 h', '15 h'] },
      { name: 'Labo', phraseName: 'laboratoire', beforeVerb: 'a un labo numéroté avant', adjBeforeVerb: 'est dans le labo précédant', items: ['Labo 1', 'Labo 2', 'Labo 3', 'Labo 4', 'Labo 5'] },
      { name: 'Année', phraseName: 'année de thèse', beforeVerb: 'a soutenu avant', adjBeforeVerb: 'a soutenu un an avant', items: ['2018', '2019', '2020', '2021', '2022'] },
    ],
    catAOptions: [
      { name: 'Domaine', phraseName: 'spécialité', items: ['Biologie', 'Chimie', 'Géologie', 'Optique', 'Physique'] },
      { name: 'Sujet', phraseName: 'sujet', items: ['Atomes', 'Climat', 'Corail', 'Glaciers', 'Ondes'] },
    ],
    catBOptions: [
      { name: 'Outil', phraseName: 'instrument', items: ['Balance', 'Laser', 'Loupe', 'Prisme', 'Sonde'] },
      { name: 'Ville', phraseName: 'université', items: ['Grenoble', 'Lille', 'Montpellier', 'Nice', 'Strasbourg'] },
    ],
  },
  {
    theme: 'Espace',
    entityNoun: 'l’astronaute',
    titles: [
      'Mission vers les étoiles',
      'Équipage orbital',
      'Sondes du système solaire',
      'Base lunaire',
      'Vols spatiaux',
      'Station en orbite',
      'Exploration planétaire',
      'Lancements de fusées',
      'Journal de bord spatial',
      'Rendez-vous cosmique',
    ],
    stories: [
      'Plusieurs astronautes préparent des missions spatiales distinctes à bord de vaisseaux spécialisés.',
      'À partir du plan de vol, associez chaque astronaute à sa cible, son module et son rang de lancement.',
      'Le centre de contrôle doit vérifier l’affectation complète de l’équipage avant le décollage.',
    ],
    scales: [
      { name: 'Lancement', phraseName: 'rang de lancement', beforeVerb: 'décolle avant', adjBeforeVerb: 'décolle juste avant', items: ['Vol 1', 'Vol 2', 'Vol 3', 'Vol 4', 'Vol 5'] },
      { name: 'Durée', phraseName: 'durée de mission', beforeVerb: 'vole moins longtemps que', adjBeforeVerb: 'vole 1 mois de moins que', items: ['2 mois', '3 mois', '4 mois', '5 mois', '6 mois'] },
      { name: 'Mois', phraseName: 'mois de départ', beforeVerb: 'part avant', adjBeforeVerb: 'part le mois avant', items: ['Mars', 'Avril', 'Mai', 'Juin', 'Juillet'] },
    ],
    catAOptions: [
      { name: 'Astre', phraseName: 'destination', items: ['Europe', 'Lune', 'Mars', 'Mercure', 'Titan'] },
      { name: 'Mission', phraseName: 'objectif', items: ['Carto', 'Forage', 'Météo', 'Photos', 'Relais'] },
    ],
    catBOptions: [
      { name: 'Vaisseau', phraseName: 'vaisseau', items: ['Ariane', 'Comète', 'Étoile', 'Orion', 'Zéphyr'] },
      { name: 'Poste', phraseName: 'rôle à bord', items: ['Botaniste', 'Capitaine', 'Médecin', 'Pilote', 'Radio'] },
    ],
  },
  {
    theme: 'Nature',
    entityNoun: 'le naturaliste',
    titles: [
      'Sortie en réserve naturelle',
      'Carnet d’ornithologie',
      'Randonnée en forêt',
      'Faune des montagnes',
      'Observation à l’aube',
      'Sentiers botaniques',
      'Expédition dans le parc',
      'Refuges sauvages',
      'Inventaire de printemps',
      'Pistes animales',
    ],
    stories: [
      'Des naturalistes observent la faune et la flore dans différents secteurs d’un parc protégé.',
      'Retrouvez quel animal a été photographié par chaque observateur, dans quel milieu et à quelle heure.',
      'Les carnets de terrain permettent de reconstituer l’ensemble des observations de la matinée.',
    ],
    scales: [
      { name: 'Heure', phraseName: 'heure d’observation', beforeVerb: 'observe avant', adjBeforeVerb: 'observe une heure avant', items: ['6 h', '7 h', '8 h', '9 h', '10 h'] },
      { name: 'Altitude', phraseName: 'altitude', beforeVerb: 'est plus bas que', adjBeforeVerb: 'est 200 m sous', items: ['400 m', '600 m', '800 m', '1000 m', '1200 m'] },
      { name: 'Sentier', phraseName: 'sentier', beforeVerb: 'marche moins loin que', adjBeforeVerb: 'marche 2 km de moins que', items: ['4 km', '6 km', '8 km', '10 km', '12 km'] },
    ],
    catAOptions: [
      { name: 'Animal', phraseName: 'animal observé', items: ['Castor', 'Cerf', 'Chamois', 'Loutre', 'Renard'] },
      { name: 'Oiseau', phraseName: 'oiseau', items: ['Aigle', 'Faucon', 'Héron', 'Hibou', 'Mésange'] },
      { name: 'Arbre', phraseName: 'arbre étudié', items: ['Cèdre', 'Chêne', 'Érable', 'Hêtre', 'Sapin'] },
    ],
    catBOptions: [
      { name: 'Milieu', phraseName: 'milieu', items: ['Clairière', 'Étang', 'Falaise', 'Prairie', 'Rivière'] },
      { name: 'Matériel', phraseName: 'équipement', items: ['Boussole', 'Carnet', 'Jumelles', 'Loupe', 'Trépied'] },
    ],
  },
  {
    theme: 'Artisanat',
    entityNoun: 'l’artisan',
    titles: [
      'Marché des créateurs',
      'Atelier des métiers d’art',
      'Salon du fait-main',
      'Compagnons du village',
      'Stands de la place',
      'Foire d’automne',
      'Savoir-faire régionaux',
      'Journées du patrimoine',
      'Commandes sur mesure',
      'Exposition de la halle',
    ],
    stories: [
      'Sur la place du village, plusieurs artisans exposent leurs pièces uniques fabriquées à la main.',
      'Associez chaque artisan à son métier, son matériau principal et son emplacement sous la halle.',
      'Reconstituez le plan exact du marché artisanal grâce aux indications des organisateurs.',
    ],
    scales: [
      { name: 'Stand', phraseName: 'numéro de stand', beforeVerb: 'a un stand avant', adjBeforeVerb: 'est juste avant le stand de', items: ['Stand 1', 'Stand 2', 'Stand 3', 'Stand 4', 'Stand 5'] },
      { name: 'Prix', phraseName: 'tarif', beforeVerb: 'vend moins cher que', adjBeforeVerb: 'vend 15 € de moins que', items: ['30 €', '45 €', '60 €', '75 €', '90 €'] },
      { name: 'Expérience', phraseName: 'ancienneté', beforeVerb: 'a moins d’ancienneté que', adjBeforeVerb: 'a 2 ans de moins que', items: ['4 ans', '6 ans', '8 ans', '10 ans', '12 ans'] },
    ],
    catAOptions: [
      { name: 'Métier', phraseName: 'métier', items: ['Ébéniste', 'Forgeron', 'Potier', 'Relieur', 'Verrier'] },
      { name: 'Objet', phraseName: 'création', items: ['Bol', 'Carafe', 'Coffret', 'Lampe', 'Vase'] },
    ],
    catBOptions: [
      { name: 'Matière', phraseName: 'matériau', items: ['Argile', 'Chêne', 'Cuir', 'Cuivre', 'Lin'] },
      { name: 'Couleur', phraseName: 'teinte', items: ['Ambre', 'Écru', 'Indigo', 'Ocre', 'Olive'] },
    ],
  },
  {
    theme: 'Littérature',
    entityNoun: 'l’auteur',
    titles: [
      'Salon du livre',
      'Dédicaces à la librairie',
      'Prix du premier roman',
      'Rayons de la bibliothèque',
      'Rencontres littéraires',
      'Club de lecture',
      'Manuscrits sélectionnés',
      'Éditions de poche',
      'Cercle des poètes',
      'Nuit de la lecture',
    ],
    stories: [
      'Lors d’un salon du livre, plusieurs écrivains dédicacent leur dernier ouvrage dans des genres distincts.',
      'Retrouvez pour chaque auteur son genre littéraire, son éditeur et son horaire de dédicace.',
      'Les marque-pages du libraire contiennent tous les indices nécessaires pour reconstituer le programme.',
    ],
    scales: [
      { name: 'Dédicace', phraseName: 'horaire', beforeVerb: 'dédicace avant', adjBeforeVerb: 'dédicace une heure avant', items: ['10 h', '11 h', '14 h', '15 h', '16 h'] },
      { name: 'Pages', phraseName: 'nombre de pages', beforeVerb: 'est plus court que', adjBeforeVerb: 'a 50 pages de moins que', items: ['150 p.', '200 p.', '250 p.', '300 p.', '350 p.'] },
      { name: 'Rayon', phraseName: 'étagère', beforeVerb: 'est classé avant', adjBeforeVerb: 'est juste avant', items: ['Rayon A', 'Rayon B', 'Rayon C', 'Rayon D', 'Rayon E'] },
    ],
    catAOptions: [
      { name: 'Genre', phraseName: 'genre', items: ['Conte', 'Essai', 'Poésie', 'Polar', 'Roman'] },
      { name: 'Thème', phraseName: 'thème', items: ['Histoire', 'Mer', 'Montagne', 'Mystère', 'Voyage'] },
    ],
    catBOptions: [
      { name: 'Éditeur', phraseName: 'maison d’édition', items: ['Aurore', 'Boussole', 'Encre', 'Horizon', 'Plume'] },
      { name: 'Couverture', phraseName: 'couleur', items: ['Bordeaux', 'Crème', 'Marine', 'Sable', 'Sapin'] },
    ],
  },
  {
    theme: 'Histoire',
    entityNoun: 'l’historien',
    titles: [
      'Exposition au château',
      'Trésors des civilisations',
      'Visite guidée des siècles',
      'Archives royales',
      'Fouilles archéologiques',
      'Galerie des époques',
      'Mémoires de pierre',
      'Monuments de France',
      'Conférences d’histoire',
      'Salle des manuscrits',
    ],
    stories: [
      'Des historiens présentent chacun une période, un vestige remarquable et une salle d’exposition.',
      'Reliez chaque conférencier à sa spécialité historique, son objet d’étude et sa salle.',
      'À l’aide du catalogue du musée, reconstituez le parcours complet de l’exposition.',
    ],
    scales: [
      { name: 'Salle', phraseName: 'salle', beforeVerb: 'se situe avant', adjBeforeVerb: 'est juste avant', items: ['Salle 1', 'Salle 2', 'Salle 3', 'Salle 4', 'Salle 5'] },
      { name: 'Visite', phraseName: 'visite guidée', beforeVerb: 'commence avant', adjBeforeVerb: 'commence 30 min avant', items: ['10 h', '10 h 30', '11 h', '11 h 30', '12 h'] },
      { name: 'Vitrine', phraseName: 'vitrine', beforeVerb: 'précède', adjBeforeVerb: 'est juste avant', items: ['Vitrine 1', 'Vitrine 2', 'Vitrine 3', 'Vitrine 4', 'Vitrine 5'] },
    ],
    catAOptions: [
      { name: 'Époque', phraseName: 'période', items: ['Antiquité', 'Baroque', 'Moyen Âge', 'Préhist.', 'Renaiss.'] },
      { name: 'Peuple', phraseName: 'civilisation', items: ['Celtes', 'Égypte', 'Grèce', 'Incas', 'Vikings'] },
    ],
    catBOptions: [
      { name: 'Objet', phraseName: 'vestige', items: ['Amphore', 'Blason', 'Couronne', 'Épée', 'Parchemin'] },
      { name: 'Site', phraseName: 'monument', items: ['Abbaye', 'Château', 'Dolmen', 'Donjon', 'Temple'] },
    ],
  },
  {
    theme: 'Mer',
    entityNoun: 'le capitaine',
    titles: [
      'Escales au vieux port',
      'Voiliers de la régate',
      'Phares de l’Atlantique',
      'Journal de navigation',
      'Flotte de plaisance',
      'Départ au large',
      'Mouillages abrités',
      'Marées d’équinoxe',
      'Course au grand large',
      'Pontons du port',
    ],
    stories: [
      'Plusieurs capitaines amarrent leur bateau sur les différents pontons du port avant le lever du vent.',
      'Retrouvez pour chaque capitaine le type d’embarcation, le port d’attache et le numéro de ponton.',
      'La capitainerie a besoin de vous pour reconstituer le registre complet des navires.',
    ],
    scales: [
      { name: 'Ponton', phraseName: 'ponton', beforeVerb: 'est amarré avant', adjBeforeVerb: 'est juste avant', items: ['Quai 1', 'Quai 2', 'Quai 3', 'Quai 4', 'Quai 5'] },
      { name: 'Départ', phraseName: 'heure d’appareillage', beforeVerb: 'appareille avant', adjBeforeVerb: 'appareille une heure avant', items: ['6 h', '7 h', '8 h', '9 h', '10 h'] },
      { name: 'Longueur', phraseName: 'longueur', beforeVerb: 'est plus court que', adjBeforeVerb: 'mesure 2 m de moins que', items: ['6 m', '8 m', '10 m', '12 m', '14 m'] },
    ],
    catAOptions: [
      { name: 'Bateau', phraseName: 'embarcation', items: ['Barque', 'Catamaran', 'Goélette', 'Voilier', 'Yacht'] },
      { name: 'Cap', phraseName: 'destination', items: ['Brest', 'Cherbourg', 'La Rochelle', 'Marseille', 'Saint-Malo'] },
    ],
    catBOptions: [
      { name: 'Voile', phraseName: 'couleur de voile', items: ['Blanche', 'Bleue', 'Corail', 'Jaune', 'Rayée'] },
      { name: 'Pavillon', phraseName: 'emblème', items: ['Ancre', 'Dauphin', 'Étoile', 'Mouette', 'Phare'] },
    ],
  },
  {
    theme: 'Montagne',
    entityNoun: 'le randonneur',
    titles: [
      'Refuges des sommets',
      'Ascension matinale',
      'Tour du massif',
      'Sentiers d’altitude',
      'Hiver en station',
      'Cordées alpines',
      'Cols pyrénéens',
      'Chalet d’alpage',
      'Traversée des crêtes',
      'Bivouac sous les étoiles',
    ],
    stories: [
      'Des randonneurs partent à l’assaut de différents sommets avec chacun un itinéraire et une halte propres.',
      'Reconstituez l’étape de chaque randonneur : sommet visé, refuge et heure de départ.',
      'Les guides de montagne ont laissé plusieurs indices permettant de retrouver le programme de chacun.',
    ],
    scales: [
      { name: 'Départ', phraseName: 'heure de départ', beforeVerb: 'part avant', adjBeforeVerb: 'part 30 min avant', items: ['6 h', '6 h 30', '7 h', '7 h 30', '8 h'] },
      { name: 'Dénivelé', phraseName: 'dénivelé', beforeVerb: 'monte moins haut que', adjBeforeVerb: 'grimpe 200 m de moins que', items: ['400 m', '600 m', '800 m', '1000 m', '1200 m'] },
      { name: 'Étape', phraseName: 'numéro d’étape', beforeVerb: 'arrive avant', adjBeforeVerb: 'précède immédiatement', items: ['Jour 1', 'Jour 2', 'Jour 3', 'Jour 4', 'Jour 5'] },
    ],
    catAOptions: [
      { name: 'Massif', phraseName: 'massif', items: ['Alpes', 'Jura', 'Pyrénées', 'Vercors', 'Vosges'] },
      { name: 'Activité', phraseName: 'activité', items: ['Escalade', 'Luge', 'Raquettes', 'Ski', 'Trail'] },
    ],
    catBOptions: [
      { name: 'Refuge', phraseName: 'refuge', items: ['Chamois', 'Edelweiss', 'Glacier', 'Marmotte', 'Mélèze'] },
      { name: 'Collation', phraseName: 'casse-croûte', items: ['Abricots', 'Chocolat', 'Comté', 'Noix', 'Pomme'] },
    ],
  },
  {
    theme: 'Jardinage',
    entityNoun: 'le jardinier',
    titles: [
      'Concours des jardins fleuris',
      'Potager partagé',
      'Serre botanique',
      'Semis de printemps',
      'Récoltes d’été',
      'Allées du parc',
      'Pépinière du village',
      'Bouquets du dimanche',
      'Parcelles familiales',
      'Fête des plantes',
    ],
    stories: [
      'Dans un jardin partagé, chaque jardinier cultive une plante fétiche sur sa parcelle numérotée.',
      'Retrouvez qui entretient quelle parcelle, quelle variété y pousse et quel outil favori est utilisé.',
      'À partir du carnet d’arrosage, reconstituez l’organisation complète du potager.',
    ],
    scales: [
      { name: 'Parcelle', phraseName: 'parcelle', beforeVerb: 'cultive avant', adjBeforeVerb: 'voisine à gauche de', items: ['Lot 1', 'Lot 2', 'Lot 3', 'Lot 4', 'Lot 5'] },
      { name: 'Mois', phraseName: 'mois de semis', beforeVerb: 'sème avant', adjBeforeVerb: 'sème le mois avant', items: ['Février', 'Mars', 'Avril', 'Mai', 'Juin'] },
      { name: 'Surface', phraseName: 'surface', beforeVerb: 'a moins d’espace que', adjBeforeVerb: 'a 5 m² de moins que', items: ['10 m²', '15 m²', '20 m²', '25 m²', '30 m²'] },
    ],
    catAOptions: [
      { name: 'Fleur', phraseName: 'fleur', items: ['Dahlia', 'Iris', 'Lavande', 'Rose', 'Tulipe'] },
      { name: 'Légume', phraseName: 'légume', items: ['Carotte', 'Fenouil', 'Haricot', 'Radis', 'Tomate'] },
    ],
    catBOptions: [
      { name: 'Outil', phraseName: 'outil', items: ['Arrosoir', 'Bêche', 'Pelle', 'Râteau', 'Sécateur'] },
      { name: 'Pot', phraseName: 'contenant', items: ['Bac', 'Bocal', 'Caisse', 'Jarre', 'Panier'] },
    ],
  },
  {
    theme: 'Architecture',
    entityNoun: 'l’architecte',
    titles: [
      'Projets de la ville',
      'Concours d’urbanisme',
      'Rénovation du quartier',
      'Nouvelles façades',
      'Esquisses sur plans',
      'Ponts et passerelles',
      'Maisons écologiques',
      'Bâtiments culturels',
      'Maquettes en vitrine',
      'Prix d’architecture',
    ],
    stories: [
      'Cinq architectes soumettent chacun un projet original pour réaménager différents quartiers.',
      'Associez chaque architecte à son type d’édifice, son matériau principal et son rang de présentation.',
      'Retrouvez le détail de chaque dossier grâce aux remarques du jury d’urbanisme.',
    ],
    scales: [
      { name: 'Dossier', phraseName: 'numéro de dossier', beforeVerb: 'présente avant', adjBeforeVerb: 'présente juste avant', items: ['N° 1', 'N° 2', 'N° 3', 'N° 4', 'N° 5'] },
      { name: 'Hauteur', phraseName: 'hauteur', beforeVerb: 'est moins haut que', adjBeforeVerb: 'mesure 4 m de moins que', items: ['8 m', '12 m', '16 m', '20 m', '24 m'] },
      { name: 'Livraison', phraseName: 'année de livraison', beforeVerb: 'est livré avant', adjBeforeVerb: 'est livré un an avant', items: ['2026', '2027', '2028', '2029', '2030'] },
    ],
    catAOptions: [
      { name: 'Édifice', phraseName: 'édifice', items: ['École', 'Halle', 'Mairie', 'Musée', 'Théâtre'] },
      { name: 'Style', phraseName: 'élément phare', items: ['Arcade', 'Dôme', 'Patio', 'Rotonde', 'Verrière'] },
    ],
    catBOptions: [
      { name: 'Matériau', phraseName: 'matériau', items: ['Ardoise', 'Bois', 'Brique', 'Granit', 'Verre'] },
      { name: 'Quartier', phraseName: 'quartier', items: ['Centre', 'Gare', 'Nord', 'Parc', 'Port'] },
    ],
  },
  {
    theme: 'Théâtre',
    entityNoun: 'le comédien',
    titles: [
      'Saison du grand théâtre',
      'Lever de rideau',
      'Loges des artistes',
      'Troupe en tournée',
      'Répétitions de la pièce',
      'Festival d’Avignon',
      'Soirée des Molières',
      'Costumes et décors',
      'Entrée en scène',
      'Spectacles d’hiver',
    ],
    stories: [
      'Avant les trois coups, chaque comédien occupe une loge numérotée et prépare un rôle différent.',
      'Reconstituez la distribution complète : comédien, personnage, accessoire et loge.',
      'Les feuilles de service du metteur en scène livrent tous les indices pour résoudre l’énigme.',
    ],
    scales: [
      { name: 'Loge', phraseName: 'loge', beforeVerb: 'occupe une loge avant', adjBeforeVerb: 'est juste avant la loge de', items: ['Loge 1', 'Loge 2', 'Loge 3', 'Loge 4', 'Loge 5'] },
      { name: 'Acte', phraseName: 'acte d’entrée', beforeVerb: 'entre en scène avant', adjBeforeVerb: 'entre juste avant', items: ['Acte I', 'Acte II', 'Acte III', 'Acte IV', 'Acte V'] },
      { name: 'Date', phraseName: 'soir de représentation', beforeVerb: 'joue avant', adjBeforeVerb: 'joue la veille de', items: ['Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] },
    ],
    catAOptions: [
      { name: 'Rôle', phraseName: 'rôle', items: ['Capitaine', 'Duc', 'Juge', 'Poète', 'Servant'] },
      { name: 'Pièce', phraseName: 'registre', items: ['Comédie', 'Drame', 'Fable', 'Farce', 'Satire'] },
    ],
    catBOptions: [
      { name: 'Objet', phraseName: 'accessoire', items: ['Canne', 'Cape', 'Éventail', 'Lanterne', 'Masque'] },
      { name: 'Costume', phraseName: 'couleur', items: ['Argent', 'Carmin', 'Émeraude', 'Or', 'Pourpre'] },
    ],
  },
  {
    theme: 'Musées',
    entityNoun: 'le conservateur',
    titles: [
      'Nuit des musées',
      'Galerie des tableaux',
      'Nouvelles acquisitions',
      'Restauration d’œuvres',
      'Exposition temporaire',
      'Salle des sculptures',
      'Cabinet de curiosités',
      'Prêts internationaux',
      'Collection permanente',
      'Vernissage du soir',
    ],
    stories: [
      'Plusieurs conservateurs préparent le vernissage en installant des œuvres variées dans la grande galerie.',
      'Retrouvez quelle œuvre est supervisée par chaque conservateur, son courant artistique et son emplacement.',
      'Utilisez les fiches d’inventaire pour rétablir l’accrochage exact de l’exposition.',
    ],
    scales: [
      { name: 'Mur', phraseName: 'numéro d’accrochage', beforeVerb: 'est exposé avant', adjBeforeVerb: 'est juste avant', items: ['N° 1', 'N° 2', 'N° 3', 'N° 4', 'N° 5'] },
      { name: 'Siècle', phraseName: 'époque', beforeVerb: 'est antérieur à', adjBeforeVerb: 'précède d’un siècle', items: ['XVIe s.', 'XVIIe s.', 'XVIIIe s.', 'XIXe s.', 'XXe s.'] },
      { name: 'Étage', phraseName: 'niveau', beforeVerb: 'est à un niveau inférieur à', adjBeforeVerb: 'est juste sous', items: ['Sous-sol', 'RDC', '1er ét.', '2e ét.', '3e ét.'] },
    ],
    catAOptions: [
      { name: 'Œuvre', phraseName: 'type d’œuvre', items: ['Buste', 'Fresque', 'Gravure', 'Portrait', 'Statue'] },
      { name: 'Sujet', phraseName: 'motif', items: ['Fleurs', 'Forêt', 'Marine', 'Nature', 'Ville'] },
    ],
    catBOptions: [
      { name: 'Technique', phraseName: 'technique', items: ['Aquarelle', 'Bronze', 'Fusain', 'Huile', 'Marbre'] },
      { name: 'Origine', phraseName: 'école', items: ['Espagne', 'Flandre', 'France', 'Italie', 'Japon'] },
    ],
  },
  {
    theme: 'Festivals',
    entityNoun: 'le bénévole',
    titles: [
      'Fête du village',
      'Carnaval de printemps',
      'Nuit des lanternes',
      'Kermesse des écoles',
      'Festival des arts de rue',
      'Marché de Noël',
      'Rencontres estivales',
      'Fête de la musique',
      'Brocante du dimanche',
      'Pique-nique géant',
    ],
    stories: [
      'Pour organiser la grande fête annuelle, chaque bénévole tient une animation différente sur un créneau précis.',
      'Retrouvez qui s’occupe de quel atelier, sur quelle place et à quelle heure.',
      'Le planning général a été égaré : reconstituez-le intégralement grâce aux messages de l’équipe.',
    ],
    scales: [
      { name: 'Créneau', phraseName: 'créneau', beforeVerb: 'commence avant', adjBeforeVerb: 'commence une heure avant', items: ['13 h', '14 h', '15 h', '16 h', '17 h'] },
      { name: 'Jour', phraseName: 'jour', beforeVerb: 'a lieu avant', adjBeforeVerb: 'a lieu la veille de', items: ['Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] },
      { name: 'Zone', phraseName: 'secteur', beforeVerb: 'précède', adjBeforeVerb: 'est juste avant', items: ['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5'] },
    ],
    catAOptions: [
      { name: 'Atelier', phraseName: 'animation', items: ['Cirque', 'Contes', 'Danse', 'Magie', 'Origami'] },
      { name: 'Stand', phraseName: 'stand', items: ['Crêpes', 'Gaufres', 'Glaces', 'Jus', 'Popcorn'] },
    ],
    catBOptions: [
      { name: 'Lieu', phraseName: 'emplacement', items: ['Esplanade', 'Halle', 'Jardin', 'Kiosque', 'Parvis'] },
      { name: 'Badge', phraseName: 'couleur de badge', items: ['Bleu', 'Jaune', 'Orange', 'Rouge', 'Vert'] },
    ],
  },
  {
    theme: 'Jeux',
    entityNoun: 'le joueur',
    titles: [
      'Soirée jeux de société',
      'Tournoi de la ludothèque',
      'Championnat de logique',
      'Club des stratèges',
      'Tables de jeux d’hiver',
      'Défi des casse-têtes',
      'Festival ludique',
      'Partie entre amis',
      'Coupe des énigmes',
      'Rencontres sur plateaux',
    ],
    stories: [
      'À la ludothèque, plusieurs joueurs s’affrontent sur différents jeux de société au fil de la soirée.',
      'Déterminez quel jeu a choisi chaque joueur, sa boisson et son rang à l’issue du tournoi.',
      'Grâce aux feuilles de score, reconstituez l’ensemble de la soirée jeux.',
    ],
    scales: [
      { name: 'Rang', phraseName: 'classement', beforeVerb: 'termine devant', adjBeforeVerb: 'termine juste devant', items: ['1er', '2e', '3e', '4e', '5e'] },
      { name: 'Table', phraseName: 'table de jeu', beforeVerb: 'joue avant la table de', adjBeforeVerb: 'est à la table avant', items: ['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Table 5'] },
      { name: 'Manche', phraseName: 'horaire de partie', beforeVerb: 'joue avant', adjBeforeVerb: 'joue juste avant', items: ['18 h', '19 h', '20 h', '21 h', '22 h'] },
    ],
    catAOptions: [
      { name: 'Jeu', phraseName: 'jeu préféré', items: ['Bridge', 'Dames', 'Échecs', 'Go', 'Tarot'] },
      { name: 'Casse-tête', phraseName: 'épreuve', items: ['Dominos', 'Hashi', 'Mots', 'Puzzle', 'Sudoku'] },
    ],
    catBOptions: [
      { name: 'Pion', phraseName: 'couleur de pion', items: ['Blanc', 'Bleu', 'Noir', 'Rouge', 'Vert'] },
      { name: 'Boisson', phraseName: 'boisson', items: ['Café', 'Chocolat', 'Limonade', 'Sirop', 'Tisane'] },
    ],
  },
];

function buildScenarios(): LogigrammeScenario[] {
  const scenarios: LogigrammeScenario[] = [];
  let idx = 0;

  for (const t of THEMES) {
    for (let v = 0; v < 10; v++) {
      idx++;
      const scale = t.scales[v % t.scales.length];
      const names = NAME_POOLS[(idx - 1) % NAME_POOLS.length];
      const catA = t.catAOptions[v % t.catAOptions.length];
      const catB = t.catBOptions[Math.floor(v / t.catAOptions.length) % t.catBOptions.length];

      const id = `sc-${String(idx).padStart(3, '0')}`;
      const title = t.titles[v];
      const story = t.stories[v % t.stories.length];

      scenarios.push({
        id,
        theme: t.theme,
        title,
        story,
        entityNoun: t.entityNoun,
        categories: [
          {
            name: scale.name,
            phraseName: scale.phraseName,
            ordered: true,
            beforeVerb: scale.beforeVerb,
            adjBeforeVerb: scale.adjBeforeVerb,
            items: scale.items,
          },
          {
            name: 'Prénom',
            phraseName: 'prénom',
            items: names,
          },
          {
            name: catA.name,
            phraseName: catA.phraseName,
            items: catA.items,
          },
          {
            name: catB.name,
            phraseName: catB.phraseName,
            items: catB.items,
          },
        ],
      });
    }
  }

  return scenarios;
}

const scenarios = buildScenarios();
const outPath = path.resolve(import.meta.dirname, '../data/scenarios.json');
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      license: 'Apache-2.0',
      count: scenarios.length,
      scenarios,
    },
    null,
    2
  ) + '\n',
  'utf-8'
);
console.log(`Généré ${scenarios.length} scénarios distincts dans ${outPath}`);
