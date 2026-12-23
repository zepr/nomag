import { afterEach, describe, expect, it } from 'vitest';
import { PDF_COLORS } from '../pdf/pdfContext';
import { isEditableKeyboardTarget } from '../ui/keyboard';
import {
  DEFAULT_NOMAG_THEME,
  applyNoMagTheme,
  getNoMagTheme,
  getQrThemeColors,
  getThemeHighlightPalette,
  hexToPdfColor,
  hexToRgba,
  mixHexColors,
  resetNoMagTheme,
} from './theme';

describe('NoMag centralized color theme & shared UI helpers', () => {
  afterEach(() => {
    resetNoMagTheme();
  });

  it('exposes the 4 default theme colors and derives exact default shades', () => {
    expect(getNoMagTheme()).toEqual(DEFAULT_NOMAG_THEME);
    expect(mixHexColors('#ff0066', '#ffffff', 0.9)).toBe('#ffe6f0');
    expect(mixHexColors('#ff0066', '#000000', 0.2)).toBe('#cc0052');
    expect(hexToRgba('#ff0066', 0.16)).toBe('rgba(255, 0, 102, 0.16)');
    expect(hexToPdfColor('#ff0066')).toEqual({ r: 1, g: 0, b: 0x66 / 255 });
    expect(getQrThemeColors()).toEqual({ dark: '#000000', light: '#ffffff' });
  });

  it('propagates custom theme changes to CSS variables, PDF_COLORS, QR colors, and highlight palette', () => {
    const updated = applyNoMagTheme({
      ink: '#102030',
      surface: '#fafafa',
      primary: '#2563eb',
      neutral: '#cbd5e1',
    });

    expect(updated).toEqual({
      ink: '#102030',
      surface: '#fafafa',
      primary: '#2563eb',
      neutral: '#cbd5e1',
    });

    // Variables CSS racine synchronisées
    const rootStyle = document.documentElement.style;
    expect(rootStyle.getPropertyValue('--nm-theme-ink')).toBe('#102030');
    expect(rootStyle.getPropertyValue('--nm-theme-surface')).toBe('#fafafa');
    expect(rootStyle.getPropertyValue('--nm-theme-primary')).toBe('#2563eb');
    expect(rootStyle.getPropertyValue('--nm-theme-neutral')).toBe('#cbd5e1');

    // PDF_COLORS synchronisé en direct (même référence objet)
    expect(PDF_COLORS.primary).toEqual(hexToPdfColor('#2563eb'));
    expect(PDF_COLORS.pink).toEqual(hexToPdfColor('#2563eb'));
    expect(PDF_COLORS.accent).toEqual(hexToPdfColor('#2563eb'));
    expect(PDF_COLORS.black).toEqual(hexToPdfColor('#102030'));
    expect(PDF_COLORS.white).toEqual(hexToPdfColor('#fafafa'));
    expect(PDF_COLORS.lightGray).toEqual(hexToPdfColor('#cbd5e1'));

    // QR Code & palette multi-nuances (ex. Mots mêlés)
    expect(getQrThemeColors()).toEqual({ dark: '#102030', light: '#fafafa' });
    const palette = getThemeHighlightPalette();
    expect(palette).toHaveLength(8);
    expect(palette[0].stroke).toBe('#2563eb');
    expect(palette[0].pdf).toEqual(hexToPdfColor('#2563eb'));

    // Réinitialisation complète
    resetNoMagTheme();
    expect(getNoMagTheme()).toEqual(DEFAULT_NOMAG_THEME);
    expect(PDF_COLORS.primary).toEqual(hexToPdfColor('#ff0066'));
  });

  it('detects editable keyboard targets accurately without blocking checkboxes or buttons', () => {
    const textInput = document.createElement('input');
    textInput.type = 'text';
    const numInput = document.createElement('input');
    numInput.type = 'number';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const button = document.createElement('button');

    expect(isEditableKeyboardTarget(textInput)).toBe(true);
    expect(isEditableKeyboardTarget(numInput)).toBe(true);
    expect(isEditableKeyboardTarget(textarea)).toBe(true);
    expect(isEditableKeyboardTarget(select)).toBe(true);
    expect(isEditableKeyboardTarget(checkbox)).toBe(false);
    expect(isEditableKeyboardTarget(button)).toBe(false);
    expect(isEditableKeyboardTarget(null)).toBe(false);
  });
});
