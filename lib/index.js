import { koaRouter } from "./api-router.js";
import { expose } from "./expose.js";
import { lifecycle } from "./app/lifecycle.js";
import { middlewareRouter, router } from "./router.js";
import { VERSION } from "./shared/version.js";
import { defineChildren } from "alemonjs";

// src/index.ts
var src_default = defineChildren({
	register() {
		return {
			middlewareRouter,
			koaRouter,
			expose
		};
	},
	...lifecycle
});

export { VERSION, src_default as default, router };