export function handleMainNavigationKeys(event: KeyboardEvent | import("react").KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;

  const buttons = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button[data-navigation-item]:enabled'));
  const currentIndex = buttons.findIndex(button => button === event.target);
  if (currentIndex === -1) return;

  const lastIndex = buttons.length - 1;
  let nextIndex = currentIndex;
  if (event.key === 'ArrowUp') nextIndex = Math.max(0, currentIndex - 1);
  if (event.key === 'ArrowDown') nextIndex = Math.min(lastIndex, currentIndex + 1);
  if (event.key === 'Home') nextIndex = 0;
  if (event.key === 'End') nextIndex = lastIndex;

  event.preventDefault();
  buttons[nextIndex].focus();
}

