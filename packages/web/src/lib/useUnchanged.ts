import { useState } from 'react';

export function useUnchanged<Value>(latest: Value): Value {
  const contents = JSON.stringify(latest);
  const [kept, setKept] = useState({ contents, value: latest });
  if (kept.contents === contents) {
    return kept.value;
  }
  setKept({ contents, value: latest });
  return latest;
}
