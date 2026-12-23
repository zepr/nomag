/**
 * Génère la banque lexicale française (Apache 2.0) pour @nomag/mots-meles.
 * Chaque entrée contient la forme affichée (accents conservés) et la forme normalisée A-Z.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../data/words.json');

const THEMES = {
  Nature: [
    'Forêt', 'Clairière', 'Rivière', 'Cascade', 'Prairie', 'Falaise', 'Vallée', 'Colline',
    'Ruisseau', 'Marais', 'Sentier', 'Brouillard', 'Rosée', 'Éclair', 'Tonnerre', 'Tempête',
    'Arcenciel', 'Brise', 'Rafale', 'Horizon', 'Nuage', 'Soleil', 'Aurore', 'Crépuscule',
    'Écorce', 'Racine', 'Feuille', 'Branche', 'Mousse', 'Fougère', 'Lichen', 'Gland',
    'Chêne', 'Hêtre', 'Bouleau', 'Érable', 'Cèdre', 'Sapin', 'Saule', 'Peuplier',
  ],
  Animaux: [
    'Renard', 'Castor', 'Loutre', 'Chamois', 'Marmotte', 'Écureuil', 'Hérisson', 'Blaireau',
    'Sanglier', 'Chevreuil', 'Faucon', 'Aigle', 'Hibou', 'Chouette', 'Héron', 'Martin',
    'Mésange', 'Hirondelle', 'Corbeau', 'Cigogne', 'Tortue', 'Lézard', 'Rainette', 'Libellule',
    'Papillon', 'Abeille', 'Fourmi', 'Scarabée', 'Dauphin', 'Baleine', 'Phoque', 'Manchot',
    'Panthère', 'Guépard', 'Girafe', 'Gazelle', 'Éléphant', 'Zèbre', 'Koala', 'Kangourou',
  ],
  Cuisine: [
    'Farine', 'Beurre', 'Sucre', 'Vanille', 'Cannelle', 'Safran', 'Basilic', 'Romarin',
    'Persil', 'Ciboulette', 'Poivre', 'Gingembre', 'Muscade', 'Cardamome', 'Sésame', 'Pignon',
    'Gratin', 'Quiche', 'Risotto', 'Tajine', 'Velouté', 'Bouillon', 'Ragoût', 'Soufflé',
    'Clafoutis', 'Tarte', 'Brioche', 'Croissant', 'Madeleine', 'Macaron', 'Éclair', 'Sorbet',
    'Compote', 'Confiture', 'Marmelade', 'Caramel', 'Chocolat', 'Praline', 'Noisette', 'Amande',
  ],
  Voyages: [
    'Valise', 'Boussole', 'Passeport', 'Billet', 'Escale', 'Départ', 'Arrivée', 'Frontière',
    'Aéroport', 'Gare', 'Quai', 'Wagon', 'Cabine', 'Hublot', 'Sillage', 'Croisière',
    'Bateau', 'Voilier', 'Paquebot', 'Ferry', 'Avion', 'Train', 'Tramway', 'Funiculaire',
    'Itinéraire', 'Carte', 'Guide', 'Auberge', 'Chalet', 'Refuge', 'Bivouac', 'Tente',
    'Souvenir', 'Carnet', 'Timbre', 'Tropic', 'Archipel', 'Lagune', 'Oasis', 'Savane',
  ],
  Sciences: [
    'Atome', 'Molécule', 'Proton', 'Neutron', 'Électron', 'Photon', 'Quark', 'Isotope',
    'Cristal', 'Prisme', 'Lentille', 'Miroir', 'Spectre', 'Laser', 'Rayon', 'Faisceau',
    'Énergie', 'Gravité', 'Vitesse', 'Masse', 'Volume', 'Densité', 'Pression', 'Chaleur',
    'Aimant', 'Bobine', 'Circuit', 'Courant', 'Tension', 'Sonde', 'Capteur', 'Microscope',
    'Télescope', 'Balance', 'Pipette', 'Flacon', 'Bécher', 'Formule', 'Théorème', 'Hypothèse',
  ],
  Espace: [
    'Planète', 'Étoile', 'Galaxie', 'Nébuleuse', 'Comète', 'Astéroïde', 'Météore', 'Éclipse',
    'Orbite', 'Zénith', 'Nadir', 'Solstice', 'Équinoxe', 'Cosmos', 'Univers', 'Quasar',
    'Pulsar', 'Supernova', 'Mercure', 'Vénus', 'Mars', 'Jupiter', 'Saturne', 'Uranus',
    'Neptune', 'Titan', 'Europe', 'Cratère', 'Fusée', 'Navette', 'Module', 'Station',
    'Satellite', 'Antenne', 'Panneau', 'Scaphandre', 'Astre', 'Constel', 'Apogée', 'Périgée',
  ],
  Musique: [
    'Piano', 'Violon', 'Alto', 'Guitare', 'Harpe', 'Flûte', 'Hautbois', 'Basson',
    'Trompette', 'Trombone', 'Tuba', 'Clarinette', 'Saxophone', 'Orgue', 'Clavecin', 'Luth',
    'Tambour', 'Timbale', 'Cymbale', 'Triangle', 'Gamelan', 'Sitar', 'Accordeon', 'Banjo',
    'Mélodie', 'Harmonie', 'Rythme', 'Tempo', 'Cadence', 'Mesure', 'Portée', 'Partition',
    'Dièse', 'Bémol', 'Octave', 'Accord', 'Arpège', 'Sonate', 'Prélude', 'Symphonie',
  ],
  Arts: [
    'Peinture', 'Sculpture', 'Gravure', 'Fresque', 'Mosaïque', 'Vitrail', 'Aquarelle', 'Gouache',
    'Pastel', 'Fusain', 'Sanguine', 'Encre', 'Toile', 'Chevalet', 'Palette', 'Pinceau',
    'Couteau', 'Vernis', 'Pigment', 'Nuance', 'Ombre', 'Lumière', 'Reflet', 'Contraste',
    'Portrait', 'Paysage', 'Esquisse', 'Croquis', 'Ébauche', 'Modèle', 'Atelier', 'Galerie',
    'Musée', 'Cadre', 'Socle', 'Bronze', 'Marbre', 'Granit', 'Argile', 'Porcelaine',
  ],
  Sports: [
    'Tennis', 'Escrime', 'Aviron', 'Natation', 'Cyclisme', 'Judo', 'Karaté', 'Boxe',
    'Lutte', 'Rugby', 'Football', 'Handball', 'Basket', 'Volley', 'Hockey', 'Cricket',
    'Golf', 'Polo', 'Ski', 'Luge', 'Biathlon', 'Patinage', 'Curling', 'Surf',
    'Voile', 'Kayak', 'Canoë', 'Plongée', 'Escalade', 'Trail', 'Marathon', 'Sprint',
    'Relais', 'Haies', 'Perche', 'Disque', 'Javelot', 'Marteau', 'Arbitre', 'Podium',
  ],
  Mer: [
    'Océan', 'Rivage', 'Plage', 'Dune', 'Crique', 'Cale', 'Port', 'Ponton',
    'Jetée', 'Digue', 'Phare', 'Balise', 'Bouée', 'Ancre', 'Chaîne', 'Cordage',
    'Amarres', 'Voile', 'Mât', 'Bôme', 'Safran', 'Quille', 'Coque', 'Poupe',
    'Proue', 'Bâbord', 'Tribord', 'Gouvernail', 'Compas', 'Sextant', 'Marée', 'Houle',
    'Vague', 'Écume', 'Ressac', 'Courant', 'Alizé', 'Mistral', 'Corail', 'Nacre',
  ],
  Montagne: [
    'Sommet', 'Crête', 'Arête', 'Pic', 'Aiguille', 'Col', 'Versant', 'Glacier',
    'Crevasse', 'Sérac', 'Moraine', 'Névé', 'Avalanche', 'Alpage', 'Torrent', 'Gorge',
    'Canyon', 'Éboulis', 'Paroi', 'Corniche', 'Piolet', 'Crampon', 'Corde', 'Mousqueton',
    'Baudrier', 'Casque', 'Raquette', 'Bâton', 'Gourde', 'Thermos', 'Anorak', 'Polaires',
    'Moufle', 'Bonnet', 'Écharpe', 'Guêtre', 'Boussole', 'Altimètre', 'Balise', 'Cairn',
  ],
  Architecture: [
    'Arcade', 'Voûte', 'Coupole', 'Dôme', 'Flèche', 'Clocher', 'Beffroi', 'Donjon',
    'Rempart', 'Bastion', 'Créneau', 'Meurtrière', 'Pontlevis', 'Douve', 'Portail', 'Porche',
    'Façade', 'Pignon', 'Fronton', 'Corniche', 'Colonne', 'Pilier', 'Chapiteau', 'Balcon',
    'Loggia', 'Patio', 'Cloître', 'Verrière', 'Veranda', 'Terrasse', 'Escalier', 'Rampe',
    'Marche', 'Palier', 'Poutre', 'Charpente', 'Tuile', 'Ardoise', 'Brique', 'Mortier',
  ],
  Maison: [
    'Salon', 'Cuisine', 'Chambre', 'Bureau', 'Grenier', 'Cave', 'Couloir', 'Entrée',
    'Table', 'Chaise', 'Fauteuil', 'Canapé', 'Tabouret', 'Armoire', 'Commode', 'Étagère',
    'Vitrine', 'Buffet', 'Console', 'Tiroir', 'Miroir', 'Horloge', 'Pendule', 'Lampe',
    'Lustre', 'Bougie', 'Rideau', 'Voilage', 'Tapis', 'Coussin', 'Couette', 'Oreiller',
    'Nappe', 'Assiette', 'Bol', 'Carafe', 'Verre', 'Tasse', 'Théière', 'Plateau',
  ],
  Jardin: [
    'Pelouse', 'Massif', 'Bordure', 'Allée', 'Haie', 'Tonnelle', 'Pergola', 'Serre',
    'Potager', 'Verger', 'Pépinière', 'Semis', 'Bouture', 'Greffe', 'Bulbe', 'Graine',
    'Terreau', 'Compost', 'Paillis', 'Arrosoir', 'Tuyau', 'Bêche', 'Fourche', 'Râteau',
    'Binette', 'Serfouette', 'Sécateur', 'Cisaille', 'Brouette', 'Tuteur', 'Dahlia', 'Pivoine',
    'Tulipe', 'Narcisse', 'Lavande', 'Jasmin', 'Lilas', 'Glycine', 'Camélia', 'Hortensia',
  ],
  Histoire: [
    'Empire', 'Royaume', 'Cité', 'Province', 'Dynastie', 'Règne', 'Couronne', 'Sceptre',
    'Trône', 'Blason', 'Étendard', 'Bannière', 'Chevalier', 'Écuyer', 'Héraut', 'Troubadour',
    'Scribe', 'Moine', 'Abbaye', 'Prieuré', 'Parchemin', 'Sceau', 'Chronique', 'Archive',
    'Amphore', 'Mosaïque', 'Fresco', 'Stèle', 'Obélisque', 'Pyramide', 'Temple', 'Forum',
    'Théâtre', 'Aqueduc', 'Thermes', 'Sénat', 'Consul', 'Légion', 'Bouclier', 'Casque',
  ],
  Littérature: [
    'Roman', 'Nouvelle', 'Conte', 'Fable', 'Poème', 'Sonnet', 'Ballade', 'Élégie',
    'Essai', 'Journal', 'Mémoire', 'Préface', 'Prologue', 'Chapitre', 'Épilogue', 'Strophe',
    'Rime', 'Vers', 'Prose', 'Dialogue', 'Monologue', 'Tirade', 'Intrigue', 'Suspense',
    'Auteur', 'Éditeur', 'Lecteur', 'Libraire', 'Reliure', 'Pages', 'Marge', 'Index',
    'Lexique', 'Glossaire', 'Plume', 'Encrier', 'Manuscrit', 'Folio', 'Tome', 'Recueil',
  ],
  Métiers: [
    'Boulanger', 'Pâtissier', 'Boucher', 'Fromager', 'Fleuriste', 'Libraire', 'Horloger', 'Bijoutier',
    'Potier', 'Verrier', 'Forgeron', 'Ébéniste', 'Menuisier', 'Charpentier', 'Maçon', 'Couvreur',
    'Plombier', 'Serrurier', 'Relieur', 'Tisserand', 'Tailleur', 'Cordonnier', 'Luthier', 'Facteur',
    'Médecin', 'Dentiste', 'Infirmier', 'Pharmacien', 'Chirurgien', 'Opticien', 'Avocat', 'Notaire',
    'Juge', 'Architecte', 'Ingénieur', 'Pilote', 'Marin', 'Pêcheur', 'Vigneron', 'Apiculteur',
  ],
  Cinéma: [
    'Caméra', 'Objectif', 'Trépied', 'Projecteur', 'Écran', 'Bobine', 'Pellicule', 'Clap',
    'Scénario', 'Script', 'Séquence', 'Plan', 'Cadre', 'Travelling', 'Zoom', 'Fondu',
    'Montage', 'Mixage', 'Doublage', 'Tournage', 'Plateau', 'Décor', 'Costume', 'Maquillage',
    'Acteur', 'Actrice', 'Figurant', 'Cascadeur', 'Réalisateur', 'Producteur', 'Critique', 'Festival',
    'Palme', 'Trophée', 'Avantpremi', 'Séance', 'Affiche', 'Bande', 'Générique', 'Studio',
  ],
};

function normalizeWord(raw) {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase();
}

// Exclure les mots inventés/tronqués accidentels éventuels
const EXCLUDE = new Set(['ARCENCIEL', 'CONSTEL', 'FRESCO', 'AVANTPREMI', 'PONTLEVIS', 'ACCORDEON']);

const seen = new Set();
const entries = [];

for (const [theme, list] of Object.entries(THEMES)) {
  for (const raw of list) {
    const norm = normalizeWord(raw);
    if (norm.length < 4 || norm.length > 10) continue;
    if (EXCLUDE.has(norm)) continue;
    if (seen.has(norm)) continue;
    seen.add(norm);
    entries.push({
      w: norm,
      display: raw.toUpperCase(),
      theme,
    });
  }
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(
  OUT_PATH,
  JSON.stringify(
    {
      license: 'Apache-2.0',
      count: entries.length,
      entries,
    },
    null,
    2
  ) + '\n',
  'utf8'
);

const byLen = {};
for (const e of entries) byLen[e.w.length] = (byLen[e.w.length] ?? 0) + 1;
console.log(`Généré ${entries.length} mots uniques dans ${OUT_PATH}`);
console.log('Répartition par longueur :', byLen);
