export function showNewest(table: HTMLTableElement | null): void {
  const scroller = table?.parentElement;
  if (scroller) {
    scroller.scrollLeft = scroller.scrollWidth;
  }
}
