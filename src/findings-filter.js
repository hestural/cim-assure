/* Derived from CIM Assure v2.177.2 findings filtering.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";

  /**
   * Keep filtering independent of the DOM and application globals.
   * Domain decisions (triage, blocker tiers, rule labels, map selection) are
   * supplied by the existing application; this component does not reclassify.
   * Returns original row references in their original order without mutation.
   */
  function filterFindings(results, filters, domain) {
    const query = filters.search.toLowerCase();
    return results.filter(row => {
      if (filters.sev && row.severity !== filters.sev) return false;
      if (filters.kindFilter && row.kind !== filters.kindFilter) return false;
      if (filters.featureFilter && !domain.featureFilterHas(domain.resultFeatureId(row))) return false;
      if (filters.blockersOnly && domain.findingTier(row) !== "blocker") return false;
      if (filters.triageFilter) {
        const status = (domain.triageOf(row) || {}).s;
        if (filters.triageFilter === "new" ? !!status : status !== filters.triageFilter) return false;
      }
      if (filters.naFilter && (row.source !== "log" ||
          (filters.naFilter !== "__all__" && row.logKind !== filters.naFilter))) return false;
      if (filters.ruleFilter.size && !filters.ruleFilter.has(domain.ruleLabel(row))) return false;
      // Read current values: a cached `_search` on a finding can become stale
      // after an in-place update. Do not write presentation state onto findings.
      return !query || [row.focus, row.path, row.value, row.message, row.severity]
        .join(" ").toLowerCase().includes(query);
    });
  }

  const api = Object.freeze({ filterFindings });
  // Transitional classic-script bridge preserves the baseline's initialization
  // order and global handlers. CommonJS lets Node test this without a browser.
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CimFindingsFilter = api;
})(globalThis);
