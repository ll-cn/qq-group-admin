/** 交还给下一个 app：alemon 里不调用 next 就等于把事件吃掉 */
export function pass(next) {
  return typeof next === 'function' ? next() : undefined;
}
