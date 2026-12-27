import { useRef, useState } from 'react';

export function usePopUpOpener(isOpenAtFirst = false) {
  const opener = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(isOpenAtFirst);
  return { opener, isOpen, setIsOpen };
}
