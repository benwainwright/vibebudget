import { useEffect, useState } from 'react';
import { goToProblem } from './go-to-problem.ts';

type Found = Readonly<Record<string, string | undefined>>;

const areNone = (found: Found) => Object.values(found).every((problem) => problem === undefined);

export function useProblems<Problems extends Found>(found: Problems) {
  const [tries, setTries] = useState(0);
  const show = (problem: string | undefined) => (tries > 0 ? problem : undefined);
  useEffect(() => {
    if (tries > 0) {
      goToProblem();
    }
  }, [tries]);
  const isRight = () => {
    const areRight = areNone(found);
    if (!areRight) {
      setTries(tries + 1);
    }
    return areRight;
  };
  return { problems: found, show, isRight };
}
