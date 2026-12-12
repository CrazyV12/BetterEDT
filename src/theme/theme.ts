import { CourseType } from '../core/types';

export interface CourseTypePalette {
  label: string;
  accent: string;
  surface: string;
  badgeBg: string;
  badgeText: string;
}

export interface AppTheme {
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceSubtle: string;
  border: string;
  gridLine: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentOnSolid: string;
  todayTint: string;
  nowLine: string;
  warning: string;
  warningSoft: string;
  warningText: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  overlay: string;
  refreshDots: [string, string, string, string];
  courseTypes: Record<CourseType, CourseTypePalette>;
}

/**
 * Calm, editorial, Samsung One UI-inspired Light palette.
 * Neutral warm-cool paper canvas with desaturated, high-legibility course accents.
 */
export const LIGHT_THEME: AppTheme = {
  isDark: false,
  bg: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#EEF0F4',
  border: '#E5E8EE',
  gridLine: '#ECEEF3',
  textPrimary: '#141820',
  textSecondary: '#5B6372',
  textMuted: '#8D95A5',
  accent: '#2B6CE6',
  accentSoft: '#EBF2FE',
  accentOnSolid: '#FFFFFF',
  todayTint: 'rgba(43, 108, 230, 0.045)',
  nowLine: '#E04F4F',
  warning: '#C87D18',
  warningSoft: '#FDF4E3',
  warningText: '#8A520B',
  danger: '#C94444',
  dangerSoft: '#FDECEC',
  success: '#258A5B',
  successSoft: '#E6F5EE',
  overlay: 'rgba(15, 20, 30, 0.38)',
  refreshDots: ['#2B6CE6', '#2B8A6E', '#C87D18', '#7A56B8'],
  courseTypes: {
    CM: {
      label: 'CM',
      accent: '#3B6FD4',
      surface: '#EDF3FC',
      badgeBg: '#DCE8FA',
      badgeText: '#2653AC',
    },
    TD: {
      label: 'TD',
      accent: '#2A8A6C',
      surface: '#EBF6F2',
      badgeBg: '#D5EDE5',
      badgeText: '#1D6B53',
    },
    TP: {
      label: 'TP',
      accent: '#7A57BA',
      surface: '#F3EFFA',
      badgeBg: '#E6DEF5',
      badgeText: '#5C3D96',
    },
    EXAMEN: {
      label: 'Examen',
      accent: '#C94A4A',
      surface: '#FBEFEF',
      badgeBg: '#F6DADA',
      badgeText: '#A33131',
    },
    TUTORAT: {
      label: 'Tutorat',
      accent: '#B97B22',
      surface: '#FAF4E8',
      badgeBg: '#F2E4C8',
      badgeText: '#8E5B12',
    },
    AUTRE: {
      label: 'Cours',
      accent: '#5C677A',
      surface: '#F0F2F6',
      badgeBg: '#E2E6EE',
      badgeText: '#3F4858',
    },
  },
};

/**
 * True OLED-friendly One UI-inspired Dark palette.
 * Deep charcoal surfaces with gentle desaturated course tints for comfortable night reading.
 */
export const DARK_THEME: AppTheme = {
  isDark: true,
  bg: '#0E1014',
  surface: '#171A21',
  surfaceElevated: '#1F232C',
  surfaceSubtle: '#222732',
  border: '#262C38',
  gridLine: '#1D212B',
  textPrimary: '#F1F3F7',
  textSecondary: '#9BA3B4',
  textMuted: '#687185',
  accent: '#5B8FF9',
  accentSoft: 'rgba(91, 143, 249, 0.16)',
  accentOnSolid: '#FFFFFF',
  todayTint: 'rgba(91, 143, 249, 0.07)',
  nowLine: '#F06A6A',
  warning: '#E5A243',
  warningSoft: 'rgba(229, 162, 67, 0.15)',
  warningText: '#F0BD6D',
  danger: '#EC6C6C',
  dangerSoft: 'rgba(236, 108, 108, 0.16)',
  success: '#4BB886',
  successSoft: 'rgba(75, 184, 134, 0.16)',
  overlay: 'rgba(0, 0, 0, 0.62)',
  refreshDots: ['#5B8FF9', '#4BB886', '#E5A243', '#A784E8'],
  courseTypes: {
    CM: {
      label: 'CM',
      accent: '#6896F2',
      surface: '#1B253A',
      badgeBg: 'rgba(104, 150, 242, 0.2)',
      badgeText: '#9AB9F8',
    },
    TD: {
      label: 'TD',
      accent: '#4EB593',
      surface: '#182A26',
      badgeBg: 'rgba(78, 181, 147, 0.2)',
      badgeText: '#84D3B8',
    },
    TP: {
      label: 'TP',
      accent: '#A784E8',
      surface: '#241F35',
      badgeBg: 'rgba(167, 132, 232, 0.2)',
      badgeText: '#C8B2F2',
    },
    EXAMEN: {
      label: 'Examen',
      accent: '#E87474',
      surface: '#311D20',
      badgeBg: 'rgba(232, 116, 116, 0.2)',
      badgeText: '#F3A4A4',
    },
    TUTORAT: {
      label: 'Tutorat',
      accent: '#E0A44A',
      surface: '#2E2519',
      badgeBg: 'rgba(224, 164, 74, 0.2)',
      badgeText: '#EDC482',
    },
    AUTRE: {
      label: 'Cours',
      accent: '#8C97AB',
      surface: '#20242E',
      badgeBg: 'rgba(140, 151, 171, 0.2)',
      badgeText: '#B7C0D0',
    },
  },
};
