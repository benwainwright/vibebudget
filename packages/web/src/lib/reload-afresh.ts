export function reloadAfresh() {
  localStorage.removeItem('budget.cache');
  location.reload();
}
