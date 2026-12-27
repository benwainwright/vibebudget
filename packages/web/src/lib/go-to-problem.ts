export function goToProblem() {
  const form = document.activeElement?.closest('form, [role="dialog"]') ?? document;
  form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
