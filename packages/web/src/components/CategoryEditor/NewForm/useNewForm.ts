import { useState } from 'react';

export function useNewForm() {
  const [name, setName] = useState('');
  return { name, setName };
}
