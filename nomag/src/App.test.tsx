import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PDF_COLORS, createSeededRng, getDailyChallengeSeed, hexToPdfColor, resetNoMagTheme } from '@nomag/lib';
import { generateSudoku } from '@nomag/sudoku';
import { App } from './App';

describe('NoMag App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    resetNoMagTheme();
  });
  it('displays all installed modules as accessible clickable link cards without redundant buttons', () => {
    render(<App />);
    const hashiLink = screen.getByRole('link', { name: 'Hashi' });
    const kakuroLink = screen.getByRole('link', { name: 'Kakuro' });
    const labyLink = screen.getByRole('link', { name: 'Labyrinthe' });
    const logiLink = screen.getByRole('link', { name: 'Logigramme' });
    const cwLink = screen.getByRole('link', { name: 'Mots-croisés' });
    const mmLink = screen.getByRole('link', { name: 'Mots mêlés' });
    const slitherLink = screen.getByRole('link', { name: 'Slitherlink' });
    const sudokuLink = screen.getByRole('link', { name: 'Sudoku' });

    expect(hashiLink).toHaveAttribute('href', '?jeu=hashi');
    expect(kakuroLink).toHaveAttribute('href', '?jeu=kakuro');
    expect(labyLink).toHaveAttribute('href', '?jeu=labyrinthe');
    expect(logiLink).toHaveAttribute('href', '?jeu=logigramme');
    expect(cwLink).toHaveAttribute('href', '?jeu=mots-croises');
    expect(mmLink).toHaveAttribute('href', '?jeu=mots-meles');
    expect(slitherLink).toHaveAttribute('href', '?jeu=slitherlink');
    expect(sudokuLink).toHaveAttribute('href', '?jeu=sudoku');
    expect(screen.queryByRole('button', { name: /Jouer/i })).not.toBeInTheDocument();

    fireEvent.click(sudokuLink);
    expect(screen.getByRole('grid', { name: 'Grille de Sudoku' })).toBeInTheDocument();
  });

  it('allows loading a compact hex-16 magazine configuration string in the Magazine Builder', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Créer un Magazine PDF' }));

    // Par défaut : 3 pages par module (8 * 3 = 24 pages), seul le niveau Difficile (code 4) est coché
    const defaultCode = screen.getByTestId('magazine-compact-code').textContent ?? '';
    expect(defaultCode).toMatch(/-0141-0241-0341-0441-0541-0641-0741-0841-24$/);
    expect(screen.getByTestId('magazine-qr-box')).toHaveAttribute(
      'data-qr-payload',
      `${window.location.origin}${window.location.pathname}?magazine=${encodeURIComponent(defaultCode)}`
    );

    const importInput = screen.getByPlaceholderText(/Collez un code/i);
    fireEvent.change(importInput, { target: { value: 'hiver2026-01f2-03c1-12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Charger' }));

    expect(screen.getByTestId('magazine-compact-code')).toHaveTextContent('hiver2026-01f2-03c1-12');
  });

  it('opens directly on the Magazine Builder and restores configuration from ?magazine=<code> URL', () => {
    window.history.replaceState({}, '', '/nomag/?magazine=hiver2026-01f2-03c1-18');
    render(<App />);

    expect(screen.getByTestId('magazine-compact-code')).toHaveTextContent('hiver2026-01f2-03c1-18');
    expect(screen.getByTestId('magazine-qr-box')).toHaveAttribute(
      'data-qr-payload',
      `${window.location.origin}/nomag/?magazine=hiver2026-01f2-03c1-18`
    );
  });

  it('locks ratio and page count in Challenge du jour while allowing toggling games and difficulties', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Créer un Magazine PDF' }));

    expect(screen.getByLabelText(/Graine \(Seed\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre de pages de jeux/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Challenge du jour'));

    expect(screen.queryByLabelText(/Titre affiché sur la page de garde/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Graine \(Seed\)/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Nombre de pages de jeux/i)).not.toBeInTheDocument();

    const dailySeed = getDailyChallengeSeed();
    const expectedDailyTitle = `NoMag - Challenge du ${dailySeed.slice(0, 2)}/${dailySeed.slice(2, 4)}/${dailySeed.slice(4, 8)}`;
    expect(screen.getByTestId('magazine-daily-title')).toHaveTextContent(expectedDailyTitle);
    // 8 modules * 4 niveaux = 32 pages, tous les niveaux (f), ratio 1
    expect(screen.getByTestId('magazine-compact-code')).toHaveTextContent(
      `${dailySeed}-01f1-02f1-03f1-04f1-05f1-06f1-07f1-08f1-32`
    );

    // Le slider de ratio est verrouillé, mais la case du module reste modifiable
    const ratioSlider = screen.getByLabelText(/Ratio : 1/, { selector: '#ratio-08' });
    expect(ratioSlider).toBeDisabled();
    const sudokuCheckbox = screen.getByRole('checkbox', { name: /Sudoku/ });
    expect(sudokuCheckbox).not.toBeDisabled();

    // Enlever Sudoku -> 7 modules * 4 niveaux = 28 pages
    fireEvent.click(sudokuCheckbox);
    expect(screen.getByTestId('magazine-compact-code')).toHaveTextContent(
      `${dailySeed}-01f1-02f1-03f1-04f1-05f1-06f1-07f1-28`
    );

    // Ré-ajouter Sudoku -> retour à 32 pages
    fireEvent.click(sudokuCheckbox);
    expect(screen.getByTestId('magazine-compact-code')).toHaveTextContent(
      `${dailySeed}-01f1-02f1-03f1-04f1-05f1-06f1-07f1-08f1-32`
    );

    // Modifier globalement les difficultés en Challenge du jour (retirer Diabolique -> 3 niveaux = code 7, 24 pages)
    const globalDiffGroup = screen.getByRole('group', { name: 'Niveaux de difficulté globaux' });
    fireEvent.click(globalDiffGroup.querySelector('button.is-diabolique')!);
    expect(screen.getByTestId('magazine-compact-code')).toHaveTextContent(
      `${dailySeed}-0171-0271-0371-0471-0571-0671-0771-0871-24`
    );

    // Décocher "Challenge du jour" réactive les champs généraux et restaure la configuration normale
    fireEvent.click(screen.getByLabelText('Challenge du jour'));
    expect(screen.getByLabelText(/Titre affiché sur la page de garde/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre de pages de jeux/i)).toBeInTheDocument();
    expect(screen.getByTestId('magazine-compact-code').textContent).toMatch(
      /-0141-0241-0341-0441-0541-0641-0741-0841-24$/
    );
  });

  it('provides solution inclusion (checked by default) and B&W cover checkboxes with centered Challenge du jour row', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Créer un Magazine PDF' }));

    // La sélection Challenge du jour est placée dans sa propre ligne dédiée avant les autres champs
    const dailyToggle = screen.getByLabelText('Challenge du jour');
    const dailyRow = dailyToggle.closest('.nm-daily-row');
    expect(dailyRow).not.toBeNull();
    const titleInput = screen.getByLabelText(/Titre affiché sur la page de garde/i);
    expect(dailyRow!.compareDocumentPosition(titleInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Checkbox réponses cochée par défaut (24 jeux + 6 solutions + 1 garde = 31 pages)
    const includeSolutionsCb = screen.getByLabelText('Intégrer les grilles de réponses');
    expect(includeSolutionsCb).toBeChecked();
    expect(screen.getByText('31 pages')).toBeInTheDocument();

    fireEvent.click(includeSolutionsCb);
    expect(includeSolutionsCb).not.toBeChecked();
    expect(screen.getByText('Non incluses')).toBeInTheDocument();
    expect(screen.getByText('25 pages')).toBeInTheDocument();

    // Checkbox couverture N&B décochée par défaut
    const bwCoverCb = screen.getByLabelText('Imprimer la première page en noir et blanc');
    expect(bwCoverCb).not.toBeChecked();
    fireEvent.click(bwCoverCb);
    expect(bwCoverCb).toBeChecked();
  });

  it('updates all modules when selecting global difficulties and allows individual overrides afterwards', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Créer un Magazine PDF' }));

    const globalDiffGroup = screen.getByRole('group', { name: 'Niveaux de difficulté globaux' });
    const globalButtons = globalDiffGroup.querySelectorAll('button');
    // globalButtons: [0]=Facile, [1]=Intermédiaire, [2]=Difficile, [3]=Diabolique

    // Par défaut : seul Difficile (4) est actif sur tous les jeux (24 pages par défaut = 3 × 8 modules)
    expect(screen.getByTestId('magazine-compact-code').textContent).toMatch(
      /-0141-0241-0341-0441-0541-0641-0741-0841-24$/
    );

    // Activer Facile globalement -> tous les jeux passent à 5 (Facile + Difficile)
    fireEvent.click(globalButtons[0]);
    expect(screen.getByTestId('magazine-compact-code').textContent).toMatch(
      /-0151-0251-0351-0451-0551-0651-0751-0851-24$/
    );

    // Personnaliser individuellement Sudoku en ajoutant Diabolique -> Sudoku passe à d (13)
    const sudokuDiffGroup = screen.getByRole('group', { name: 'Difficultés pour Sudoku' });
    fireEvent.click(sudokuDiffGroup.querySelector('button.is-diabolique')!);
    expect(screen.getByTestId('magazine-compact-code').textContent).toMatch(
      /-0151-0251-0351-0451-0551-0651-0751-08d1-24$/
    );
    expect(screen.getByText('Personnalisé par jeu')).toBeInTheDocument();

    // Une nouvelle action sur le sélecteur global remet tous les jeux à jour (ajout Intermédiaire -> 7 partout)
    fireEvent.click(globalButtons[1]);
    expect(screen.getByTestId('magazine-compact-code').textContent).toMatch(
      /-0171-0271-0371-0471-0571-0671-0771-0871-24$/
    );
    expect(screen.queryByText('Personnalisé par jeu')).not.toBeInTheDocument();
  });

  it('exposes a top-level Challenge du jour tab that shows only difficulty in game setup', () => {
    render(<App />);
    const dailyTab = screen.getByRole('button', { name: 'Challenge du jour' });
    fireEvent.click(dailyTab);

    const sudokuDailyLink = screen.getByRole('link', { name: 'Sudoku' });
    expect(sudokuDailyLink).toHaveAttribute('href', '?mode=daily&jeu=sudoku');
    fireEvent.click(sudokuDailyLink);

    expect(screen.getByRole('grid', { name: 'Grille de Sudoku' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Seed')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aléatoire' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Niveau de difficulté' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Actions de fin de partie' })).toBeInTheDocument();
  });

  it('renders the NoMag logo banner and returns to catalog when clicking the logo', () => {
    render(<App />);
    const logoImg = screen.getByRole('img', { name: 'NoMag' });
    expect(logoImg).toHaveAttribute('width', '512');
    expect(logoImg).toHaveAttribute('height', '256');

    fireEvent.click(screen.getByRole('button', { name: 'Créer un Magazine PDF' }));
    expect(screen.getByTestId('magazine-compact-code')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /NoMag/i }));
    expect(screen.getByRole('link', { name: 'Sudoku' })).toBeInTheDocument();
  });

  it('prompts before leaving a unitary game only when started and unfinished, skips warning if untouched or completed, and generates a fresh seed on re-entry', () => {
    const mathRandomSpy = vi.spyOn(Math, 'random');
    // Valeurs déterministes distinctes pour vérifier la régénération de seed à chaque sélection
    mathRandomSpy
      .mockReturnValueOnce(0.0)
      .mockReturnValueOnce(0.1111)
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0.8888)
      .mockReturnValueOnce(0.2222)
      .mockReturnValueOnce(0.7777);

    try {
      render(<App />);
      fireEvent.click(screen.getByRole('link', { name: 'Sudoku' }));
      const firstSeed = (screen.getByLabelText('Seed') as HTMLInputElement).value;
      expect(firstSeed).toBeTruthy();

      // Aucune action sur la grille -> quitter sans popup de confirmation
      fireEvent.click(screen.getByRole('button', { name: '← Jeux' }));
      expect(screen.queryByRole('dialog', { name: 'Quitter la partie en cours' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Sudoku' })).toBeInTheDocument();

      // Sélectionner de nouveau Sudoku génère une nouvelle seed aléatoire
      fireEvent.click(screen.getByRole('link', { name: 'Sudoku' }));
      const secondSeed = (screen.getByLabelText('Seed') as HTMLInputElement).value;
      expect(secondSeed).not.toBe(firstSeed);

      // Effectuer une action sur la grille (placer un chiffre dans une case vide)
      const cells = screen.getAllByRole('gridcell');
      const emptyIdx = cells.findIndex((c) => !c.classList.contains('is-clue'));
      expect(emptyIdx).toBeGreaterThanOrEqual(0);
      fireEvent.click(cells[emptyIdx]);
      fireEvent.click(screen.getByRole('button', { name: '5' }));
      expect(cells[emptyIdx]).toHaveTextContent('5');

      // Maintenant la popup de confirmation s'affiche
      fireEvent.click(screen.getByRole('button', { name: '← Jeux' }));
      const dialog = screen.getByRole('dialog', { name: 'Quitter la partie en cours' });
      expect(dialog).toBeInTheDocument();
      expect(within(dialog).getByText(/parties unitaires en cours seront perdues/i)).toBeInTheDocument();

      // Annuler garde le joueur sur la partie sans changer la seed ni effacer son coup
      fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
      expect(screen.queryByRole('dialog', { name: 'Quitter la partie en cours' })).not.toBeInTheDocument();
      expect((screen.getByLabelText('Seed') as HTMLInputElement).value).toBe(secondSeed);
      expect(screen.getAllByRole('gridcell')[emptyIdx]).toHaveTextContent('5');

      // Confirmer le départ revient au menu "Jeux unitaires"
      fireEvent.click(screen.getByRole('button', { name: '← Jeux' }));
      const dialog2 = screen.getByRole('dialog', { name: 'Quitter la partie en cours' });
      fireEvent.click(within(dialog2).getByRole('button', { name: 'Quitter' }));
      expect(screen.getByRole('link', { name: 'Sudoku' })).toBeInTheDocument();

      // Entrer sur une 3e grille et la résoudre complètement -> plus de warning en quittant
      fireEvent.click(screen.getByRole('link', { name: 'Sudoku' }));
      const thirdSeed = (screen.getByLabelText('Seed') as HTMLInputElement).value;
      const expected = generateSudoku(
        createSeededRng(thirdSeed).fork('sudoku').fork('d1').fork('idx:0'),
        1
      );
      const gridCells = screen.getAllByRole('gridcell');
      expected.clues.forEach((clue, idx) => {
        if (clue === 0) {
          fireEvent.click(gridCells[idx]);
          fireEvent.click(screen.getByRole('button', { name: String(expected.solution[idx]) }));
        }
      });
      expect(screen.getByRole('status')).toHaveTextContent(/Bravo ! Grille résolue/);

      fireEvent.click(screen.getByRole('button', { name: '← Jeux' }));
      expect(screen.queryByRole('dialog', { name: 'Quitter la partie en cours' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Sudoku' })).toBeInTheDocument();
    } finally {
      mathRandomSpy.mockRestore();
    }
  });

  it('shows the warning on browser back/forward navigation with the same untouched/unfinished/completed rules', async () => {
    render(<App />);

    // 1. Ouvrir Sudoku sans jouer -> Précédent du navigateur revient directement sans popup
    fireEvent.click(screen.getByRole('link', { name: 'Sudoku' }));
    expect(screen.getByRole('grid', { name: 'Grille de Sudoku' })).toBeInTheDocument();

    window.history.back();
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Sudoku' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog', { name: 'Quitter la partie en cours' })).not.toBeInTheDocument();

    // 2. Suivant du navigateur revient sur Sudoku ; jouer un coup -> Précédent affiche le warning
    window.history.forward();
    await waitFor(() => {
      expect(screen.getByRole('grid', { name: 'Grille de Sudoku' })).toBeInTheDocument();
    });

    const cells = screen.getAllByRole('gridcell');
    const emptyIdx = cells.findIndex((c) => !c.classList.contains('is-clue'));
    fireEvent.click(cells[emptyIdx]);
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    expect(cells[emptyIdx]).toHaveTextContent('4');

    window.history.back();
    const backDialog = await screen.findByRole('dialog', { name: 'Quitter la partie en cours' });
    // Annuler reste sur Sudoku avec le coup intact
    fireEvent.click(within(backDialog).getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('dialog', { name: 'Quitter la partie en cours' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')[emptyIdx]).toHaveTextContent('4');

    // Précédent de nouveau + Quitter revient au catalogue
    window.history.back();
    const backDialog2 = await screen.findByRole('dialog', { name: 'Quitter la partie en cours' });
    fireEvent.click(within(backDialog2).getByRole('button', { name: 'Quitter' }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Sudoku' })).toBeInTheDocument();
    });

    // 3. Créer une entrée Suivant (Catalogue -> Sudoku -> Challenge du jour -> Précédent vers Sudoku),
    //    jouer un coup puis cliquer Suivant -> warning affiché, puis confirmation vers Challenge du jour
    fireEvent.click(screen.getByRole('link', { name: 'Sudoku' }));
    expect(screen.getByRole('grid', { name: 'Grille de Sudoku' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Challenge du jour' }));
    expect(screen.getByText('Challenge du jour', { selector: '.nomag-daily-badge' })).toBeInTheDocument();

    window.history.back();
    await waitFor(() => {
      expect(screen.queryByText('Challenge du jour', { selector: '.nomag-daily-badge' })).not.toBeInTheDocument();
      expect(screen.getByRole('grid', { name: 'Grille de Sudoku' })).toBeInTheDocument();
    });

    const cells2 = screen.getAllByRole('gridcell');
    const emptyIdx2 = cells2.findIndex((c) => !c.classList.contains('is-clue'));
    fireEvent.click(cells2[emptyIdx2]);
    fireEvent.click(screen.getByRole('button', { name: '7' }));

    window.history.forward();
    const fwdDialog = await screen.findByRole('dialog', { name: 'Quitter la partie en cours' });
    fireEvent.click(within(fwdDialog).getByRole('button', { name: 'Annuler' }));
    expect(screen.getAllByRole('gridcell')[emptyIdx2]).toHaveTextContent('7');

    window.history.forward();
    const fwdDialog2 = await screen.findByRole('dialog', { name: 'Quitter la partie en cours' });
    fireEvent.click(within(fwdDialog2).getByRole('button', { name: 'Quitter' }));
    await waitFor(() => {
      expect(screen.getByText('Challenge du jour', { selector: '.nomag-daily-badge' })).toBeInTheDocument();
    });
  });

  it('remembers the last selected unitary difficulty per game within the browser session even with a new seed', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Hashi' }));

    // Sélectionner Diabolique sur Hashi
    const diffGroup = screen.getByRole('group', { name: 'Niveau de difficulté' });
    const diabBtn = within(diffGroup).getByRole('button', { name: /Diabolique/ });
    fireEvent.click(diabBtn);
    expect(diabBtn).toHaveClass('is-active');

    // Quitter vers le menu "Jeux unitaires" (aucune action sur la grille -> sans popup)
    fireEvent.click(screen.getByRole('button', { name: '← Jeux' }));
    expect(screen.queryByRole('dialog', { name: 'Quitter la partie en cours' })).not.toBeInTheDocument();

    // Revenir sur Hashi : nouvelle seed mais niveau prépositionné sur Diabolique
    fireEvent.click(screen.getByRole('link', { name: 'Hashi' }));
    const diffGroup2 = screen.getByRole('group', { name: 'Niveau de difficulté' });
    expect(within(diffGroup2).getByRole('button', { name: /Diabolique/ })).toHaveClass('is-active');

    // Un autre jeu (Sudoku) reste sur son niveau par défaut (Facile)
    fireEvent.click(screen.getByRole('button', { name: '← Jeux' }));
    fireEvent.click(screen.getByRole('link', { name: 'Sudoku' }));
    const sudokuDiffGroup = screen.getByRole('group', { name: 'Niveau de difficulté' });
    expect(within(sudokuDiffGroup).getByRole('button', { name: /Facile/ })).toHaveClass('is-active');
  });

  it('allows leaving and returning to Challenge du jour without confirmation dialog', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Challenge du jour' }));
    fireEvent.click(screen.getByRole('link', { name: 'Sudoku' }));
    expect(screen.getByRole('grid', { name: 'Grille de Sudoku' })).toBeInTheDocument();

    // Pas de popup de confirmation en Challenge du jour
    fireEvent.click(screen.getByRole('button', { name: '← Challenge du jour' }));
    expect(screen.queryByRole('dialog', { name: 'Quitter la partie en cours' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sudoku' })).toBeInTheDocument();
  });

  it('hides the alphabetical hexadecimal indexing subtitle and displays the updated footer', () => {
    render(<App />);
    expect(screen.queryByText(/Indexés par ordre alphabétique/i)).not.toBeInTheDocument();
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent('NoMag - Not Only a Magazine - Licence Apache 2.0');
    const repoLink = within(footer).getByRole('link', { name: 'NoMag - Not Only a Magazine' });
    expect(repoLink).toHaveAttribute('href', 'https://github.com/zepr/nomag');
  });

  it('opens the theme configuration modal from the banner gear icon and switches primary color while preserving #000000, #ffffff, and #dddddd', () => {
    const { unmount } = render(<App />);

    // Par défaut : Rose (#ff0066)
    expect(document.documentElement.style.getPropertyValue('--nm-theme-primary')).toBe('#ff0066');

    fireEvent.click(screen.getByRole('button', { name: 'Configuration' }));
    const dialog = screen.getByRole('dialog', { name: 'Configuration' });
    expect(dialog).toBeInTheDocument();

    const cases = [
      { label: /Violet/i, hex: '#8618b5' },
      { label: /Bleu/i, hex: '#0e13b0' },
      { label: /Vert/i, hex: '#0f6912' },
      { label: /Rose/i, hex: '#ff0066' },
    ];

    for (const c of cases) {
      const btn = within(dialog).getByRole('button', { name: c.label });
      fireEvent.click(btn);
      expect(btn).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.style.getPropertyValue('--nm-theme-primary')).toBe(c.hex);
      expect(document.documentElement.style.getPropertyValue('--nm-theme-ink')).toBe('#000000');
      expect(document.documentElement.style.getPropertyValue('--nm-theme-surface')).toBe('#ffffff');
      expect(document.documentElement.style.getPropertyValue('--nm-theme-neutral')).toBe('#dddddd');
      expect(PDF_COLORS.primary).toEqual(hexToPdfColor(c.hex));
    }

    // Sélectionner Vert (#0f6912) puis remonter l'app -> persiste via localStorage
    fireEvent.click(within(dialog).getByRole('button', { name: /Vert/i }));
    unmount();

    render(<App />);
    expect(document.documentElement.style.getPropertyValue('--nm-theme-primary')).toBe('#0f6912');
  });
});
