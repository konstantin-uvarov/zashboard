import { fetchRuleProvidersAPI, fetchRulesAPI, fetchRulesCgiAPI, getBackendVersion } from '@/api'
import { RULE_TAB_TYPE } from '@/constant'
import { toSearchRegex } from '@/helper/search'
import { activeBackend } from '@/store/setup'
import type { Rule, RuleProvider } from '@/types'
import { computed, ref } from 'vue'

export const rulesFilter = ref('')
export const rulesTabShow = ref(RULE_TAB_TYPE.RULES)

export const rules = ref<Rule[]>([])
export const ruleProviderList = ref<RuleProvider[]>([])

export const renderRules = computed(() => {
  const searchRegex = toSearchRegex(rulesFilter.value)

  if (!searchRegex) {
    return rules.value
  }

  return rules.value.filter((rule) => {
    return [rule.type, rule.payload, rule.proxy, rule.comment ?? ''].some((metadata) =>
      searchRegex.test(metadata),
    )
  })
})

export const renderRulesProvider = computed(() => {
  const searchRegex = toSearchRegex(rulesFilter.value)

  if (!searchRegex) {
    return ruleProviderList.value
  }

  return ruleProviderList.value.filter((ruleProvider) => {
    return [ruleProvider.name, ruleProvider.behavior, ruleProvider.vehicleType].some((metadata) =>
      searchRegex.test(metadata),
    )
  })
})

let latestRulesRequest = 0

export const fetchRules = async () => {
  const backend = activeBackend.value
  if (!backend) return

  const request = ++latestRulesRequest
  const isCurrent = () => request === latestRulesRequest && activeBackend.value === backend
  const backendVersion = await getBackendVersion()
  if (!isCurrent()) return

  let ruleList: Rule[]
  if (backendVersion?.includes('sing-box')) {
    try {
      const cgiData = await fetchRulesCgiAPI()
      ruleList = cgiData.rules
    } catch {
      if (!isCurrent()) return
      // Fallback to Clash API if CGI is unavailable
      const { data: ruleData } = await fetchRulesAPI()
      ruleList = ruleData.rules
    }
  } else {
    const { data: ruleData } = await fetchRulesAPI()
    ruleList = ruleData.rules
  }

  if (!isCurrent()) return
  rules.value = ruleList.map((rule) => {
    const proxy = rule.proxy
    const proxyName = proxy.startsWith('route(') ? proxy.substring(6, proxy.length - 1) : proxy

    return {
      ...rule,
      proxy: proxyName,
    }
  })

  // Fetch providers separately — don't let its failure break rule display
  try {
    const { data: providerData } = await fetchRuleProvidersAPI()
    if (isCurrent()) ruleProviderList.value = Object.values(providerData.providers)
  } catch {
    // Keep existing provider data on failure (e.g. during sing-box restart)
  }
}
