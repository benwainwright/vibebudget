import { FEATURE_AREAS, type FeatureArea } from './feature-areas.ts';

const toSingular = (word: string) => {
  if (word.endsWith('ies')) {
    return `${word.slice(0, -'ies'.length)}y`;
  }
  return word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
};

const toWords = (text: string) => {
  const words = text
    .replaceAll(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .filter(Boolean)
    .map((word) => toSingular(word));
  return ` ${words.join(' ')} `;
};

export const findAreasNamedInPath = (path: string): FeatureArea[] => {
  if (path.startsWith('scripts/')) {
    return [];
  }
  const words = toWords(path);
  return FEATURE_AREAS.filter((area) =>
    area.phrases.some((phrase) => words.includes(toWords(phrase))),
  );
};
