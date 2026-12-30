// src/shared/middleware.ts
/** 交还给下一个 app：alemon 里不调用 next 就等于把事件吃掉 */
function pass(next) {
	return typeof next === "function" ? next() : void 0;
}

export { pass };