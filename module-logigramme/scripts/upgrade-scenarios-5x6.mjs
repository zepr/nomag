/**
 * Enrichit les 200 scénarios de module-logigramme/data/scenarios.json
 * vers 5 catégories × 6 éléments (tout en préservant intégralement les
 * 4 premières catégories et leurs 5 premiers éléments pour les niveaux 1..3).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCENARIOS_PATH = path.resolve(__dirname, '../data/scenarios.json');

// 6e prénom distinct à ajouter selon les prénoms déjà présents
const EXTRA_NAMES = [
  'Baptiste', 'Clémence', 'Dorian', 'Éléonore', 'Flavio', 'Gaspard', 'Héloïse',
  'Ibrahim', 'Joachim', 'Klara', 'Léonard', 'Mélusine', 'Nils', 'Olympe',
  'Pacôme', 'Quitterie', 'Ronan', 'Sixtine', 'Tilio', 'Ursule', 'Valère',
  'Ysaline', 'Zéphyr', 'Ambroise', 'Bérénice', 'Côme', 'Daphné', 'Évariste',
];

// Extension exacte du 6e élément pour chaque liste de 5 éléments existante
const SIXTH_ITEM_BY_KEY = {
  // Ordered scales
  '7 h|8 h|9 h|10 h|11 h': '12 h',
  '2 jours|3 jours|4 jours|5 jours|6 jours': '7 jours',
  'Lundi|Mardi|Mercredi|Jeudi|Vendredi': 'Samedi',
  '150 €|250 €|350 €|450 €|550 €': '650 €',
  '1er|2e|3e|4e|5e': '6e',
  '15 min|25 min|35 min|45 min|55 min': '65 min',
  'Table 1|Table 2|Table 3|Table 4|Table 5': 'Table 6',
  '18 h|19 h|20 h|21 h|22 h': '23 h',
  'RDC|1er ét.|2e ét.|3e ét.|4e ét.': '5e ét.',
  'N° 10|N° 20|N° 30|N° 40|N° 50': 'N° 60',
  '70 pts|75 pts|80 pts|85 pts|90 pts': '95 pts',
  '17 h|18 h|19 h|20 h|21 h': '22 h',
  '10 min|15 min|20 min|25 min|30 min': '35 min',
  '14 h|16 h|18 h|20 h|22 h': 'Minuit',
  '2021|2022|2023|2024|2025': '2026',
  'Salle 1|Salle 2|Salle 3|Salle 4|Salle 5': 'Salle 6',
  '9 h|10 h|11 h|14 h|15 h': '16 h',
  'Labo 1|Labo 2|Labo 3|Labo 4|Labo 5': 'Labo 6',
  '2018|2019|2020|2021|2022': '2023',
  'Vol 1|Vol 2|Vol 3|Vol 4|Vol 5': 'Vol 6',
  '2 mois|3 mois|4 mois|5 mois|6 mois': '7 mois',
  'Mars|Avril|Mai|Juin|Juillet': 'Août',
  '6 h|7 h|8 h|9 h|10 h': '11 h',
  '400 m|600 m|800 m|1000 m|1200 m': '1400 m',
  '4 km|6 km|8 km|10 km|12 km': '14 km',
  'Stand 1|Stand 2|Stand 3|Stand 4|Stand 5': 'Stand 6',
  '30 €|45 €|60 €|75 €|90 €': '105 €',
  '4 ans|6 ans|8 ans|10 ans|12 ans': '14 ans',
  '10 h|11 h|14 h|15 h|16 h': '17 h',
  '150 p.|200 p.|250 p.|300 p.|350 p.': '400 p.',
  'Rayon A|Rayon B|Rayon C|Rayon D|Rayon E': 'Rayon F',
  '10 h|10 h 30|11 h|11 h 30|12 h': '12 h 30',
  'Vitrine 1|Vitrine 2|Vitrine 3|Vitrine 4|Vitrine 5': 'Vitrine 6',
  'Quai 1|Quai 2|Quai 3|Quai 4|Quai 5': 'Quai 6',
  '6 m|8 m|10 m|12 m|14 m': '16 m',
  '6 h|6 h 30|7 h|7 h 30|8 h': '8 h 30',
  'Jour 1|Jour 2|Jour 3|Jour 4|Jour 5': 'Jour 6',
  'Lot 1|Lot 2|Lot 3|Lot 4|Lot 5': 'Lot 6',
  'Février|Mars|Avril|Mai|Juin': 'Juillet',
  '10 m²|15 m²|20 m²|25 m²|30 m²': '35 m²',
  'N° 1|N° 2|N° 3|N° 4|N° 5': 'N° 6',
  '8 m|12 m|16 m|20 m|24 m': '28 m',
  '2026|2027|2028|2029|2030': '2031',
  'Loge 1|Loge 2|Loge 3|Loge 4|Loge 5': 'Loge 6',
  'Acte I|Acte II|Acte III|Acte IV|Acte V': 'Épilogue',
  'Mardi|Mercredi|Jeudi|Vendredi|Samedi': 'Dimanche',
  'XVIe s.|XVIIe s.|XVIIIe s.|XIXe s.|XXe s.': 'XXIe s.',
  'Sous-sol|RDC|1er ét.|2e ét.|3e ét.': '4e ét.',
  '13 h|14 h|15 h|16 h|17 h': '18 h',
  'Mercredi|Jeudi|Vendredi|Samedi|Dimanche': 'Lundi',
  'Zone 1|Zone 2|Zone 3|Zone 4|Zone 5': 'Zone 6',

  // Non-ordered categories
  'Annecy|Biarritz|Colmar|Lille|Nîmes': 'Tours',
  'Avion|Bus|Train|Vélo|Voiture': 'Ferry',
  'Grèce|Irlande|Italie|Norvège|Portugal': 'Suède',
  'Alsace|Bretagne|Corse|Jura|Savoie': 'Provence',
  'Crète|Malte|Oléron|Ré|Sicile': 'Chypre',
  'Auberge|Chalet|Gîte|Hôtel|Tente': 'Cabane',
  'Affiche|Aimant|Carnet|Mug|Savon': 'Carte',
  'Gratin|Quiche|Risotto|Tajine|Velouté': 'Ragoût',
  'Basilic|Cumin|Menthe|Safran|Thym': 'Romarin',
  'Clafoutis|Éclair|Flan|Opéra|Tarte': 'Sorbet',
  'Brie|Comté|Reblochon|Roquefort|Tomme': 'Cantal',
  'Cidre|Eau|Infusion|Jus|Thé': 'Café',
  'Abricot|Cerise|Figue|Poire|Prune': 'Pêche',
  'Bureau|Cave|Cuisine|Jardin|Salon': 'Grenier',
  'Bague|Clé|Foulard|Lettre|Montre': 'Carnet',
  'Banque|Gare|Musée|Parc|Théâtre': 'Port',
  'Avocat|Gardien|Majordome|Notaire|Peintre': 'Médecin',
  'Chapeau|Gants|Lunettes|Parapluie|Valise': 'Écharpe',
  'Beige|Bleu|Gris|Noir|Vert': 'Bordeaux',
  'Aviron|Escrime|Judo|Natation|Tennis': 'Tir',
  'Blanc|Bleu|Jaune|Rouge|Vert': 'Orange',
  'Bordeaux|Lyon|Nantes|Rennes|Toulouse': 'Nice',
  'Course|Disque|Haies|Perche|Relais': 'Saut',
  'Bronze|Coupe|Diplôme|Fanion|Or': 'Argent',
  'Gazon|Glace|Parquet|Piste|Sable': 'Terre',
  'Flûte|Guitare|Harpe|Piano|Violon': 'Cello',
  'Atrium|Kiosque|Opéra|Parvis|Studio': 'Théâtre',
  'Blues|Classique|Folk|Jazz|Rock': 'Soul',
  'Alto|Cor|Hautbois|Orgue|Saxo': 'Trompette',
  'Adagio|Allegro|Andante|Largo|Presto': 'Vivace',
  'Blazer|Chemise|Gilet|Robe|Veste': 'Smoking',
  'Action|Comédie|Drame|Polar|Sci-fi': 'Western',
  'Caméra|Étoile|Palme|Plume|Trophée': 'César',
  'Animé|Court|Docu|Muet|Série': 'Long',
  'Belgique|Canada|Espagne|France|Japon': 'Italie',
  'Désert|Forêt|Île|Neige|Ville': 'Océan',
  'Biologie|Chimie|Géologie|Optique|Physique': 'Botanique',
  'Balance|Laser|Loupe|Prisme|Sonde': 'Capteur',
  'Atomes|Climat|Corail|Glaciers|Ondes': 'Étoiles',
  'Grenoble|Lille|Montpellier|Nice|Strasbourg': 'Nantes',
  'Europe|Lune|Mars|Mercure|Titan': 'Vénus',
  'Ariane|Comète|Étoile|Orion|Zéphyr': 'Pégase',
  'Carto|Forage|Météo|Photos|Relais': 'Analyse',
  'Botaniste|Capitaine|Médecin|Pilote|Radio': 'Ingénieur',
  'Castor|Cerf|Chamois|Loutre|Renard': 'Lynx',
  'Clairière|Étang|Falaise|Prairie|Rivière': 'Marais',
  'Aigle|Faucon|Héron|Hibou|Mésange': 'Pic-vert',
  'Cèdre|Chêne|Érable|Hêtre|Sapin': 'Bouleau',
  'Boussole|Carnet|Jumelles|Loupe|Trépied': 'Carte',
  'Ébéniste|Forgeron|Potier|Relieur|Verrier': 'Tisserand',
  'Argile|Chêne|Cuir|Cuivre|Lin': 'Laine',
  'Bol|Carafe|Coffret|Lampe|Vase': 'Plateau',
  'Ambre|Écru|Indigo|Ocre|Olive': 'Sable',
  'Conte|Essai|Poésie|Polar|Roman': 'Théâtre',
  'Aurore|Boussole|Encre|Horizon|Plume': 'Folio',
  'Histoire|Mer|Montagne|Mystère|Voyage': 'Forêt',
  'Bordeaux|Crème|Marine|Sable|Sapin': 'Ocre',
  'Antiquité|Baroque|Moyen Âge|Préhist.|Renaiss.': 'Moderne',
  'Amphore|Blason|Couronne|Épée|Parchemin': 'Sceau',
  'Celtes|Égypte|Grèce|Incas|Vikings': 'Romains',
  'Abbaye|Château|Dolmen|Donjon|Temple': 'Bastion',
  'Barque|Catamaran|Goélette|Voilier|Yacht': 'Sloop',
  'Blanche|Bleue|Corail|Jaune|Rayée': 'Verte',
  'Brest|Cherbourg|La Rochelle|Marseille|Saint-Malo': 'Toulon',
  'Ancre|Dauphin|Étoile|Mouette|Phare': 'Compas',
  'Alpes|Jura|Pyrénées|Vercors|Vosges': 'Cévennes',
  'Chamois|Edelweiss|Glacier|Marmotte|Mélèze': 'Sommets',
  'Escalade|Luge|Raquettes|Ski|Trail': 'Bivouac',
  'Abricots|Chocolat|Comté|Noix|Pomme': 'Miel',
  'Dahlia|Iris|Lavande|Rose|Tulipe': 'Pivoine',
  'Arrosoir|Bêche|Pelle|Râteau|Sécateur': 'Binette',
  'Carotte|Fenouil|Haricot|Radis|Tomate': 'Poireau',
  'Bac|Bocal|Caisse|Jarre|Panier': 'Vase',
  'École|Halle|Mairie|Musée|Théâtre': 'Opéra',
  'Ardoise|Bois|Brique|Granit|Verre': 'Pierre',
  'Arcade|Dôme|Patio|Rotonde|Verrière': 'Loggia',
  'Centre|Gare|Nord|Parc|Port': 'Sud',
  'Capitaine|Duc|Juge|Poète|Servant': 'Reine',
  'Canne|Cape|Éventail|Lanterne|Masque': 'Plume',
  'Comédie|Drame|Fable|Farce|Satire': 'Tragédie',
  'Argent|Carmin|Émeraude|Or|Pourpre': 'Saphir',
  'Buste|Fresque|Gravure|Portrait|Statue': 'Mosaïque',
  'Aquarelle|Bronze|Fusain|Huile|Marbre': 'Pastel',
  'Fleurs|Forêt|Marine|Nature|Ville': 'Nuit',
  'Espagne|Flandre|France|Italie|Japon': 'Grèce',
  'Cirque|Contes|Danse|Magie|Origami': 'Chant',
  'Esplanade|Halle|Jardin|Kiosque|Parvis': 'Théâtre',
  'Crêpes|Gaufres|Glaces|Jus|Popcorn': 'Churros',
  'Bleu|Jaune|Orange|Rouge|Vert': 'Violet',
  'Bridge|Dames|Échecs|Go|Tarot': 'Belote',
  'Dominos|Hashi|Mots|Puzzle|Sudoku': 'Kakuro',
  'Blanc|Bleu|Noir|Rouge|Vert': 'Jaune',
  'Café|Chocolat|Limonade|Sirop|Tisane': 'Thé',
};

// 5e catégorie thématique dédiée (6 items courts, jamais redondante avec les 4 autres)
const FIFTH_CATEGORY_BY_THEME = {
  Voyages: { name: 'Bagage', phraseName: 'bagage', items: ['Cabas', 'Coffre', 'Mallette', 'Polochon', 'Sac à dos', 'Valise'] },
  Gastronomie: { name: 'Préparation', phraseName: 'mode de préparation', items: ['Braisé', 'Fumé', 'Grillé', 'Mijoté', 'Rôti', 'Vapeur'] },
  Enquêtes: { name: 'Météo', phraseName: 'météo observée', items: ['Averse', 'Brouillard', 'Bruine', 'Givre', 'Orage', 'Vent'] },
  Sport: { name: 'Équipement', phraseName: 'équipement', items: ['Bandeau', 'Casque', 'Chrono', 'Gourde', 'Sac', 'Serviette'] },
  Musique: { name: 'Nuance', phraseName: 'nuance musicale', items: ['Forte', 'Legato', 'Mezzo', 'Piano', 'Sforzando', 'Staccato'] },
  Cinéma: { name: 'Bande-son', phraseName: 'ambiance sonore', items: ['Chœur', 'Cordes', 'Cuivres', 'Électro', 'Jazz', 'Solo'] },
  Sciences: { name: 'Revue', phraseName: 'revue scientifique', items: ['Atome', 'Cosmos', 'Horizon', 'Nature', 'Prisme', 'Vecteur'] },
  Espace: { name: 'Orbite', phraseName: 'type d’orbite', items: ['Basse', 'Elliptique', 'Haute', 'Lagrang.', 'Polaire', 'Solaire'] },
  Nature: { name: 'Saison', phraseName: 'période d’observation', items: ['Aube', 'Automne', 'Crépusc.', 'Été', 'Hiver', 'Printemps'] },
  Artisanat: { name: 'Finition', phraseName: 'finition', items: ['Brossé', 'Ciré', 'Émaillé', 'Gravé', 'Poli', 'Verni'] },
  Littérature: { name: 'Reliure', phraseName: 'reliure', items: ['Broché', 'Cartonné', 'Cuir', 'Doré', 'Poche', 'Toilé'] },
  Histoire: { name: 'Matière', phraseName: 'matière d’origine', items: ['Argent', 'Bronze', 'Ivoires', 'Or', 'Pierre', 'Terre'] },
  Mer: { name: 'Vent', phraseName: 'vent dominant', items: ['Alizé', 'Brise', 'Mistral', 'Noroi', 'Sirocco', 'Tramont.'] },
  Montagne: { name: 'Équipement', phraseName: 'matériel emporté', items: ['Bâtons', 'Boussole', 'Corde', 'Gourde', 'Lampe', 'Piolet'] },
  Jardinage: { name: 'Exposition', phraseName: 'exposition', items: ['Abritée', 'Est', 'Mi-ombre', 'Nord', 'Ouest', 'Plein sud'] },
  Architecture: { name: 'Toiture', phraseName: 'type de toiture', items: ['Coupole', 'Mansarde', 'Pagode', 'Pente', 'Terrasse', 'Voûte'] },
  Théâtre: { name: 'Éclairage', phraseName: 'ambiance lumineuse', items: ['Ambre', 'Bleuté', 'Bougie', 'Clair', 'Pourpre', 'Tamisé'] },
  Musées: { name: 'Cadre', phraseName: 'type d’encadrement', items: ['Acajou', 'Chêne', 'Doré', 'Ébène', 'Laiton', 'Sobre'] },
  Festivals: { name: 'Pass', phraseName: 'formule d’accès', items: ['Complet', 'Duo', 'Famille', 'Journée', 'Soirée', 'VIP'] },
  Jeux: { name: 'Score', phraseName: 'bonus remporté', items: ['As', 'Couronne', 'Étoile', 'Joker', 'Médaille', 'Trophée'] },
};

const raw = JSON.parse(fs.readFileSync(SCENARIOS_PATH, 'utf-8'));

for (let i = 0; i < raw.scenarios.length; i++) {
  const sc = raw.scenarios[i];

  // 1. Étendre chaque catégorie existante à 6 éléments (si pas déjà fait)
  for (let ci = 0; ci < sc.categories.length; ci++) {
    const cat = sc.categories[ci];
    if (cat.items.length === 6) continue;
    if (cat.items.length !== 5) {
      throw new Error(`Unexpected item count (${cat.items.length}) in ${sc.id} / ${cat.name}`);
    }

    if (cat.name === 'Prénom') {
      const candidate = EXTRA_NAMES.find((n) => !cat.items.includes(n) && n !== EXTRA_NAMES[(i + 5) % EXTRA_NAMES.length])
        ?? EXTRA_NAMES[i % EXTRA_NAMES.length];
      // Déterministe et varié selon l'index du scénario
      let picked = EXTRA_NAMES[i % EXTRA_NAMES.length];
      let step = 0;
      while (cat.items.includes(picked) && step < EXTRA_NAMES.length) {
        picked = EXTRA_NAMES[(i + ++step) % EXTRA_NAMES.length];
      }
      cat.items.push(picked);
    } else {
      const key = cat.items.join('|');
      const extra = SIXTH_ITEM_BY_KEY[key];
      if (!extra) {
        throw new Error(`Missing 6th item mapping for ${sc.theme} / ${cat.name}: "${key}"`);
      }
      cat.items.push(extra);
    }
  }

  // 2. Ajouter ou mettre à jour la 5e catégorie thématique
  const fifth = FIFTH_CATEGORY_BY_THEME[sc.theme];
  if (!fifth) {
    throw new Error(`Missing 5th category for theme ${sc.theme}`);
  }
  const existingNames = new Set(sc.categories.slice(0, 4).map((c) => c.name));
  const catName = existingNames.has(fifth.name) ? `${fifth.name} (2)` : fifth.name;
  const fifthObj = {
    name: catName,
    phraseName: fifth.phraseName,
    items: [...fifth.items],
  };
  if (sc.categories.length === 4) {
    sc.categories.push(fifthObj);
  } else {
    sc.categories[4] = fifthObj;
  }

  // Vérification stricte
  if (sc.categories.length !== 5) {
    throw new Error(`${sc.id} does not have 5 categories`);
  }
  for (const cat of sc.categories) {
    if (cat.items.length !== 6 || new Set(cat.items).size !== 6) {
      throw new Error(`Invalid items in ${sc.id} / ${cat.name}: ${JSON.stringify(cat.items)}`);
    }
  }
}

fs.writeFileSync(SCENARIOS_PATH, JSON.stringify(raw, null, 2) + '\n', 'utf-8');
console.log(`Enrichi et validé ${raw.scenarios.length} scénarios (5 catégories × 6 éléments chacun).`);
