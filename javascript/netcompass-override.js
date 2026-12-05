/**
 * NetCompass · 网罗盘 — Clash / Mihomo 通用安全覆写脚本
 *
 * 兼容客户端：
 *   - Clash Party / Mihomo Party（覆写 / Override → 导入本脚本链接）
 *   - Clash Verge Rev（订阅 → 全局扩展脚本 / Global Extend Script）
 *   - FlClash / Clash Nyanpasu（支持 main(config) 脚本覆写）
 *
 * 作用（不覆盖原订阅节点与策略组，不外发任何隐私，零外部依赖）：
 *   1. 安全前置高频国内直连规则（校园网 edu.cn、B站、QQ/微信、电商、国内镜像源），防止被代理绕路拖慢
 *   2. 自动识别原订阅真实主代理策略组（优先 PROXY / 节点选择 / MATCH 出口组，跳过直连/广告组；无可用策略组时不强行写入，避免内核报错），将易被误伤的 Steam / GitHub / OpenAI / Anthropic 域名显式分流至代理
 *   3. 在 Fake-IP 模式下自动补全防 Windows 假断网、防校园网认证页打不开、防 STUN 游戏联机异常的关键 fake-ip-filter
 *
 * 项目主页（可选配套本地体检与动态规则同步）：https://github.com/zaj-zaj0823/NetCompass
 */

function _pickPrimaryProxyGroup(config) {
  const groups = Array.isArray(config["proxy-groups"]) ? config["proxy-groups"] : [];
  const validGroups = groups.filter(g => g && typeof g.name === "string" && g.name.trim());
  if (validGroups.length === 0) return null;

  const names = validGroups.map(g => g.name.trim());
  const nameSet = new Set(names);

  // 1. 优先匹配常见主代理策略组名
  const preferredExact = ["PROXY", "Proxy", "节点选择", "代理", "🚀 节点选择", "🔰 节点选择", "✈️ 节点选择", "手动切换"];
  for (const cand of preferredExact) {
    if (nameSet.has(cand)) return cand;
  }

  // 2. 其次复用原订阅 MATCH 兜底规则指向的代理组（排除 DIRECT / REJECT / GLOBAL）
  const rules = Array.isArray(config.rules) ? config.rules : [];
  const matchRule = rules.find(r => typeof r === "string" && /^\s*MATCH\s*,/i.test(r));
  if (matchRule) {
    const parts = matchRule.split(",").map(s => s.trim()).filter(Boolean);
    const target = parts.length >= 2 ? parts[1] : "";
    if (target && nameSet.has(target) && !/^(DIRECT|REJECT|GLOBAL)$/i.test(target)) {
      return target;
    }
  }

  // 3. 再次挑选首个非直连/非拦截/非全局的 select 策略组
  const skipRe = /^(GLOBAL|DIRECT|REJECT)$/i;
  const domesticOrAdRe = /(国内|直连|本地|广告|拦截|屏蔽|direct|reject|adblock)/i;
  const selector = validGroups.find(g => {
    const t = String(g.type || "").toLowerCase();
    const n = g.name.trim();
    return t === "select" && !skipRe.test(n) && !domesticOrAdRe.test(n);
  });
  if (selector) return selector.name.trim();

  // 4. 最后回退首个非直连/拦截的任意策略组
  const fallback = validGroups.find(g => {
    const n = g.name.trim();
    return !skipRe.test(n) && !domesticOrAdRe.test(n);
  });
  return fallback ? fallback.name.trim() : null;
}

function _ruleKey(rule) {
  const parts = String(rule || "").split(",").map(s => s.trim());
  if (parts.length < 2) return String(rule || "").trim().toLowerCase();
  return `${parts[0].toUpperCase()},${parts[1].toLowerCase()}`;
}

function main(config, profileName) {
  if (!config || typeof config !== "object") return config;

  const proxyGroup = _pickPrimaryProxyGroup(config);
  const directRules = [
    "DOMAIN-SUFFIX,edu.cn,DIRECT",
    "DOMAIN-SUFFIX,bilibili.com,DIRECT",
    "DOMAIN-SUFFIX,bilivideo.com,DIRECT",
    "DOMAIN-SUFFIX,qq.com,DIRECT",
    "DOMAIN-SUFFIX,weixin.qq.com,DIRECT",
    "DOMAIN-SUFFIX,taobao.com,DIRECT",
    "DOMAIN-SUFFIX,jd.com,DIRECT",
    "DOMAIN-SUFFIX,npmmirror.com,DIRECT",
    "DOMAIN,pypi.tuna.tsinghua.edu.cn,DIRECT",
  ];
  const proxyRules = proxyGroup
    ? [
        `DOMAIN,api.steampowered.com,${proxyGroup}`,
        `DOMAIN,store.steampowered.com,${proxyGroup}`,
        `DOMAIN,steamcommunity.com,${proxyGroup}`,
        `DOMAIN,github.com,${proxyGroup}`,
        `DOMAIN,api.github.com,${proxyGroup}`,
        `DOMAIN,api.openai.com,${proxyGroup}`,
        `DOMAIN,api.anthropic.com,${proxyGroup}`,
      ]
    : [];

  const existing = Array.isArray(config.rules) ? config.rules : [];
  const existingKeys = new Set(existing.map(_ruleKey));
  const toPrepend = [...directRules, ...proxyRules].filter(r => !existingKeys.has(_ruleKey(r)));
  config.rules = [...toPrepend, ...existing];

  if (config.dns && typeof config.dns === "object" && String(config.dns["enhanced-mode"] || "").toLowerCase() === "fake-ip") {
    const curFilters = Array.isArray(config.dns["fake-ip-filter"]) ? config.dns["fake-ip-filter"] : [];
    const seen = new Set(curFilters.map(x => String(x).trim().toLowerCase()));
    const recommended = [
      "*.lan",
      "*.local",
      "localhost.ptlogin2.qq.com",
      "+.msftconnecttest.com",
      "+.msftncsi.com",
      "+.edu.cn",
      "time.*.com",
      "ntp.*.com",
      "+.stun.*.*",
      "+.stun.*.*.*",
    ];
    for (const item of recommended) {
      if (!seen.has(item.toLowerCase())) {
        curFilters.push(item);
        seen.add(item.toLowerCase());
      }
    }
    config.dns["fake-ip-filter"] = curFilters;
  }

  return config;
}
