/** 6 and 9 trade places when read from the other side of the table: a line says which way is down. */
export function setNumber(el: HTMLElement, n: number): void {
  el.textContent = String(n);
  el.classList.toggle('same', n === 6 || n === 9);
}
