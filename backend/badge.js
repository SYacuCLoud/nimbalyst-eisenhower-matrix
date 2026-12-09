// 패널 아이콘 배지는 백엔드 ctx 에서만 패널을 열지 않고 달 수 있어요. 렌더러(src/badge.ts)가 숫자를 넘겨요.
export async function activate(ctx) {
  await ctx.services.registerMcpTools([{
    name: "set_badge", description: "아이젠하워 매트릭스 아이콘 배지(즉시 실행 카드 수)", panelOnly: true,
    inputSchema: { type: "object", properties: { value: { type: ["number", "null"] }, overdue: { type: "boolean" } } },
  }]);
  return {
    methods: {
      set_badge: async ({ value, overdue } = {}) => {
        const n = Number.isFinite(value) && value > 0 ? value : null;
        await ctx.services.panels.setGutterBadge("matrix", n, { tone: overdue ? "warning" : "default" });
        return { ok: true };
      },
    },
  };
}
export default { activate };
