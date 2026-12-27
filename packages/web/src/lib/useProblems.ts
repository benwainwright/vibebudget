import { useState } from 'react';

type Found = Readonly<Record<string, string | undefined>>;

const areNone = (found: Found) => Object.values(found).every((problem) => problem === undefined);

export function useProblems<Problems extends Found>(found: Problems) {
  const [isTried, setIsTried] = useState(false);
  const show = (problem: string | undefined) => (isTried ? problem : undefined);
  const isRight = () => {
    setIsTried(true);
    return areNone(found);
  };
  return { problems: found, show, isRight };
}
