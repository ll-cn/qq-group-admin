import { describe, isOk } from "../../shared/util.js";
import { useRequest } from "alemonjs";

// src/infrastructure/platform/requests.ts
async function joinRequests(limit = 10) {
	const [request] = useRequest();
	const result = await request.list({ pagination: {
		Cursor: "",
		Limit: limit
	} });
	if (!isOk(result)) return {
		ok: false,
		reason: describe(result),
		items: []
	};
	return {
		ok: true,
		items: result.data?.Items ?? []
	};
}
/** 审批一条入群申请 */
async function decideJoin({ userId, requestId, approve, reason, blacklist }) {
	const [request] = useRequest();
	const result = await request.decide({
		userId,
		requestId,
		approve,
		reason,
		blacklist
	});
	return {
		ok: isOk(result),
		result
	};
}
/** 自动审批策略列表（平台级，按群 openid 绑定） */
async function joinPolicies() {
	const [request] = useRequest();
	const result = await request.policies.list({ pagination: {
		Cursor: "",
		Limit: 20
	} });
	if (!isOk(result)) return {
		ok: false,
		reason: describe(result),
		items: []
	};
	return {
		ok: true,
		items: result.data?.Items ?? []
	};
}
/** 开启/关闭本群的入群自动审批 */
async function setJoinPolicy(guildId, enable) {
	const [request] = useRequest();
	const list = await request.policies.list({ pagination: {
		Cursor: "",
		Limit: 50
	} });
	if (!isOk(list)) return {
		ok: false,
		result: list
	};
	const hit = (list.data?.Items ?? []).find((item) => (item.guildIds ?? []).includes(guildId));
	if (hit) {
		const result = await request.policies.update({
			id: hit.id,
			enabled: enable
		});
		return {
			ok: isOk(result),
			result,
			policy: hit
		};
	}
	if (!enable) return {
		ok: true,
		note: "本群还没有自动审批策略，无需关闭"
	};
	const result = await request.policies.create({
		guildIds: [guildId],
		enabled: true,
		remark: "群管插件"
	});
	return {
		ok: isOk(result),
		result,
		policy: {
			...result.data,
			remark: "群管插件"
		}
	};
}

export { decideJoin, joinPolicies, joinRequests, setJoinPolicy };